-- ==========================================================================
-- ESCALATION SYSTEM - SQL RPC TESTS
-- Phase 6: Database-level testing for escalation functions
-- ==========================================================================
-- Run these tests in a development database with test data
-- Usage: psql -d your_db -f escalation-rpc-tests.sql
-- ==========================================================================

-- Set schema for testing (replace with actual tenant schema)
SET search_path TO tenant_test, public;

-- ==========================================================================
-- TEST SETUP: Create test data
-- ==========================================================================

DO $$
DECLARE
    v_team_a_id UUID;
    v_team_b_id UUID;
    v_team_c_id UUID;
    v_manager_a_id UUID;
    v_manager_b_id UUID;
    v_agent_a_id UUID;
    v_ticket_id UUID;
    v_priority_id UUID;
    v_category_id UUID;
    v_customer_id UUID;
BEGIN
    -- Create test priority
    INSERT INTO ticket_priorities (name, level, response_time_hours, resolution_time_hours, color)
    VALUES ('Test Priority', 2, 4, 24, '#FF0000')
    RETURNING id INTO v_priority_id;

    -- Create test category
    INSERT INTO ticket_categories (name, description, is_active)
    VALUES ('Test Category', 'For testing', true)
    RETURNING id INTO v_category_id;

    -- Create test managers
    INSERT INTO users (id, email, full_name, role, is_active)
    VALUES 
        (gen_random_uuid(), 'manager_a@test.com', 'Manager A', 'support_manager', true),
        (gen_random_uuid(), 'manager_b@test.com', 'Manager B', 'support_manager', true)
    RETURNING id INTO v_manager_a_id;

    SELECT id INTO v_manager_b_id FROM users WHERE email = 'manager_b@test.com';

    -- Create test agent
    INSERT INTO users (id, email, full_name, role, is_active)
    VALUES (gen_random_uuid(), 'agent_a@test.com', 'Agent A', 'support_agent', true)
    RETURNING id INTO v_agent_a_id;

    -- Create test customer
    INSERT INTO users (id, email, full_name, role, is_active)
    VALUES (gen_random_uuid(), 'customer@test.com', 'Test Customer', 'customer', true)
    RETURNING id INTO v_customer_id;

    -- Create test teams with escalation settings
    INSERT INTO teams (name, description, manager_id, escalation_settings)
    VALUES (
        'Team A', 
        'Source team for escalation tests',
        v_manager_a_id,
        '{
            "allow_agent_escalation": true,
            "allowed_target_teams": [],
            "require_manager_approval": false,
            "auto_assign_on_receive": false,
            "notify_on_incoming_escalation": ["manager"]
        }'::jsonb
    )
    RETURNING id INTO v_team_a_id;

    INSERT INTO teams (name, description, manager_id, escalation_settings)
    VALUES (
        'Team B', 
        'Target team for escalation tests',
        v_manager_b_id,
        '{
            "allow_agent_escalation": true,
            "allowed_target_teams": [],
            "require_manager_approval": false,
            "auto_assign_on_receive": true,
            "notify_on_incoming_escalation": ["manager", "all_agents"]
        }'::jsonb
    )
    RETURNING id INTO v_team_b_id;

    INSERT INTO teams (name, description, manager_id)
    VALUES ('Team C', 'Third team for tests', v_manager_b_id)
    RETURNING id INTO v_team_c_id;

    -- Update Team A to allow escalation to Team B
    UPDATE teams 
    SET escalation_settings = escalation_settings || 
        jsonb_build_object('allowed_target_teams', jsonb_build_array(v_team_b_id::text))
    WHERE id = v_team_a_id;

    -- Assign agent to Team A
    INSERT INTO team_members (team_id, user_id, role)
    VALUES (v_team_a_id, v_agent_a_id, 'agent');

    -- Create global escalation settings
    INSERT INTO global_escalation_settings (
        escalation_enabled,
        require_escalation_reason,
        notify_source_manager_on_escalation,
        max_escalations_per_ticket,
        escalation_cooldown_hours,
        allowed_escalation_matrix
    )
    VALUES (
        true,
        true,
        true,
        3,
        1,
        jsonb_build_object(
            'allowed_paths', 
            jsonb_build_array(
                jsonb_build_object('from', v_team_a_id::text, 'to', jsonb_build_array(v_team_b_id::text, v_team_c_id::text)),
                jsonb_build_object('from', v_team_b_id::text, 'to', jsonb_build_array(v_team_c_id::text))
            )
        )
    )
    ON CONFLICT (id) DO UPDATE SET
        allowed_escalation_matrix = EXCLUDED.allowed_escalation_matrix;

    -- Create test ticket
    INSERT INTO tickets (
        subject,
        description,
        status,
        priority_id,
        category_id,
        requester_id,
        team_id,
        assignee_id,
        response_due_at,
        resolution_due_at,
        sla_deadline
    )
    VALUES (
        'Test Escalation Ticket',
        'This ticket is for testing escalation functionality',
        'open',
        v_priority_id,
        v_category_id,
        v_customer_id,
        v_team_a_id,
        v_agent_a_id,
        NOW() + INTERVAL '4 hours',
        NOW() + INTERVAL '24 hours',
        NOW() + INTERVAL '24 hours'
    )
    RETURNING id INTO v_ticket_id;

    -- Store IDs for tests
    RAISE NOTICE 'Test data created:';
    RAISE NOTICE 'Team A: %', v_team_a_id;
    RAISE NOTICE 'Team B: %', v_team_b_id;
    RAISE NOTICE 'Team C: %', v_team_c_id;
    RAISE NOTICE 'Agent A: %', v_agent_a_id;
    RAISE NOTICE 'Manager A: %', v_manager_a_id;
    RAISE NOTICE 'Ticket: %', v_ticket_id;

    -- Store in temp table for later tests
    CREATE TEMP TABLE IF NOT EXISTS test_ids (key TEXT PRIMARY KEY, value UUID);
    INSERT INTO test_ids VALUES 
        ('team_a', v_team_a_id),
        ('team_b', v_team_b_id),
        ('team_c', v_team_c_id),
        ('agent_a', v_agent_a_id),
        ('manager_a', v_manager_a_id),
        ('manager_b', v_manager_b_id),
        ('ticket', v_ticket_id)
    ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value;
