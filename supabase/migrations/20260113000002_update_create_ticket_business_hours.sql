-- =====================================================
-- Migration: 20260113000002_update_create_ticket_business_hours.sql
-- Purpose: Update create_ticket RPC to use business hours calculation
-- =====================================================
-- Changes:
-- 1. Uses calculate_business_hours_deadline for response_due_at
-- 2. Uses calculate_business_hours_deadline for resolution_due_at
-- 3. Maintains backward compatibility with existing functionality
-- =====================================================

CREATE OR REPLACE FUNCTION create_ticket(
    p_tenant_id UUID,
    p_ticket_data JSONB,
    p_user_id UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_schema_name VARCHAR(100);
    v_ticket_id UUID;
    v_subject VARCHAR;
    v_description TEXT;
    v_priority_id UUID;
    v_category_id UUID;
    v_requester_id UUID;
    v_assignee_id UUID;
    v_team_id UUID;
    v_source VARCHAR;
    -- Dual SLA variables
    v_response_time_hours INTEGER;
    v_resolution_time_hours INTEGER;
    v_response_due_at TIMESTAMPTZ;
    v_resolution_due_at TIMESTAMPTZ;
    v_now TIMESTAMPTZ := NOW();
    -- Other variables
    v_result JSONB;
    v_category_exists BOOLEAN;
    v_ticket_number INTEGER;
    v_user_exists BOOLEAN;
    v_auth_user_email VARCHAR;
    v_auth_user_name VARCHAR;
BEGIN
    -- Get schema name for tenant
    SELECT t.schema_name INTO v_schema_name
    FROM public.tenants t
    WHERE t.id = p_tenant_id AND t.status = 'active';

    IF v_schema_name IS NULL THEN
        RAISE EXCEPTION 'Tenant not found or inactive: %', p_tenant_id;
    END IF;

    -- Set schema context
    PERFORM set_tenant_context_schema(p_tenant_id, v_schema_name);

    -- Extract and validate data
    v_subject := TRIM(p_ticket_data->>'subject');
    v_description := p_ticket_data->>'description';
    v_priority_id := (p_ticket_data->>'priority_id')::UUID;
    v_category_id := (p_ticket_data->>'category_id')::UUID;
    v_requester_id := COALESCE((p_ticket_data->>'requester_id')::UUID, p_user_id);
    v_assignee_id := (p_ticket_data->>'assignee_id')::UUID;
    v_team_id := (p_ticket_data->>'team_id')::UUID;
    v_source := COALESCE(p_ticket_data->>'source', 'web');

    -- Auto-sync requester to tenant users table if not exists
    EXECUTE format('SELECT EXISTS(SELECT 1 FROM %I.users WHERE id = $1)', v_schema_name)
    INTO v_user_exists USING v_requester_id;

    IF NOT v_user_exists THEN
        -- Get user info from auth.users
        SELECT email, COALESCE(raw_user_meta_data->>'full_name', raw_user_meta_data->>'name', email)
        INTO v_auth_user_email, v_auth_user_name
        FROM auth.users WHERE id = v_requester_id;

        IF v_auth_user_email IS NOT NULL THEN
            -- Create user in tenant schema using auth_user_id as the id
            EXECUTE format('
                INSERT INTO %I.users (id, auth_user_id, email, full_name, role, is_active, created_at, updated_at)
                VALUES ($1, $1, $2, $3, ''customer'', true, NOW(), NOW())
            ', v_schema_name)
            USING v_requester_id, v_auth_user_email, v_auth_user_name;

            -- Also ensure user_tenant_mapping exists
            INSERT INTO public.user_tenant_mapping (id, user_id, tenant_id, role, is_active, joined_at, created_at, updated_at)
            VALUES (gen_random_uuid(), v_requester_id, p_tenant_id, 'customer', true, NOW(), NOW(), NOW())
            ON CONFLICT (user_id, tenant_id) DO NOTHING;
        ELSE
            RAISE EXCEPTION 'User not found in auth.users: %', v_requester_id;
        END IF;
    END IF;

    -- Validate subject
    IF v_subject IS NULL OR LENGTH(v_subject) < 5 THEN
        RAISE EXCEPTION 'Subject must be at least 5 characters long';
    END IF;

    -- =========================================
    -- DUAL SLA: Get both response and resolution times from priority
    -- =========================================
    EXECUTE format('
        SELECT response_time_hours, COALESCE(resolution_time_hours, response_time_hours * 6) 
        FROM %I.ticket_priorities WHERE id = $1
    ', v_schema_name)
    INTO v_response_time_hours, v_resolution_time_hours 
    USING v_priority_id;
    
    IF v_response_time_hours IS NULL THEN
        RAISE EXCEPTION 'Invalid priority_id: %', v_priority_id;
    END IF;

    -- =========================================
    -- Calculate Dual SLA deadlines using BUSINESS HOURS
    -- This respects working hours, holidays, and timezone
    -- =========================================
    v_response_due_at := public.calculate_business_hours_deadline(
        v_now, 
        v_response_time_hours, 
        v_schema_name
    );
    
    v_resolution_due_at := public.calculate_business_hours_deadline(
        v_now, 
        v_resolution_time_hours, 
        v_schema_name
    );

    -- Validate category exists
    EXECUTE format('SELECT EXISTS(SELECT 1 FROM %I.ticket_categories WHERE id = $1 AND is_active = true)', v_schema_name)
    INTO v_category_exists USING v_category_id;
    
    IF NOT v_category_exists THEN
        RAISE EXCEPTION 'Invalid or inactive category_id';
    END IF;

    -- Generate ticket ID
    v_ticket_id := gen_random_uuid();

    -- =========================================
    -- Insert ticket with DUAL SLA columns
    -- =========================================
    EXECUTE format('
        INSERT INTO %I.tickets (
            id, subject, description, status, priority_id, category_id,
            requester_id, assignee_id, team_id, source, tags, metadata,
            response_due_at, resolution_due_at, sla_deadline,
            created_at, updated_at
        )
        VALUES (
            $1, $2, $3, ''open'', $4, $5, $6, $7, $8, $9, 
            COALESCE(ARRAY(SELECT jsonb_array_elements_text($10)), ARRAY[]::TEXT[]),
            COALESCE($11, ''{}''::JSONB), 
            $12, $13, $13,  -- sla_deadline = resolution_due_at for backward compat
            $14, $14
        )
        RETURNING ticket_number
    ', v_schema_name)
    INTO v_ticket_number
    USING 
        v_ticket_id,           -- $1
        v_subject,             -- $2
        v_description,         -- $3
        v_priority_id,         -- $4
        v_category_id,         -- $5
        v_requester_id,        -- $6
        v_assignee_id,         -- $7
        v_team_id,             -- $8
        v_source,              -- $9
        COALESCE(p_ticket_data->'tags', '[]'::JSONB),    -- $10
        COALESCE(p_ticket_data->'metadata', '{}'::JSONB), -- $11
        v_response_due_at,     -- $12
        v_resolution_due_at,   -- $13
        v_now;                 -- $14

    -- Build result with formatted ticket_number (TKT-000001 format)
    v_result := jsonb_build_object(
        'id', v_ticket_id,
        'ticket_number', 'TKT-' || LPAD(v_ticket_number::TEXT, 6, '0'),
        'subject', v_subject,
        'description', v_description,
        'status', 'open',
        'priority_id', v_priority_id,
        'category_id', v_category_id,
        'requester_id', v_requester_id,
        'assignee_id', v_assignee_id,
        'team_id', v_team_id,
        'source', v_source,
        -- Include SLA info in response
        'response_due_at', v_response_due_at,
        'resolution_due_at', v_resolution_due_at,
        'sla_calculated_with_business_hours', true
    );

    -- Audit log
    INSERT INTO public.audit_logs (
        tenant_id,
        user_id,
        action,
        table_name,
        record_id,
        changes
    ) VALUES (
        p_tenant_id,
        p_user_id,
        'CREATE_TICKET',
        'tickets',
        v_ticket_id,
        jsonb_build_object(
            'ticket_number', v_ticket_number,
            'subject', v_subject,
            'requester_id', v_requester_id,
            'response_due_at', v_response_due_at,
            'resolution_due_at', v_resolution_due_at,
            'business_hours_calculation', true
        )
    );

    -- Clear context
    PERFORM clear_tenant_context();

    RETURN v_result;
END;
$$;

-- Grant execute permissions
GRANT EXECUTE ON FUNCTION create_ticket(UUID, JSONB, UUID) TO authenticated;

COMMENT ON FUNCTION create_ticket IS 
'Creates a ticket with Dual SLA support (response_due_at + resolution_due_at).
SLA deadlines are calculated using BUSINESS HOURS from tenant business_settings.
Auto-syncs customer user to tenant schema if needed. Includes audit logging.';

-- =====================================================
-- COMPLETION NOTICE
-- =====================================================
DO $$
BEGIN
    RAISE NOTICE '=====================================================';
    RAISE NOTICE 'CREATE_TICKET UPDATED WITH BUSINESS HOURS';
    RAISE NOTICE '=====================================================';
    RAISE NOTICE 'Changes:';
    RAISE NOTICE '  - response_due_at now uses calculate_business_hours_deadline';
    RAISE NOTICE '  - resolution_due_at now uses calculate_business_hours_deadline';
    RAISE NOTICE '  - Respects working_hours, holidays, timezone from business_settings';
    RAISE NOTICE '  - Response includes sla_calculated_with_business_hours: true';
    RAISE NOTICE '=====================================================';
END $$;
