-- =====================================================
-- Migration: Update create_ticket RPC to populate platform contact_id + chat_session_id
-- Task: E1 from AI_TIERED_ACCESS_IMPLEMENTATION_ROADMAP
-- =====================================================
-- Problem: The tickets table has indexed columns for platform contact IDs
-- (whatsapp_contact_id, messenger_contact_id, etc.) and chat_session_id,
-- but create_ticket RPC never populates them. Webhooks store these in
-- metadata jsonb only, wasting the indexed columns.
--
-- Fix: Extract these fields from p_ticket_data and include in INSERT.
-- =====================================================

CREATE OR REPLACE FUNCTION public.create_ticket(p_tenant_id uuid, p_ticket_data jsonb, p_user_id uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
    -- District and Service fields
    v_district_id UUID;
    v_service_catalog_id UUID;
    v_requester_district_id UUID;
    -- Platform contact ID fields (NEW)
    v_whatsapp_contact_id UUID;
    v_messenger_contact_id UUID;
    v_instagram_contact_id UUID;
    v_telegram_contact_id UUID;
    v_tiktok_contact_id UUID;
    v_chat_session_id UUID;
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
    
    -- Extract district and service catalog
    v_district_id := (p_ticket_data->>'district_id')::UUID;
    v_service_catalog_id := (p_ticket_data->>'service_catalog_id')::UUID;

    -- Extract platform contact IDs and chat_session_id (NEW)
    v_whatsapp_contact_id := (p_ticket_data->>'whatsapp_contact_id')::UUID;
    v_messenger_contact_id := (p_ticket_data->>'messenger_contact_id')::UUID;
    v_instagram_contact_id := (p_ticket_data->>'instagram_contact_id')::UUID;
    v_telegram_contact_id := (p_ticket_data->>'telegram_contact_id')::UUID;
    v_tiktok_contact_id := (p_ticket_data->>'tiktok_contact_id')::UUID;
    v_chat_session_id := (p_ticket_data->>'chat_session_id')::UUID;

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

    -- Auto-inherit district from requester if not provided
    IF v_district_id IS NULL THEN
        EXECUTE format('
            SELECT district_id FROM %I.users WHERE id = $1
        ', v_schema_name)
        INTO v_requester_district_id
        USING v_requester_id;
        
        v_district_id := v_requester_district_id;
    END IF;

    -- If service_catalog_id provided, auto-set category from service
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
    -- Check category SLA first, then priority SLA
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
    -- Insert ticket with district, service catalog, and platform contact IDs
    -- =========================================
    EXECUTE format('
        INSERT INTO %I.tickets (
            id, subject, description, status, priority_id, category_id,
            requester_id, assignee_id, team_id, source, tags, metadata,
            district_id, service_catalog_id,
            whatsapp_contact_id, messenger_contact_id, instagram_contact_id,
            telegram_contact_id, tiktok_contact_id, chat_session_id,
            response_due_at, resolution_due_at, sla_deadline,
            created_at, updated_at
        )
        VALUES (
            $1, $2, $3, ''open'', $4, $5, $6, $7, $8, $9, 
            COALESCE(ARRAY(SELECT jsonb_array_elements_text($10)), ARRAY[]::TEXT[]),
            COALESCE($11, ''{}''::JSONB),
            $12, $13,
            $14, $15, $16, $17, $18, $19,
            $20, $21, $21,
            $22, $22
        )
        RETURNING ticket_number
    ', v_schema_name)
    INTO v_ticket_number
    USING 
        v_ticket_id, v_subject, v_description, v_priority_id, v_category_id,
        v_requester_id, v_assignee_id, v_team_id, v_source,
        p_ticket_data->'tags', p_ticket_data->'metadata',
        v_district_id, v_service_catalog_id,
        v_whatsapp_contact_id, v_messenger_contact_id, v_instagram_contact_id,
        v_telegram_contact_id, v_tiktok_contact_id, v_chat_session_id,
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
$function$;