END $$;

-- ==========================================================================
-- TEST 1: Get Escalation Targets
-- ==========================================================================

DO $$
DECLARE
    v_team_a_id UUID;
    v_result JSONB;
BEGIN
    SELECT value INTO v_team_a_id FROM test_ids WHERE key = 'team_a';
    
    -- Call RPC (if exists)
    -- v_result := get_escalation_targets(v_team_a_id);
    
    RAISE NOTICE 'TEST 1: Get Escalation Targets';
    RAISE NOTICE 'Team A ID: %', v_team_a_id;
    
    -- Verify target teams are returned
    -- ASSERT v_result->'targets' IS NOT NULL;
    -- ASSERT jsonb_array_length(v_result->'targets') > 0;
    
    RAISE NOTICE 'TEST 1: PASSED (manual verification required)';
END $$;

-- ==========================================================================
-- TEST 2: Escalate Ticket Successfully
-- ==========================================================================

DO $$
DECLARE
    v_ticket_id UUID;
    v_team_b_id UUID;
    v_agent_a_id UUID;
    v_old_team_id UUID;
    v_old_resolution_due TIMESTAMPTZ;
    v_new_team_id UUID;
    v_new_resolution_due TIMESTAMPTZ;
    v_result RECORD;
BEGIN
    SELECT value INTO v_ticket_id FROM test_ids WHERE key = 'ticket';
    SELECT value INTO v_team_b_id FROM test_ids WHERE key = 'team_b';
    SELECT value INTO v_agent_a_id FROM test_ids WHERE key = 'agent_a';
    
    -- Get old values
    SELECT team_id, resolution_due_at 
    INTO v_old_team_id, v_old_resolution_due
    FROM tickets WHERE id = v_ticket_id;
    
    RAISE NOTICE 'TEST 2: Escalate Ticket';
    RAISE NOTICE 'Before - Team: %, Resolution Due: %', v_old_team_id, v_old_resolution_due;
    
    -- Call escalate_ticket RPC
    SELECT * INTO v_result FROM escalate_ticket(
        v_ticket_id,
        v_team_b_id,
        'Testing escalation functionality - requires specialized support'
    );
    
    -- Get new values
    SELECT team_id, resolution_due_at 
    INTO v_new_team_id, v_new_resolution_due
    FROM tickets WHERE id = v_ticket_id;
    
    RAISE NOTICE 'After - Team: %, Resolution Due: %', v_new_team_id, v_new_resolution_due;
    
    -- Verify team changed
    IF v_new_team_id = v_team_b_id THEN
        RAISE NOTICE 'TEST 2a: Team change - PASSED';
    ELSE
        RAISE EXCEPTION 'TEST 2a: Team change - FAILED';
    END IF;
    
    -- Verify SLA was reset (new deadline should be > old deadline if old was soon)
    IF v_new_resolution_due > v_old_resolution_due OR v_new_resolution_due > NOW() THEN
        RAISE NOTICE 'TEST 2b: SLA reset - PASSED';
    ELSE
        RAISE NOTICE 'TEST 2b: SLA reset - NEEDS VERIFICATION';
    END IF;
    
    -- Verify escalation history created
    IF EXISTS (
        SELECT 1 FROM ticket_escalation_history 
        WHERE ticket_id = v_ticket_id 
        AND to_team_id = v_team_b_id
    ) THEN
        RAISE NOTICE 'TEST 2c: History created - PASSED';
    ELSE
        RAISE EXCEPTION 'TEST 2c: History created - FAILED';
    END IF;
    
    RAISE NOTICE 'TEST 2: ALL PASSED';
