-- =====================================================
-- Phase 4: Update Ticket/User Mutation Functions
-- Add district_id and service_catalog_id support
-- =====================================================
-- Generated: 2026-01-25
-- Purpose: Add Civil Services district/service support to create/update operations
-- =====================================================

-- =====================================================
-- DROP existing functions (safe - uses IF EXISTS)
-- =====================================================
DROP FUNCTION IF EXISTS public.update_ticket(UUID, UUID, UUID, JSONB);
DROP FUNCTION IF EXISTS public.create_ticket(UUID, UUID, JSONB);
DROP FUNCTION IF EXISTS public.update_tenant_user(UUID, UUID, UUID, JSONB);

-- =====================================================
-- 1. UPDATE update_ticket
-- Add district_id and service_catalog_id to SET clause
-- =====================================================
CREATE OR REPLACE FUNCTION public.update_ticket(
    p_tenant_id UUID,
    p_ticket_id UUID,
    p_user_id UUID,
    p_updates JSONB
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_schema_name VARCHAR(100);
    v_result JSONB;
    v_old_values JSONB;
    v_new_status VARCHAR;
    v_old_status VARCHAR;
BEGIN
    -- Get schema name for tenant
    SELECT schema_name INTO v_schema_name
    FROM public.tenants
    WHERE id = p_tenant_id AND status = 'active';

    IF v_schema_name IS NULL THEN
        RAISE EXCEPTION 'Tenant not found or inactive: %', p_tenant_id;
    END IF;

    -- Set schema context
    PERFORM set_tenant_context_schema(p_tenant_id, v_schema_name);

    -- Get old values for audit (including new fields)
    EXECUTE format('
        SELECT jsonb_build_object(
            ''subject'', subject,
            ''description'', description,
            ''status'', status,
            ''priority_id'', priority_id,
            ''category_id'', category_id,
            ''assignee_id'', assignee_id,
            ''team_id'', team_id,
            ''district_id'', district_id,
            ''service_catalog_id'', service_catalog_id
        )
        FROM %I.tickets WHERE id = $1
    ', v_schema_name) INTO v_old_values USING p_ticket_id;

    IF v_old_values IS NULL THEN
        RAISE EXCEPTION 'Ticket not found: %', p_ticket_id;
    END IF;

    v_old_status := v_old_values->>'status';
    v_new_status := p_updates->>'status';

    -- Validate status transition
    IF v_new_status IS NOT NULL AND v_new_status != v_old_status THEN
        IF NOT validate_status_transition(v_old_status, v_new_status) THEN
            RAISE EXCEPTION 'Invalid status transition from % to %', v_old_status, v_new_status;
        END IF;
    END IF;

    -- Build update query with district and service catalog support
    EXECUTE format('
        UPDATE %I.tickets
        SET 
            subject = COALESCE($1->>''subject'', subject),
            description = COALESCE($1->>''description'', description),
            status = COALESCE($1->>''status'', status),
            priority_id = COALESCE(($1->>''priority_id'')::UUID, priority_id),
            category_id = COALESCE(($1->>''category_id'')::UUID, category_id),
            assignee_id = COALESCE(($1->>''assignee_id'')::UUID, assignee_id),
            team_id = COALESCE(($1->>''team_id'')::UUID, team_id),
            -- NEW: District and Service Catalog fields
            district_id = CASE 
                WHEN $1 ? ''district_id'' THEN ($1->>''district_id'')::UUID
                ELSE district_id
            END,
            service_catalog_id = CASE 
                WHEN $1 ? ''service_catalog_id'' THEN ($1->>''service_catalog_id'')::UUID
                ELSE service_catalog_id
            END,
            tags = CASE 
                WHEN $1 ? ''tags'' THEN ARRAY(SELECT jsonb_array_elements_text($1->''tags''))
                ELSE tags
            END,
            metadata = CASE 
                WHEN $1 ? ''metadata'' THEN metadata || ($1->''metadata'')
                ELSE metadata
            END,
            first_response_at = COALESCE(($1->>''first_response_at'')::TIMESTAMPTZ, first_response_at),
            resolved_at = CASE 
                WHEN $1->>''status'' = ''resolved'' AND status != ''resolved'' THEN NOW()
                ELSE resolved_at
            END,
            closed_at = CASE 
                WHEN $1->>''status'' = ''closed'' AND status != ''closed'' THEN NOW()
                ELSE closed_at
            END,
            updated_at = NOW()
        WHERE id = $2
        RETURNING jsonb_build_object(
            ''id'', id,
            ''ticket_number'', ticket_number,
            ''subject'', subject,
            ''status'', status,
            ''district_id'', district_id,
            ''service_catalog_id'', service_catalog_id,
            ''updated_at'', updated_at
        )
    ', v_schema_name)
    INTO v_result
    USING p_updates, p_ticket_id;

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
        'UPDATE_TICKET',
        'tickets',
        p_ticket_id,
        jsonb_build_object(
            'old', v_old_values,
            'new', p_updates
        )
    );

    -- Clear context
    PERFORM clear_tenant_context();

    RETURN v_result;
END;
$$;

-- =====================================================
-- 2. UPDATE update_tenant_user
-- Add district_id to allowed update fields
-- =====================================================
CREATE OR REPLACE FUNCTION public.update_tenant_user(
    p_tenant_id UUID,
    p_user_id UUID,
    p_updater_id UUID,
    p_updates JSONB
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_schema_name VARCHAR(100);
    v_result JSONB;
    v_old_values JSONB;
BEGIN
    -- Get schema name for tenant
    SELECT schema_name INTO v_schema_name
    FROM public.tenants
    WHERE id = p_tenant_id AND status = 'active';

    IF v_schema_name IS NULL THEN
        RAISE EXCEPTION 'Tenant not found or inactive: %', p_tenant_id;
    END IF;

    -- Set schema context
    PERFORM set_tenant_context_schema(p_tenant_id, v_schema_name);

    -- Get old values for audit (including district_id)
    EXECUTE format('
        SELECT jsonb_build_object(
            ''name'', name,
            ''email'', email,
            ''role'', role,
            ''team_id'', team_id,
            ''status'', status,
            ''phone'', phone,
            ''district_id'', district_id
        )
        FROM %I.users WHERE id = $1
    ', v_schema_name) INTO v_old_values USING p_user_id;

    IF v_old_values IS NULL THEN
        RAISE EXCEPTION 'User not found: %', p_user_id;
    END IF;

    -- Update user (only allowed fields, now including district_id)
    EXECUTE format('
        UPDATE %I.users
        SET 
            name = COALESCE(TRIM($1->>''name''), name),
            email = COALESCE(TRIM(LOWER($1->>''email'')), email),
            role = COALESCE($1->>''role'', role),
            team_id = COALESCE(($1->>''team_id'')::UUID, team_id),
            status = COALESCE($1->>''status'', status),
            avatar_url = COALESCE($1->>''avatar_url'', avatar_url),
            phone = COALESCE($1->>''phone'', phone),
            settings = COALESCE($1->''settings'', settings),
            -- NEW: District field
            district_id = CASE 
                WHEN $1 ? ''district_id'' THEN ($1->>''district_id'')::UUID
                ELSE district_id
            END,
            updated_at = NOW()
        WHERE id = $2
        RETURNING jsonb_build_object(
            ''id'', id,
            ''name'', name,
            ''email'', email,
            ''role'', role,
            ''team_id'', team_id,
            ''status'', status,
            ''phone'', phone,
            ''district_id'', district_id,
            ''updated_at'', updated_at
        )
    ', v_schema_name)
    INTO v_result
    USING p_updates, p_user_id;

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
        p_updater_id,
        'UPDATE_USER',
        'users',
        p_user_id,
        jsonb_build_object(
            'old', v_old_values,
            'new', p_updates
        )
    );

    -- Clear context
    PERFORM clear_tenant_context();

    RETURN v_result;
END;
$$;

-- =====================================================
-- 3. UPDATE create_ticket
-- Add district_id and service_catalog_id support
-- Auto-inherit district from requester if not provided
-- Use category SLA if available
-- =====================================================
CREATE OR REPLACE FUNCTION public.create_ticket(
    p_tenant_id UUID,
    p_user_id UUID,
    p_ticket_data JSONB
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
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
    -- NEW: District and Service fields
    v_district_id UUID;
    v_service_catalog_id UUID;
    v_requester_district_id UUID;
    -- Dual SLA variables
    v_response_time_hours INTEGER;
    v_resolution_time_hours INTEGER;
    v_category_response_hours INTEGER;
    v_category_resolution_hours INTEGER;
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
    
    -- NEW: Extract district and service catalog
    v_district_id := (p_ticket_data->>'district_id')::UUID;
    v_service_catalog_id := (p_ticket_data->>'service_catalog_id')::UUID;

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
                INSERT INTO %I.users (id, auth_user_id, email, full_name, role)
                VALUES ($1, $1, $2, $3, ''customer'')
                ON CONFLICT (id) DO NOTHING
            ', v_schema_name)
            USING v_requester_id, v_auth_user_email, v_auth_user_name;
        END IF;
    END IF;

    -- NEW: Auto-inherit district from requester if not provided
    IF v_district_id IS NULL THEN
        EXECUTE format('
            SELECT district_id FROM %I.users WHERE id = $1
        ', v_schema_name)
        INTO v_requester_district_id
        USING v_requester_id;
        
        v_district_id := v_requester_district_id;
    END IF;

    -- NEW: If service_catalog_id provided, auto-set category from service
    IF v_service_catalog_id IS NOT NULL AND v_category_id IS NULL THEN
        EXECUTE format('
            SELECT category_id FROM %I.service_catalog WHERE id = $1 AND is_active = true
        ', v_schema_name)
        INTO v_category_id
        USING v_service_catalog_id;
    END IF;

    -- Validate required fields
    IF v_subject IS NULL OR LENGTH(v_subject) = 0 THEN
        RAISE EXCEPTION 'Subject is required';
    END IF;

    IF v_priority_id IS NULL THEN
        -- Get default priority
        EXECUTE format('SELECT id FROM %I.ticket_priorities WHERE is_default = true LIMIT 1', v_schema_name)
        INTO v_priority_id;

        IF v_priority_id IS NULL THEN
            RAISE EXCEPTION 'No default priority found and priority_id not provided';
        END IF;
    END IF;

    -- Validate category exists
    IF v_category_id IS NOT NULL THEN
        EXECUTE format('SELECT EXISTS(SELECT 1 FROM %I.ticket_categories WHERE id = $1 AND is_active = true)', v_schema_name)
        INTO v_category_exists USING v_category_id;
        
        IF NOT v_category_exists THEN
            RAISE EXCEPTION 'Invalid or inactive category_id';
        END IF;
    END IF;

    -- =========================================
    -- NEW: Check category SLA first, then priority SLA
    -- Category SLA takes precedence (Civil Services requirement)
    -- =========================================
    IF v_category_id IS NOT NULL THEN
        EXECUTE format('
            SELECT sla_response_hours, sla_resolution_hours
            FROM %I.ticket_categories WHERE id = $1
        ', v_schema_name)
        INTO v_category_response_hours, v_category_resolution_hours
        USING v_category_id;
    END IF;

    -- Get priority SLA as fallback
    EXECUTE format('
        SELECT response_time_hours, COALESCE(resolution_time_hours, response_time_hours * 6) 
        FROM %I.ticket_priorities WHERE id = $1
    ', v_schema_name)
    INTO v_response_time_hours, v_resolution_time_hours 
    USING v_priority_id;
    
    IF v_response_time_hours IS NULL THEN
        RAISE EXCEPTION 'Invalid priority_id: %', v_priority_id;
    END IF;

    -- Use category SLA if available, else priority SLA
    v_response_time_hours := COALESCE(
        NULLIF(v_category_response_hours, 0),
        v_response_time_hours
    );
    v_resolution_time_hours := COALESCE(
        NULLIF(v_category_resolution_hours, 0),
        v_resolution_time_hours
    );

    -- =========================================
    -- Calculate Dual SLA deadlines using BUSINESS HOURS
    -- =========================================
    v_response_due_at := public.calculate_business_hours_deadline(
        v_now, 
        v_response_time_hours, 
        v_schema_name,
        v_team_id
    );
    
    v_resolution_due_at := public.calculate_business_hours_deadline(
        v_now, 
        v_resolution_time_hours, 
        v_schema_name,
        v_team_id
    );

    -- Generate ticket ID
    v_ticket_id := gen_random_uuid();

    -- =========================================
    -- Insert ticket with district and service catalog
    -- =========================================
    EXECUTE format('
        INSERT INTO %I.tickets (
            id, subject, description, status, priority_id, category_id,
            requester_id, assignee_id, team_id, source, tags, metadata,
            district_id, service_catalog_id,
            response_due_at, resolution_due_at, sla_deadline,
            created_at, updated_at
        )
        VALUES (
            $1, $2, $3, ''open'', $4, $5, $6, $7, $8, $9, 
            COALESCE(ARRAY(SELECT jsonb_array_elements_text($10)), ARRAY[]::TEXT[]),
            COALESCE($11, ''{}''::JSONB),
            $12, $13,
            $14, $15, $15,
            $16, $16
        )
        RETURNING ticket_number
    ', v_schema_name)
    INTO v_ticket_number
    USING 
        v_ticket_id, v_subject, v_description, v_priority_id, v_category_id,
        v_requester_id, v_assignee_id, v_team_id, v_source,
        p_ticket_data->'tags', p_ticket_data->'metadata',
        v_district_id, v_service_catalog_id,
        v_response_due_at, v_resolution_due_at, v_now;

    -- Clear context
    PERFORM clear_tenant_context();

    -- Return success with ticket data
    RETURN jsonb_build_object(
        'success', true,
        'ticket_id', v_ticket_id,
        'ticket_number', v_ticket_number,
        'district_id', v_district_id,
        'service_catalog_id', v_service_catalog_id,
        'response_due_at', v_response_due_at,
        'resolution_due_at', v_resolution_due_at,
        'sla_source', CASE 
            WHEN v_category_response_hours IS NOT NULL AND v_category_response_hours > 0 THEN 'category'
            ELSE 'priority'
        END
    );

EXCEPTION WHEN OTHERS THEN
    -- Clear context on error
    PERFORM clear_tenant_context();
    
    RETURN jsonb_build_object(
        'success', false,
        'error', SQLERRM
    );
END;
$$;

-- =====================================================
-- VERIFICATION
-- =====================================================
DO $$
BEGIN
    RAISE NOTICE '✅ Updated 3 ticket/user mutation functions:';
    RAISE NOTICE '';
    RAISE NOTICE '   update_ticket:';
    RAISE NOTICE '     - Added district_id to SET clause';
    RAISE NOTICE '     - Added service_catalog_id to SET clause';
    RAISE NOTICE '     - Included new fields in audit log';
    RAISE NOTICE '';
    RAISE NOTICE '   update_tenant_user:';
    RAISE NOTICE '     - Added district_id to allowed update fields';
    RAISE NOTICE '     - Included district_id in audit log';
    RAISE NOTICE '';
    RAISE NOTICE '   create_ticket:';
    RAISE NOTICE '     - Added district_id parameter';
    RAISE NOTICE '     - Added service_catalog_id parameter';
    RAISE NOTICE '     - Auto-inherit district from requester if not provided';
    RAISE NOTICE '     - Auto-set category from service if service provided';
    RAISE NOTICE '     - Category SLA takes precedence over priority SLA';
    RAISE NOTICE '     - Returns sla_source in response (category or priority)';
END $$;
