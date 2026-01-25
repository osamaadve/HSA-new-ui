-- ============================================================================
-- Phase 4: Auto-Routing Functions
-- ============================================================================
-- Purpose: Implements the 4-step routing pipeline for Civil Services
--   1. Service Detection - Match ticket text to service_catalog
--   2. Category Assignment - Use service_catalog.category_id
--   3. Team Assignment - Use ticket_categories.default_team_id
--   4. Agent Assignment - Round-robin or least-busy
--
-- Created: 2026-01-25
-- ============================================================================

-- ============================================================================
-- DROP existing functions (safe - uses IF EXISTS)
-- ============================================================================
DROP FUNCTION IF EXISTS detect_service_from_text(TEXT, TEXT, TEXT, FLOAT);
DROP FUNCTION IF EXISTS get_next_available_agent(TEXT, UUID, UUID);
DROP FUNCTION IF EXISTS auto_route_ticket(UUID, UUID);
DROP FUNCTION IF EXISTS preview_ticket_routing(UUID, TEXT, TEXT);
DROP FUNCTION IF EXISTS trigger_auto_route_new_ticket();

-- ============================================================================
-- 1. Service Detection Function
-- ============================================================================
-- Matches ticket subject/description to service catalog entries using text search
-- Returns the best matching service_catalog_id or NULL if no match found

