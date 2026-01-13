-- ============================================================
-- Migration: 20260113000009_update_all_sla_rpcs_team_id.sql
-- Purpose: Update ALL SLA-related RPC functions to pass team_id
--          for team-level business hours override support
-- ============================================================
-- Updates:
-- 1. create_ticket RPC - Pass team_id to deadline calculation
-- 2. reset_sla_on_reassignment trigger - Pass NEW.team_id
-- 3. escalate_ticket RPC - Pass p_target_team_id
-- 4. reset_ticket_sla RPC - Pass team_id
-- ============================================================

-- ============================================================
-- PART 1: Update create_ticket to pass team_id
-- ============================================================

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
                INSERT INTO %I.users (id, auth_user_id, email, full_name, role)
                VALUES ($1, $1, $2, $3, ''customer'')
                ON CONFLICT (id) DO NOTHING
            ', v_schema_name)
            USING v_requester_id, v_auth_user_email, v_auth_user_name;
        END IF;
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
    -- NOW WITH TEAM_ID SUPPORT for team-level overrides
    -- =========================================
    v_response_due_at := public.calculate_business_hours_deadline(
        v_now, 
        v_response_time_hours, 
        v_schema_name,
        v_team_id  -- NEW: Pass team_id for potential override
    );
    
    v_resolution_due_at := public.calculate_business_hours_deadline(
        v_now, 
        v_resolution_time_hours, 
        v_schema_name,
        v_team_id  -- NEW: Pass team_id for potential override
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
        v_ticket_id, v_subject, v_description, v_priority_id, v_category_id,
        v_requester_id, v_assignee_id, v_team_id, v_source,
        p_ticket_data->'tags', p_ticket_data->'metadata',
        v_response_due_at, v_resolution_due_at, v_now;

    -- Return success with ticket data
    RETURN jsonb_build_object(
        'success', true,
        'ticket_id', v_ticket_id,
        'ticket_number', v_ticket_number,
        'response_due_at', v_response_due_at,
        'resolution_due_at', v_resolution_due_at
    );

EXCEPTION WHEN OTHERS THEN
    RETURN jsonb_build_object(
        'success', false,
        'error', SQLERRM
    );
END;
$$;

COMMENT ON FUNCTION create_ticket(UUID, JSONB, UUID) IS 
'Create a new ticket with dual SLA deadlines calculated using BUSINESS HOURS.
NOW SUPPORTS team-level business hours overrides via team_id.';


-- ============================================================
-- PART 2: Update reset_sla_on_reassignment trigger (all schemas)
-- ============================================================

CREATE OR REPLACE FUNCTION create_sla_reset_trigger_for_schema(schema_name TEXT)
RETURNS void AS $$
BEGIN
    -- Create the reset function with business hours and TEAM_ID support
    EXECUTE format($inner$
        CREATE OR REPLACE FUNCTION %I.reset_sla_on_reassignment()
        RETURNS TRIGGER AS $func$
        DECLARE
            v_response_hours INTEGER;
            v_resolution_hours INTEGER;
            v_has_extension_table BOOLEAN;
            v_response_due TIMESTAMPTZ;
            v_resolution_due TIMESTAMPTZ;
        BEGIN
            -- Only trigger on reassignment of active tickets
            IF NEW.status NOT IN ('resolved', 'solved', 'closed') THEN
                -- Check if assignee or team changed
                IF (OLD.assignee_id IS DISTINCT FROM NEW.assignee_id)
                   OR (OLD.team_id IS DISTINCT FROM NEW.team_id) THEN

                    -- Get priority SLA hours
                    SELECT response_time_hours, resolution_time_hours
                    INTO v_response_hours, v_resolution_hours
                    FROM %I.ticket_priorities
                    WHERE id = NEW.priority_id;

                    -- Fallback to defaults if priority not found
                    v_response_hours := COALESCE(v_response_hours, 4);
                    v_resolution_hours := COALESCE(v_resolution_hours, 24);

                    -- Calculate new deadlines using BUSINESS HOURS WITH TEAM_ID
                    v_response_due := public.calculate_business_hours_deadline(
                        NOW(), 
                        v_response_hours, 
                        %L,
                        NEW.team_id  -- NEW: Pass team_id for override
                    );
                    v_resolution_due := public.calculate_business_hours_deadline(
                        NOW(), 
                        v_resolution_hours, 
                        %L,
                        NEW.team_id  -- NEW: Pass team_id for override
                    );

                    -- Reset Response SLA (only if not yet responded)
                    IF NEW.first_response_at IS NULL THEN
                        NEW.response_due_at := v_response_due;
                    END IF;

                    -- Always reset Resolution SLA
                    NEW.resolution_due_at := v_resolution_due;
                    NEW.sla_deadline := NEW.resolution_due_at;

                    -- Clear legacy escalation state (fresh start for new team/agent)
                    NEW.is_escalated := false;
                    NEW.escalation_reason := NULL;
                    NEW.escalated_at := NULL;

                    -- Clear manager review if team changed
                    IF OLD.team_id IS DISTINCT FROM NEW.team_id THEN
                        NEW.needs_manager_review := false;
                        NEW.manager_review_reason := NULL;
                        NEW.manager_review_requested_at := NULL;
                        NEW.manager_review_requested_by := NULL;
                        
                        -- Cancel pending SLA extension requests if table exists
                        SELECT EXISTS (
                            SELECT 1 FROM information_schema.tables 
                            WHERE table_schema = %L 
                            AND table_name = 'sla_extension_requests'
                        ) INTO v_has_extension_table;
                        
                        IF v_has_extension_table THEN
                            UPDATE %I.sla_extension_requests
                            SET
                                status = 'cancelled',
                                reviewed_at = NOW(),
                                review_notes = 'Cancelled due to ticket reassignment'
                            WHERE ticket_id = NEW.id
                            AND status = 'pending';
                        END IF;
                    END IF;
                END IF;
            END IF;

            RETURN NEW;
        END;
        $func$ LANGUAGE plpgsql SECURITY DEFINER;
    $inner$, schema_name, schema_name, schema_name, schema_name, schema_name, schema_name);

    -- Create the trigger for this schema (on existing tickets, updates)
    EXECUTE format('
        DROP TRIGGER IF EXISTS tr_reset_sla_on_reassignment ON %I.tickets;
        CREATE TRIGGER tr_reset_sla_on_reassignment
        BEFORE UPDATE ON %I.tickets
        FOR EACH ROW
        EXECUTE FUNCTION %I.reset_sla_on_reassignment();
    ', schema_name, schema_name, schema_name);

    RAISE NOTICE 'Created SLA reset trigger for schema: % (with team_id support)', schema_name;
END;
$$ LANGUAGE plpgsql;


-- ============================================================
-- PART 3: Update escalate_ticket to use team_id (all schemas)
-- ============================================================

CREATE OR REPLACE FUNCTION update_escalate_ticket_for_schema(schema_name TEXT)
RETURNS void AS $$
BEGIN
    EXECUTE format($inner$
        CREATE OR REPLACE FUNCTION %I.escalate_ticket(
            p_ticket_id UUID,
            p_target_team_id UUID,
            p_reason TEXT DEFAULT NULL
        )
        RETURNS JSONB
        LANGUAGE plpgsql
        SECURITY DEFINER
        AS $func$
        DECLARE
            v_user_id UUID;
            v_user_role VARCHAR;
            v_ticket RECORD;
            v_source_team RECORD;
            v_target_team RECORD;
            v_global_settings RECORD;
            v_escalation_allowed BOOLEAN;
            v_allowed_targets UUID[];
            v_manager_targets UUID[];
            v_cooldown_minutes INTEGER;
            v_minutes_since_last_escalation NUMERIC;
            v_new_escalation_count INTEGER;
            v_history_id UUID;
            v_max_escalations INTEGER;
            v_team_max_escalations INTEGER;
            v_team_cooldown_minutes INTEGER;
            v_response_hours INTEGER;
            v_resolution_hours INTEGER;
            v_new_response_due TIMESTAMPTZ;
            v_new_resolution_due TIMESTAMPTZ;
            v_had_pending_extension BOOLEAN;
        BEGIN
            -- Get current user info
            SELECT id, role INTO v_user_id, v_user_role
            FROM %I.users
            WHERE auth_user_id = auth.uid();

            IF v_user_id IS NULL THEN
                RETURN jsonb_build_object('success', false, 'error', 'User not authenticated');
            END IF;

            -- Only agents and managers can escalate
            IF v_user_role NOT IN ('support_agent', 'support_manager', 'system_admin') THEN
                RETURN jsonb_build_object('success', false, 'error', 'Insufficient permissions to escalate');
            END IF;

            -- Get ticket details
            SELECT t.*, tm.name as team_name
            INTO v_ticket
            FROM %I.tickets t
            LEFT JOIN %I.teams tm ON t.team_id = tm.id
            WHERE t.id = p_ticket_id;

            IF v_ticket IS NULL THEN
                RETURN jsonb_build_object('success', false, 'error', 'Ticket not found');
            END IF;

            -- Agent can only escalate their own assigned tickets
            IF v_user_role = 'support_agent' AND v_ticket.assignee_id != v_user_id THEN
                RETURN jsonb_build_object('success', false, 'error', 'You can only escalate tickets assigned to you');
            END IF;

            -- Check if ticket is closed
            IF v_ticket.status IN ('resolved', 'solved', 'closed') THEN
                RETURN jsonb_build_object('success', false, 'error', 'Cannot escalate closed tickets');
            END IF;

            -- Get source team settings
            SELECT * INTO v_source_team
            FROM %I.teams
            WHERE id = v_ticket.team_id;

            -- Get global escalation settings
            SELECT * INTO v_global_settings
            FROM %I.escalation_settings LIMIT 1;

            v_max_escalations := COALESCE(v_global_settings.max_escalations_per_ticket, 3);
            v_cooldown_minutes := COALESCE(v_global_settings.escalation_cooldown_minutes, 30);

            IF v_source_team IS NOT NULL THEN
                v_team_max_escalations := (v_source_team.escalation_settings->>'max_escalations_per_ticket')::INTEGER;
                v_team_cooldown_minutes := (v_source_team.escalation_settings->>'escalation_cooldown_minutes')::INTEGER;
                v_max_escalations := COALESCE(v_team_max_escalations, v_max_escalations);
                v_cooldown_minutes := COALESCE(v_team_cooldown_minutes, v_cooldown_minutes);
            END IF;

            -- Check max escalations
            IF COALESCE(v_ticket.escalation_count, 0) >= v_max_escalations THEN
                RETURN jsonb_build_object('success', false, 'error', format('Maximum escalations (%%s) reached', v_max_escalations));
            END IF;

            -- Check cooldown
            IF v_ticket.escalated_at IS NOT NULL THEN
                v_minutes_since_last_escalation := EXTRACT(EPOCH FROM (NOW() - v_ticket.escalated_at)) / 60;
                IF v_minutes_since_last_escalation < v_cooldown_minutes THEN
                    RETURN jsonb_build_object('success', false, 'error', 
                        format('Must wait %%s more minutes before escalating', 
                            CEIL(v_cooldown_minutes - v_minutes_since_last_escalation)));
                END IF;
            END IF;

            -- Get allowed targets from global matrix
            v_allowed_targets := ARRAY(
                SELECT jsonb_array_elements_text(path->'to')::UUID
                FROM jsonb_array_elements(
                    COALESCE(v_global_settings.allowed_escalation_matrix->'allowed_paths', '[]'::jsonb)
                ) AS path
                WHERE (path->>'from')::UUID = v_source_team.id
            );

            -- Get allowed targets from manager settings
            v_manager_targets := ARRAY(
                SELECT jsonb_array_elements_text(
                    COALESCE(v_source_team.escalation_settings->'allowed_target_teams', '[]'::jsonb)
                )::UUID
            );

            -- Check target is allowed
            IF array_length(v_allowed_targets, 1) > 0 AND NOT p_target_team_id = ANY(v_allowed_targets) THEN
                RETURN jsonb_build_object('success', false, 'error', 'Target team not in admin-allowed list');
            END IF;

            IF array_length(v_manager_targets, 1) > 0 AND NOT p_target_team_id = ANY(v_manager_targets) THEN
                RETURN jsonb_build_object('success', false, 'error', 'Target team not in manager-allowed list');
            END IF;

            -- Get target team
            SELECT * INTO v_target_team
            FROM %I.teams
            WHERE id = p_target_team_id AND is_active = true;

            IF v_target_team IS NULL THEN
                RETURN jsonb_build_object('success', false, 'error', 'Target team not found or inactive');
            END IF;

            IF p_target_team_id = v_ticket.team_id THEN
                RETURN jsonb_build_object('success', false, 'error', 'Cannot escalate to the same team');
            END IF;

            -- Check for pending extensions
            SELECT EXISTS (
                SELECT 1 FROM %I.sla_extension_requests
                WHERE ticket_id = p_ticket_id AND status = 'pending'
            ) INTO v_had_pending_extension;

            -- Cancel pending extensions
            UPDATE %I.sla_extension_requests
            SET 
                status = 'cancelled',
                reviewed_at = NOW(),
                review_notes = 'Cancelled due to ticket escalation'
            WHERE ticket_id = p_ticket_id
            AND status = 'pending';

            -- Get priority hours
            SELECT response_time_hours, COALESCE(resolution_time_hours, 72)
            INTO v_response_hours, v_resolution_hours
            FROM %I.ticket_priorities
            WHERE id = v_ticket.priority_id;
            
            v_response_hours := COALESCE(v_response_hours, 24);
            v_resolution_hours := COALESCE(v_resolution_hours, 72);

            -- =====================================================
            -- Calculate SLA using TARGET TEAM's business hours
            -- This is the key change for team-level overrides!
            -- =====================================================
            v_new_response_due := public.calculate_business_hours_deadline(
                NOW(), 
                v_response_hours, 
                %L,
                p_target_team_id  -- Use TARGET team's settings
            );
            v_new_resolution_due := public.calculate_business_hours_deadline(
                NOW(), 
                v_resolution_hours, 
                %L,
                p_target_team_id  -- Use TARGET team's settings
            );

            v_new_escalation_count := COALESCE(v_ticket.escalation_count, 0) + 1;

            -- Update the ticket
            UPDATE %I.tickets
            SET 
                status = 'open',
                team_id = p_target_team_id,
                assignee_id = NULL,
                escalated_from_team_id = v_ticket.team_id,
                escalated_by_user_id = v_user_id,
                escalation_count = v_new_escalation_count,
                escalated_at = NOW(),
                is_escalated = true,
                escalation_reason = p_reason,
                needs_manager_review = false,
                response_due_at = v_new_response_due,
                resolution_due_at = v_new_resolution_due,
                updated_at = NOW()
            WHERE id = p_ticket_id;

            -- Record in escalation history
            v_history_id := gen_random_uuid();
            INSERT INTO %I.escalation_history (
                id, ticket_id, from_team_id, to_team_id,
                escalated_by_user_id, reason, was_pending_extension_cancelled,
                created_at
            ) VALUES (
                v_history_id, p_ticket_id, v_ticket.team_id, p_target_team_id,
                v_user_id, p_reason, v_had_pending_extension,
                NOW()
            );

            RETURN jsonb_build_object(
                'success', true,
                'message', 'Ticket escalated successfully',
                'history_id', v_history_id
            );
        END;
        $func$;
    $inner$, schema_name, schema_name, schema_name, schema_name, schema_name, schema_name, 
            schema_name, schema_name, schema_name, schema_name, schema_name, schema_name, 
            schema_name, schema_name, schema_name);

    RAISE NOTICE 'Updated escalate_ticket function for schema: % (with team_id support)', schema_name;
END;
$$ LANGUAGE plpgsql;


-- ============================================================
-- PART 4: Apply to all templates and tenants
-- ============================================================

-- Apply trigger fix to all templates
SELECT create_sla_reset_trigger_for_schema('template_hotel');
SELECT create_sla_reset_trigger_for_schema('template_hospital');
SELECT create_sla_reset_trigger_for_schema('template_software');
SELECT create_sla_reset_trigger_for_schema('template_education');
SELECT create_sla_reset_trigger_for_schema('template_retail');
SELECT create_sla_reset_trigger_for_schema('template_realestate');
SELECT create_sla_reset_trigger_for_schema('template_manufacturing');
SELECT create_sla_reset_trigger_for_schema('template_finance');

-- Apply escalate_ticket fix to all templates
SELECT update_escalate_ticket_for_schema('template_hotel');
SELECT update_escalate_ticket_for_schema('template_hospital');
SELECT update_escalate_ticket_for_schema('template_software');
SELECT update_escalate_ticket_for_schema('template_education');
SELECT update_escalate_ticket_for_schema('template_retail');
SELECT update_escalate_ticket_for_schema('template_realestate');
SELECT update_escalate_ticket_for_schema('template_manufacturing');
SELECT update_escalate_ticket_for_schema('template_finance');

-- Apply to existing tenant schemas
DO $$
DECLARE
    tenant_rec RECORD;
BEGIN
    FOR tenant_rec IN 
        SELECT schema_name FROM public.tenants 
        WHERE schema_name IS NOT NULL AND status = 'active'
    LOOP
        PERFORM create_sla_reset_trigger_for_schema(tenant_rec.schema_name);
        PERFORM update_escalate_ticket_for_schema(tenant_rec.schema_name);
    END LOOP;
END $$;


-- ============================================================
-- COMPLETION NOTICE
-- ============================================================
DO $$
BEGIN
    RAISE NOTICE '=====================================================';
    RAISE NOTICE 'ALL SLA RPC FUNCTIONS UPDATED WITH TEAM_ID SUPPORT';
    RAISE NOTICE '=====================================================';
    RAISE NOTICE 'Updated:';
    RAISE NOTICE '  - create_ticket RPC - now passes team_id';
    RAISE NOTICE '  - reset_sla_on_reassignment - now passes NEW.team_id';
    RAISE NOTICE '  - escalate_ticket - now passes p_target_team_id';
    RAISE NOTICE '';
    RAISE NOTICE 'SLA deadlines now respect team-level business hours!';
    RAISE NOTICE '=====================================================';
END $$;
