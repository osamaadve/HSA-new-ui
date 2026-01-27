-- =====================================================
-- Phase 4: Update Ticket/User Mutation Functions
-- Add district_id and service_catalog_id support
-- =====================================================
-- Generated: 2026-01-25
-- Purpose: Add Civil Services district/service support to create/update operations
-- =====================================================

-- =====================================================
-- DROP existing functions (safe - uses IF EXISTS)
-- Drop ALL overloaded versions to prevent duplicates
-- =====================================================
DROP FUNCTION IF EXISTS public.update_ticket(UUID, UUID, UUID, JSONB);
DROP FUNCTION IF EXISTS public.update_ticket(UUID, UUID, JSONB, UUID);
DROP FUNCTION IF EXISTS public.update_ticket(UUID, UUID, JSONB);
DROP FUNCTION IF EXISTS public.update_tenant_user(UUID, UUID, UUID, JSONB);
DROP FUNCTION IF EXISTS public.update_tenant_user(UUID, UUID, JSONB, UUID);

-- =====================================================
-- 1. UPDATE update_ticket
-- Add district_id and service_catalog_id to SET clause
-- FIXED: Parameter order matches API routes (tenant, ticket, updates, user)
-- =====================================================
CREATE OR REPLACE FUNCTION public.update_ticket(
    p_tenant_id UUID,
    p_ticket_id UUID,
    p_updates JSONB,
    p_user_id UUID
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
-- VERIFICATION
-- =====================================================
DO $$
BEGIN
    RAISE NOTICE '✅ Updated 2 ticket/user mutation functions:';
    RAISE NOTICE '';
    RAISE NOTICE '   update_ticket(tenant_id, ticket_id, updates, user_id):';
    RAISE NOTICE '     - FIXED: Parameter order matches API routes';
    RAISE NOTICE '     - Added district_id to SET clause';
    RAISE NOTICE '     - Added service_catalog_id to SET clause';
    RAISE NOTICE '     - Included new fields in audit log';
    RAISE NOTICE '';
    RAISE NOTICE '   update_tenant_user(tenant_id, user_id, updater_id, updates):';
    RAISE NOTICE '     - Added district_id to allowed update fields';
    RAISE NOTICE '     - Included district_id in audit log';
    RAISE NOTICE '';
    RAISE NOTICE '⚠️  NOTE: create_ticket is NOT modified here - it already exists';
    RAISE NOTICE '   in the original migration with district/service support';
END $$;