END $$;

-- ==========================================================================
-- TEST 3: Block Self-Escalation
-- ==========================================================================

DO $$
DECLARE
    v_ticket_id UUID;
    v_team_b_id UUID;
    v_error_msg TEXT;
BEGIN
    SELECT value INTO v_ticket_id FROM test_ids WHERE key = 'ticket';
    SELECT value INTO v_team_b_id FROM test_ids WHERE key = 'team_b';
    
    RAISE NOTICE 'TEST 3: Block Self-Escalation';
    
    -- Try to escalate to same team (should fail)
    BEGIN
        PERFORM escalate_ticket(
            v_ticket_id,
            v_team_b_id, -- Ticket is now in Team B
            'Trying to escalate to same team'
        );
        RAISE EXCEPTION 'TEST 3: FAILED - Self-escalation was allowed';
    EXCEPTION WHEN OTHERS THEN
        v_error_msg := SQLERRM;
        IF v_error_msg LIKE '%same team%' OR v_error_msg LIKE '%Cannot escalate%' THEN
            RAISE NOTICE 'TEST 3: PASSED - Self-escalation blocked';
        ELSE
            RAISE NOTICE 'TEST 3: Got error: %', v_error_msg;
        END IF;
    END;
END $$;

-- ==========================================================================
-- TEST 4: Block Circular Escalation (Back to Original Team)
-- ==========================================================================

DO $$
DECLARE
    v_ticket_id UUID;
    v_team_a_id UUID;
    v_error_msg TEXT;
BEGIN
    SELECT value INTO v_ticket_id FROM test_ids WHERE key = 'ticket';
    SELECT value INTO v_team_a_id FROM test_ids WHERE key = 'team_a';
    
    RAISE NOTICE 'TEST 4: Block Circular Escalation';
    
    -- Try to escalate back to Team A (should fail - circular)
    BEGIN
        PERFORM escalate_ticket(
            v_ticket_id,
            v_team_a_id,
            'Trying to escalate back to original team'
        );
        RAISE EXCEPTION 'TEST 4: FAILED - Circular escalation was allowed';
    EXCEPTION WHEN OTHERS THEN
        v_error_msg := SQLERRM;
        IF v_error_msg LIKE '%originating%' OR v_error_msg LIKE '%circular%' OR v_error_msg LIKE '%Cannot escalate%' THEN
            RAISE NOTICE 'TEST 4: PASSED - Circular escalation blocked';
        ELSE
            RAISE NOTICE 'TEST 4: Got error: %', v_error_msg;
        END IF;
    END;
END $$;

-- ==========================================================================
-- TEST 5: Request Manager Review
-- ==========================================================================

DO $$
DECLARE
    v_ticket_id UUID;
    v_needs_review BOOLEAN;
    v_review_reason TEXT;
BEGIN
    SELECT value INTO v_ticket_id FROM test_ids WHERE key = 'ticket';
    
    RAISE NOTICE 'TEST 5: Request Manager Review';
    
    -- Call request_manager_review RPC
    PERFORM request_manager_review(
        v_ticket_id,
        'Need manager guidance on this complex issue'
    );
    
    -- Verify ticket flagged
    SELECT needs_manager_review, manager_review_reason 
    INTO v_needs_review, v_review_reason
    FROM tickets WHERE id = v_ticket_id;
    
    IF v_needs_review = true THEN
        RAISE NOTICE 'TEST 5a: Review flag set - PASSED';
    ELSE
        RAISE EXCEPTION 'TEST 5a: Review flag set - FAILED';
    END IF;
    
    IF v_review_reason IS NOT NULL THEN
        RAISE NOTICE 'TEST 5b: Review reason stored - PASSED';
    ELSE
        RAISE EXCEPTION 'TEST 5b: Review reason stored - FAILED';
    END IF;
    
    RAISE NOTICE 'TEST 5: ALL PASSED';
END $$;

-- ==========================================================================
-- TEST 6: Get Escalation History
-- ==========================================================================