CREATE OR REPLACE FUNCTION detect_service_from_text(
    p_schema_name TEXT,
    p_subject TEXT,
    p_description TEXT DEFAULT NULL,
    p_min_similarity FLOAT DEFAULT 0.3
)
RETURNS TABLE (
    service_id UUID,
    service_name TEXT,
    category_id UUID,
    similarity_score FLOAT
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_search_text TEXT;
BEGIN
    -- Combine subject and description for matching
    v_search_text := LOWER(COALESCE(p_subject, '') || ' ' || COALESCE(p_description, ''));
    
    -- Return matching services ordered by relevance
    RETURN QUERY EXECUTE format('
        SELECT 
            sc.id AS service_id,
            sc.service_name_ar AS service_name,
            sc.category_id,
            -- Calculate similarity score based on keyword matches
            (
                CASE WHEN LOWER(sc.service_name_ar) = $1 THEN 1.0
                WHEN $1 ILIKE ''%%'' || sc.service_name_ar || ''%%'' THEN 0.9
                WHEN sc.service_name_ar ILIKE ''%%'' || 
                    (SELECT string_agg(word, ''%%'') FROM unnest(string_to_array($1, '' '')) AS word WHERE length(word) > 2)
                    || ''%%'' THEN 0.7
                ELSE 
                    -- Simple word overlap scoring
                    (SELECT COUNT(*)::float / GREATEST(array_length(string_to_array(LOWER(sc.service_name_ar), '' ''), 1), 1)
                     FROM unnest(string_to_array(LOWER(sc.service_name_ar), '' '')) AS svc_word
                     WHERE $1 ILIKE ''%%'' || svc_word || ''%%'' AND length(svc_word) > 2)
                END
            )::FLOAT AS similarity_score
        FROM %I.service_catalog sc
        WHERE sc.is_active = true
        HAVING (
            CASE WHEN LOWER(sc.service_name_ar) = $1 THEN 1.0
            WHEN $1 ILIKE ''%%'' || sc.service_name_ar || ''%%'' THEN 0.9
            WHEN sc.service_name_ar ILIKE ''%%'' || 
                (SELECT string_agg(word, ''%%'') FROM unnest(string_to_array($1, '' '')) AS word WHERE length(word) > 2)
                || ''%%'' THEN 0.7
            ELSE 
                (SELECT COUNT(*)::float / GREATEST(array_length(string_to_array(LOWER(sc.service_name_ar), '' ''), 1), 1)
                 FROM unnest(string_to_array(LOWER(sc.service_name_ar), '' '')) AS svc_word
                 WHERE $1 ILIKE ''%%'' || svc_word || ''%%'' AND length(svc_word) > 2)
            END
        ) >= $2
        ORDER BY similarity_score DESC
        LIMIT 5
    ', p_schema_name)
    USING v_search_text, p_min_similarity;
END;
$$;

COMMENT ON FUNCTION detect_service_from_text IS 
'Detects matching services from ticket text using keyword matching. Returns top 5 matches above threshold.';

-- ============================================================================
-- 2. Get Next Available Agent Function
-- ============================================================================
-- Implements round-robin and least-busy agent assignment strategies

CREATE OR REPLACE FUNCTION get_next_available_agent(
    p_schema_name TEXT,
    p_team_id UUID,
    p_assignment_method TEXT DEFAULT 'round_robin' -- 'round_robin', 'least_busy', 'unassigned'
)
RETURNS TABLE (
    agent_id UUID,
    agent_name TEXT,
    open_ticket_count INTEGER,
    assignment_reason TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
    IF p_assignment_method = 'unassigned' THEN
        -- No auto-assignment, return NULL
        RETURN;
    END IF;

    IF p_assignment_method = 'least_busy' THEN
        -- Return agent with least open tickets
        RETURN QUERY EXECUTE format('
            WITH agent_workload AS (
                SELECT 
                    u.id AS agent_id,
                    u.full_name AS agent_name,
                    COUNT(t.id) FILTER (WHERE t.status IN (''open'', ''in_progress'', ''pending'')) AS open_tickets
                FROM %I.users u
                LEFT JOIN %I.tickets t ON t.assignee_id = u.id
                WHERE u.team_id = $1
                  AND u.role = ''support_agent''
                  AND u.is_active = true
                GROUP BY u.id, u.full_name
            )
            SELECT 
                agent_id,
                agent_name,
                open_tickets::INTEGER AS open_ticket_count,
                ''least_busy''::TEXT AS assignment_reason
            FROM agent_workload
            ORDER BY open_tickets ASC, agent_id
            LIMIT 1
        ', p_schema_name, p_schema_name)
        USING p_team_id;
    ELSE
        -- Default: Round-robin based on last assignment time
        RETURN QUERY EXECUTE format('
            WITH agent_assignments AS (
                SELECT 
                    u.id AS agent_id,
                    u.full_name AS agent_name,
                    COUNT(t.id) FILTER (WHERE t.status IN (''open'', ''in_progress'', ''pending'')) AS open_tickets,
                    MAX(t.created_at) AS last_assigned_at
                FROM %I.users u
                LEFT JOIN %I.tickets t ON t.assignee_id = u.id
                WHERE u.team_id = $1
                  AND u.role = ''support_agent''
                  AND u.is_active = true
                GROUP BY u.id, u.full_name
            )
            SELECT 
                agent_id,
                agent_name,
                open_tickets::INTEGER AS open_ticket_count,
                ''round_robin''::TEXT AS assignment_reason
            FROM agent_assignments
            ORDER BY last_assigned_at ASC NULLS FIRST, agent_id
            LIMIT 1
        ', p_schema_name, p_schema_name)
        USING p_team_id;
    END IF;
END;
$$;

COMMENT ON FUNCTION get_next_available_agent IS 
'Returns the next agent to assign a ticket to based on team and assignment method.';

-- ============================================================================
-- 3. Main Auto-Routing Function
-- ============================================================================
-- Implements the complete 4-step routing pipeline

CREATE OR REPLACE FUNCTION auto_route_ticket(
    p_schema_name TEXT,
    p_ticket_id UUID,
    p_subject TEXT,
    p_description TEXT DEFAULT NULL,
    p_service_catalog_id UUID DEFAULT NULL,  -- If already known (e.g., from chat)
    p_category_id UUID DEFAULT NULL,         -- If manually selected
    p_requester_id UUID DEFAULT NULL         -- For district inheritance
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_result JSONB;
    v_service_id UUID;
    v_service_name TEXT;
    v_category_id UUID;
    v_category_name TEXT;
    v_team_id UUID;
    v_team_name TEXT;
    v_agent_id UUID;
    v_agent_name TEXT;
    v_district_id UUID;
    v_priority_id UUID;
    v_default_category_id UUID;
    v_default_team_id UUID;
    v_assignment_method TEXT := 'round_robin';
    v_step_log JSONB := '[]'::JSONB;
BEGIN
    -- Initialize result
    v_result := jsonb_build_object(
        'success', true,
        'routing_applied', false
    );

    -- ========================================================================
    -- STEP 0: Get defaults and customer district
    -- ========================================================================
    
    -- Get customer's district
    IF p_requester_id IS NOT NULL THEN
        EXECUTE format('
            SELECT district_id FROM %I.users WHERE id = $1
        ', p_schema_name)
        INTO v_district_id
        USING p_requester_id;
    END IF;

    -- Get default "General Inquiry" category
    EXECUTE format('
        SELECT id FROM %I.ticket_categories 
        WHERE name ILIKE ''%%استفسار%%'' OR name ILIKE ''%%عام%%'' OR name ILIKE ''%%general%%''
        AND is_active = true
        LIMIT 1
    ', p_schema_name)
    INTO v_default_category_id;

    -- Get default team (first active team if no category team)
    EXECUTE format('
        SELECT id FROM %I.teams WHERE is_active = true ORDER BY created_at LIMIT 1
    ', p_schema_name)
    INTO v_default_team_id;

    -- ========================================================================
    -- STEP 1: Service Detection
    -- ========================================================================
    
    IF p_service_catalog_id IS NOT NULL THEN
        -- Service already provided
        EXECUTE format('
            SELECT id, service_name_ar, category_id 
            FROM %I.service_catalog 
            WHERE id = $1 AND is_active = true
        ', p_schema_name)
        INTO v_service_id, v_service_name, v_category_id
        USING p_service_catalog_id;
        
        v_step_log := v_step_log || jsonb_build_object(
            'step', 1,
            'action', 'service_provided',
            'service_id', v_service_id,
            'service_name', v_service_name
        );
    ELSE
        -- Detect service from text
        SELECT service_id, service_name, ds.category_id
        INTO v_service_id, v_service_name, v_category_id
        FROM detect_service_from_text(p_schema_name, p_subject, p_description, 0.4) ds
        LIMIT 1;
        
        IF v_service_id IS NOT NULL THEN
            v_step_log := v_step_log || jsonb_build_object(
                'step', 1,
                'action', 'service_detected',
                'service_id', v_service_id,
                'service_name', v_service_name
            );
        ELSE
            v_step_log := v_step_log || jsonb_build_object(
                'step', 1,
                'action', 'no_service_match',
                'fallback', 'general_inquiry'
            );
        END IF;
    END IF;

    -- ========================================================================
    -- STEP 2: Category Assignment
    -- ========================================================================
    
    IF p_category_id IS NOT NULL THEN
        -- Category manually provided, use it
        v_category_id := p_category_id;
        v_step_log := v_step_log || jsonb_build_object(
            'step', 2,
            'action', 'category_provided',
            'category_id', v_category_id
        );
    ELSIF v_category_id IS NOT NULL THEN
        -- Category from service detection
        v_step_log := v_step_log || jsonb_build_object(
            'step', 2,
            'action', 'category_from_service',
            'category_id', v_category_id
        );
    ELSE
        -- Fallback to default category
        v_category_id := v_default_category_id;
        v_step_log := v_step_log || jsonb_build_object(
            'step', 2,
            'action', 'category_fallback',
            'category_id', v_category_id
        );
    END IF;

    -- Get category details and team
    IF v_category_id IS NOT NULL THEN
        EXECUTE format('
            SELECT c.id, c.name, c.default_team_id, t.name
            FROM %I.ticket_categories c
            LEFT JOIN %I.teams t ON c.default_team_id = t.id
            WHERE c.id = $1
        ', p_schema_name, p_schema_name)
        INTO v_category_id, v_category_name, v_team_id, v_team_name
        USING v_category_id;
    END IF;

    -- ========================================================================
    -- STEP 3: Team Assignment
    -- ========================================================================
    
    IF v_team_id IS NOT NULL THEN
        v_step_log := v_step_log || jsonb_build_object(
            'step', 3,
            'action', 'team_from_category',
            'team_id', v_team_id,
            'team_name', v_team_name
        );
    ELSE
        -- Fallback to default team
        v_team_id := v_default_team_id;
        
        EXECUTE format('
            SELECT name FROM %I.teams WHERE id = $1
        ', p_schema_name)
        INTO v_team_name
        USING v_team_id;
        
        v_step_log := v_step_log || jsonb_build_object(
            'step', 3,
            'action', 'team_fallback',
            'team_id', v_team_id,
            'team_name', v_team_name
        );
    END IF;

    -- ========================================================================
    -- STEP 4: Agent Assignment
    -- ========================================================================
    
    IF v_team_id IS NOT NULL THEN
        -- Get assignment method from team settings (default: round_robin)
        EXECUTE format('
            SELECT COALESCE(settings->>''assignment_method'', ''round_robin'')
            FROM %I.teams WHERE id = $1
        ', p_schema_name)
        INTO v_assignment_method
        USING v_team_id;

        -- Get next available agent
        SELECT agent_id, agent_name
        INTO v_agent_id, v_agent_name
        FROM get_next_available_agent(p_schema_name, v_team_id, v_assignment_method);
        
        IF v_agent_id IS NOT NULL THEN
            v_step_log := v_step_log || jsonb_build_object(
                'step', 4,
                'action', 'agent_assigned',
                'agent_id', v_agent_id,
                'agent_name', v_agent_name,
                'method', v_assignment_method
            );
        ELSE
            v_step_log := v_step_log || jsonb_build_object(
                'step', 4,
                'action', 'no_agent_available',
                'reason', 'All agents offline or no agents in team'
            );
        END IF;
    END IF;

    -- ========================================================================
    -- Apply routing to ticket
    -- ========================================================================
    
    IF p_ticket_id IS NOT NULL THEN
        EXECUTE format('
            UPDATE %I.tickets SET
                service_catalog_id = COALESCE($1, service_catalog_id),
                category_id = COALESCE($2, category_id),
                team_id = COALESCE($3, team_id),
                assignee_id = COALESCE($4, assignee_id),
                district_id = COALESCE(district_id, $5),
                updated_at = NOW()
            WHERE id = $6
        ', p_schema_name)
        USING v_service_id, v_category_id, v_team_id, v_agent_id, v_district_id, p_ticket_id;
        
        v_result := v_result || jsonb_build_object('routing_applied', true);
    END IF;

    -- ========================================================================
    -- Build final result
    -- ========================================================================
    
    v_result := v_result || jsonb_build_object(
        'routing', jsonb_build_object(
            'service_id', v_service_id,
            'service_name', v_service_name,
            'category_id', v_category_id,
            'category_name', v_category_name,
            'team_id', v_team_id,
            'team_name', v_team_name,
            'agent_id', v_agent_id,
            'agent_name', v_agent_name,
            'district_id', v_district_id
        ),
        'steps', v_step_log
    );

    RETURN v_result;
END;
$$;

COMMENT ON FUNCTION auto_route_ticket IS 
'Main auto-routing function implementing the 4-step routing pipeline for Civil Services tickets.';

-- ============================================================================
-- 4. Trigger for Auto-Routing on New Tickets
-- ============================================================================
-- Optional: Can be enabled per-tenant to auto-route tickets on creation

CREATE OR REPLACE FUNCTION trigger_auto_route_new_ticket()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_schema_name TEXT;
    v_routing_result JSONB;
BEGIN
    -- Get schema name from TG_TABLE_SCHEMA
    v_schema_name := TG_TABLE_SCHEMA;
    
    -- Only auto-route if no category/team/assignee already set
    IF NEW.category_id IS NULL OR NEW.team_id IS NULL THEN
        v_routing_result := auto_route_ticket(
            v_schema_name,
            NEW.id,
            NEW.subject,
            NEW.description,
            NEW.service_catalog_id,
            NEW.category_id,
            NEW.requester_id
        );
        
        -- Apply routing results
        NEW.service_catalog_id := COALESCE((v_routing_result->'routing'->>'service_id')::UUID, NEW.service_catalog_id);
        NEW.category_id := COALESCE((v_routing_result->'routing'->>'category_id')::UUID, NEW.category_id);
        NEW.team_id := COALESCE((v_routing_result->'routing'->>'team_id')::UUID, NEW.team_id);
        NEW.assignee_id := COALESCE((v_routing_result->'routing'->>'agent_id')::UUID, NEW.assignee_id);
        NEW.district_id := COALESCE((v_routing_result->'routing'->>'district_id')::UUID, NEW.district_id);
    END IF;
    
    RETURN NEW;
END;
$$;

COMMENT ON FUNCTION trigger_auto_route_new_ticket IS 
'Trigger function to auto-route tickets on INSERT. Enable per-tenant as needed.';

-- ============================================================================
-- 5. Helper: Preview Routing (without applying)
-- ============================================================================
-- Useful for UI to show predicted routing before ticket creation

CREATE OR REPLACE FUNCTION preview_ticket_routing(
    p_schema_name TEXT,
    p_subject TEXT,
    p_description TEXT DEFAULT NULL,
    p_service_catalog_id UUID DEFAULT NULL,
    p_category_id UUID DEFAULT NULL,
    p_requester_id UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
    -- Call auto_route_ticket with NULL ticket_id to get preview without applying
    RETURN auto_route_ticket(
        p_schema_name,
        NULL,  -- No ticket to update
        p_subject,
        p_description,
        p_service_catalog_id,
        p_category_id,
        p_requester_id
    );
END;
$$;

COMMENT ON FUNCTION preview_ticket_routing IS 
'Preview routing decisions without applying to any ticket. Useful for UI feedback.';

-- ============================================================================
-- 6. Enable Auto-Routing Trigger for tenant_taiz
-- ============================================================================
-- Uncomment to enable automatic routing on ticket creation

-- DROP TRIGGER IF EXISTS trg_auto_route_ticket ON tenant_taiz.tickets;
-- CREATE TRIGGER trg_auto_route_ticket
--     BEFORE INSERT ON tenant_taiz.tickets
--     FOR EACH ROW
--     EXECUTE FUNCTION trigger_auto_route_new_ticket();

-- ============================================================================
-- Verification Queries
-- ============================================================================
/*
-- Test service detection:
SELECT * FROM detect_service_from_text('tenant_taiz', 'أريد استخراج رخصة قيادة', NULL, 0.3);

-- Test agent assignment:
SELECT * FROM get_next_available_agent('tenant_taiz', '<team-uuid>', 'round_robin');

-- Test full routing preview:
SELECT * FROM preview_ticket_routing('tenant_taiz', 'مشكلة في رخصة القيادة', 'لا أستطيع تجديد الرخصة');

-- Test routing with application:
SELECT * FROM auto_route_ticket('tenant_taiz', '<ticket-uuid>', 'استفسار عن شهادة الميلاد');
*/