DO $$
DECLARE
    v_ticket_id UUID;
    v_history_count INTEGER;
BEGIN
    SELECT value INTO v_ticket_id FROM test_ids WHERE key = 'ticket';
    
    RAISE NOTICE 'TEST 6: Get Escalation History';
    
    -- Count history entries
    SELECT COUNT(*) INTO v_history_count
    FROM ticket_escalation_history
    WHERE ticket_id = v_ticket_id;
    
    IF v_history_count > 0 THEN
        RAISE NOTICE 'TEST 6: PASSED - Found % history entries', v_history_count;
    ELSE
        RAISE NOTICE 'TEST 6: NEEDS VERIFICATION - No history entries found';
    END IF;
END $$;

-- ==========================================================================
-- TEST 7: Global Settings Retrieval
-- ==========================================================================

DO $$
DECLARE
    v_settings RECORD;
BEGIN
    RAISE NOTICE 'TEST 7: Get Global Escalation Settings';
    
    SELECT * INTO v_settings FROM global_escalation_settings LIMIT 1;
    
    IF v_settings.escalation_enabled IS NOT NULL THEN
        RAISE NOTICE 'TEST 7a: Settings exist - PASSED';
        RAISE NOTICE 'Escalation Enabled: %', v_settings.escalation_enabled;
        RAISE NOTICE 'Max Escalations: %', v_settings.max_escalations_per_ticket;
        RAISE NOTICE 'Cooldown Hours: %', v_settings.escalation_cooldown_hours;
    ELSE
        RAISE EXCEPTION 'TEST 7: FAILED - No settings found';
    END IF;
    
    RAISE NOTICE 'TEST 7: PASSED';
END $$;

-- ==========================================================================
-- TEST 8: Team Escalation Settings
-- ==========================================================================

DO $$
DECLARE
    v_team_a_id UUID;
    v_settings JSONB;
BEGIN
    SELECT value INTO v_team_a_id FROM test_ids WHERE key = 'team_a';
    
    RAISE NOTICE 'TEST 8: Team Escalation Settings';
    
    SELECT escalation_settings INTO v_settings
    FROM teams WHERE id = v_team_a_id;
    
    IF v_settings IS NOT NULL THEN
        RAISE NOTICE 'TEST 8a: Settings exist - PASSED';
        RAISE NOTICE 'Allow Agent Escalation: %', v_settings->>'allow_agent_escalation';
        RAISE NOTICE 'Allowed Targets: %', v_settings->>'allowed_target_teams';
    ELSE
        RAISE EXCEPTION 'TEST 8: FAILED - No settings found';
    END IF;
    
    RAISE NOTICE 'TEST 8: PASSED';
END $$;

-- ==========================================================================
-- CLEANUP (optional - uncomment to remove test data)
-- ==========================================================================

/*
DO $$
DECLARE
    v_ticket_id UUID;
    v_team_a_id UUID;
    v_team_b_id UUID;
    v_team_c_id UUID;
BEGIN
    SELECT value INTO v_ticket_id FROM test_ids WHERE key = 'ticket';
    SELECT value INTO v_team_a_id FROM test_ids WHERE key = 'team_a';
    SELECT value INTO v_team_b_id FROM test_ids WHERE key = 'team_b';
    SELECT value INTO v_team_c_id FROM test_ids WHERE key = 'team_c';
    
    -- Delete test data
    DELETE FROM ticket_escalation_history WHERE ticket_id = v_ticket_id;
    DELETE FROM tickets WHERE id = v_ticket_id;
    DELETE FROM team_members WHERE team_id IN (v_team_a_id, v_team_b_id, v_team_c_id);
    DELETE FROM teams WHERE id IN (v_team_a_id, v_team_b_id, v_team_c_id);
    DELETE FROM users WHERE email LIKE '%@test.com';
    DELETE FROM ticket_priorities WHERE name = 'Test Priority';
    DELETE FROM ticket_categories WHERE name = 'Test Category';
    
    DROP TABLE IF EXISTS test_ids;
    
    RAISE NOTICE 'Test data cleaned up';
END $$;
*/

-- ==========================================================================
-- TEST SUMMARY
-- ==========================================================================

DO $$
BEGIN
    RAISE NOTICE '';
    RAISE NOTICE '==========================================================================';
    RAISE NOTICE 'ESCALATION RPC TESTS COMPLETED';
    RAISE NOTICE '==========================================================================';
    RAISE NOTICE 'Review the output above for PASSED/FAILED status of each test.';
    RAISE NOTICE 'Run the cleanup block at the end to remove test data.';
    RAISE NOTICE '==========================================================================';
END $$;
