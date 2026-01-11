-- ============================================================================
-- COMPREHENSIVE DATABASE CONSISTENCY DIAGNOSTIC SCRIPT
-- Generated: 2026-01-11
-- Purpose: Verify schema synchronization for agent status control feature
-- ============================================================================
-- This script performs SELECT-based queries ONLY (safe to run)
-- Run in Supabase SQL Editor and return JSON/Table results for gap analysis
-- ============================================================================

-- ============================================================================
-- SECTION 1: PUBLIC SCHEMA - CHECK RPC FUNCTIONS
-- ============================================================================

SELECT '=== SECTION 1: PUBLIC SCHEMA RPC FUNCTIONS ===' AS section;

-- 1.1 Check all public functions related to status control
SELECT 
    'public_functions' AS check_type,
    jsonb_agg(jsonb_build_object(
        'function_name', p.proname,
        'return_type', pg_get_function_result(p.oid),
        'arguments', pg_get_function_arguments(p.oid),
        'security_type', CASE WHEN p.prosecdef THEN 'DEFINER' ELSE 'INVOKER' END
    )) AS result
FROM pg_proc p
JOIN pg_namespace n ON p.pronamespace = n.oid
WHERE n.nspname = 'public'
AND p.proname IN (
    'get_team_status_permissions',
    'update_team_status_permissions',
    'get_pending_status_notifications',
    'review_pending_status'
);

-- 1.2 Check grants on public functions
SELECT 
    'public_function_grants' AS check_type,
    jsonb_agg(jsonb_build_object(
        'function_name', routine_name,
        'grantee', grantee,
        'privilege_type', privilege_type
    )) AS result
FROM information_schema.routine_privileges
WHERE routine_schema = 'public'
AND routine_name IN (
    'get_team_status_permissions',
    'update_team_status_permissions',
    'get_pending_status_notifications',
    'review_pending_status'
);

-- ============================================================================
-- SECTION 2: TENANT_NOJOMARWA SCHEMA - TABLE STRUCTURE
-- ============================================================================

SELECT '=== SECTION 2: TENANT_NOJOMARWA TABLE STRUCTURE ===' AS section;

-- 2.1 Check teams table has status_permissions column
SELECT 
    'teams_status_permissions_column' AS check_type,
    jsonb_build_object(
        'exists', EXISTS (
            SELECT 1 FROM information_schema.columns 
            WHERE table_schema = 'tenant_nojomarwa'
            AND table_name = 'teams'
            AND column_name = 'status_permissions'
        ),
        'column_info', (
            SELECT jsonb_build_object(
                'column_name', column_name,
                'data_type', data_type,
                'udt_name', udt_name,
                'column_default', column_default,
                'is_nullable', is_nullable
            )
            FROM information_schema.columns 
            WHERE table_schema = 'tenant_nojomarwa'
            AND table_name = 'teams'
            AND column_name = 'status_permissions'
        )
    ) AS result;

-- 2.2 Check pending_status_notifications table exists with correct columns
SELECT 
    'pending_status_notifications_table' AS check_type,
    jsonb_build_object(
        'table_exists', EXISTS (
            SELECT 1 FROM information_schema.tables 
            WHERE table_schema = 'tenant_nojomarwa'
            AND table_name = 'pending_status_notifications'
        ),
        'columns', (
            SELECT jsonb_agg(jsonb_build_object(
                'column_name', column_name,
                'data_type', data_type,
                'is_nullable', is_nullable,
                'column_default', column_default
            ) ORDER BY ordinal_position)
            FROM information_schema.columns 
            WHERE table_schema = 'tenant_nojomarwa'
            AND table_name = 'pending_status_notifications'
        )
    ) AS result;

-- 2.3 Check pending_status_notifications indexes
SELECT 
    'pending_status_notifications_indexes' AS check_type,
    jsonb_agg(jsonb_build_object(
        'index_name', indexname,
        'index_definition', indexdef
    )) AS result
FROM pg_indexes
WHERE schemaname = 'tenant_nojomarwa'
AND tablename = 'pending_status_notifications';

-- ============================================================================
-- SECTION 3: TENANT_NOJOMARWA SCHEMA - FUNCTIONS
-- ============================================================================

SELECT '=== SECTION 3: TENANT_NOJOMARWA SCHEMA FUNCTIONS ===' AS section;

-- 3.1 Check tenant schema functions exist
SELECT 
    'tenant_functions' AS check_type,
    jsonb_agg(jsonb_build_object(
        'function_name', p.proname,
        'return_type', pg_get_function_result(p.oid),
        'arguments', pg_get_function_arguments(p.oid),
        'security_type', CASE WHEN p.prosecdef THEN 'DEFINER' ELSE 'INVOKER' END
    )) AS result
FROM pg_proc p
JOIN pg_namespace n ON p.pronamespace = n.oid
WHERE n.nspname = 'tenant_nojomarwa'
AND p.proname IN (
    'transition_ticket_status',
    'get_pending_status_notifications',
    'review_pending_status'
);

-- 3.2 Check transition_ticket_status function signature
SELECT 
    'transition_ticket_status_signature' AS check_type,
    jsonb_build_object(
        'function_exists', EXISTS (
            SELECT 1 FROM pg_proc p
            JOIN pg_namespace n ON p.pronamespace = n.oid
            WHERE n.nspname = 'tenant_nojomarwa'
            AND p.proname = 'transition_ticket_status'
        ),
        'full_definition', (
            SELECT pg_get_functiondef(p.oid) 
            FROM pg_proc p
            JOIN pg_namespace n ON p.pronamespace = n.oid
            WHERE n.nspname = 'tenant_nojomarwa'
            AND p.proname = 'transition_ticket_status'
            LIMIT 1
        )
    ) AS result;

-- ============================================================================
-- SECTION 4: CURRENT DATA STATE - TEAM PERMISSIONS
-- ============================================================================

SELECT '=== SECTION 4: CURRENT TEAM PERMISSIONS DATA ===' AS section;

-- 4.1 List all teams with their status permissions
SELECT 
    'teams_current_permissions' AS check_type,
    jsonb_agg(jsonb_build_object(
        'team_id', id,
        'team_name', name,
        'manager_id', manager_id,
        'status_permissions', status_permissions,
        'allow_agent_pending', COALESCE((status_permissions->>'allow_agent_pending')::boolean, true),
        'allow_agent_close', COALESCE((status_permissions->>'allow_agent_close')::boolean, false)
    )) AS result
FROM tenant_nojomarwa.teams;

-- 4.2 Check for teams with NULL or malformed status_permissions
SELECT 
    'teams_with_null_permissions' AS check_type,
    jsonb_build_object(
        'count_null', (SELECT COUNT(*) FROM tenant_nojomarwa.teams WHERE status_permissions IS NULL),
        'teams_with_null', (
            SELECT jsonb_agg(jsonb_build_object('id', id, 'name', name))
            FROM tenant_nojomarwa.teams WHERE status_permissions IS NULL
        )
    ) AS result;

-- ============================================================================
-- SECTION 5: CURRENT DATA STATE - PENDING NOTIFICATIONS
-- ============================================================================

SELECT '=== SECTION 5: PENDING STATUS NOTIFICATIONS DATA ===' AS section;

-- 5.1 Count pending notifications by action status
SELECT 
    'pending_notifications_summary' AS check_type,
    jsonb_build_object(
        'total_count', (SELECT COUNT(*) FROM tenant_nojomarwa.pending_status_notifications),
        'pending_review', (SELECT COUNT(*) FROM tenant_nojomarwa.pending_status_notifications WHERE action IS NULL),
        'rejected', (SELECT COUNT(*) FROM tenant_nojomarwa.pending_status_notifications WHERE action = 'rejected'),
        'reassigned', (SELECT COUNT(*) FROM tenant_nojomarwa.pending_status_notifications WHERE action = 'reassigned')
    ) AS result;

-- 5.2 List recent pending notifications
SELECT 
    'recent_pending_notifications' AS check_type,
    COALESCE(
        jsonb_agg(jsonb_build_object(
            'id', n.id,
            'ticket_id', n.ticket_id,
            'agent_id', n.agent_id,
            'reason', n.reason,
            'team_id', n.team_id,
            'action', n.action,
            'created_at', n.created_at
        ) ORDER BY n.created_at DESC),
        '[]'::jsonb
    ) AS result
FROM tenant_nojomarwa.pending_status_notifications n
LIMIT 10;

-- ============================================================================
-- SECTION 6: AGENT-TEAM RELATIONSHIPS
-- ============================================================================

SELECT '=== SECTION 6: AGENT-TEAM RELATIONSHIPS ===' AS section;

-- 6.1 List agents with their teams and permissions
SELECT 
    'agents_with_team_permissions' AS check_type,
    jsonb_agg(jsonb_build_object(
        'user_id', u.id,
        'user_name', u.full_name,
        'user_email', u.email,
        'user_role', u.role,
        'team_id', u.team_id,
        'team_name', t.name,
        'team_permissions', t.status_permissions,
        'can_pending', COALESCE((t.status_permissions->>'allow_agent_pending')::boolean, true),
        'can_close', COALESCE((t.status_permissions->>'allow_agent_close')::boolean, false)
    )) AS result
FROM tenant_nojomarwa.users u
LEFT JOIN tenant_nojomarwa.teams t ON u.team_id = t.id
WHERE u.role = 'support_agent';

-- ============================================================================
-- SECTION 7: TICKETS STATUS DISTRIBUTION
-- ============================================================================

SELECT '=== SECTION 7: TICKETS STATUS DISTRIBUTION ===' AS section;

-- 7.1 Ticket count by status
SELECT 
    'ticket_status_distribution' AS check_type,
    jsonb_agg(jsonb_build_object(
        'status', status,
        'count', count
    )) AS result
FROM (
    SELECT status, COUNT(*) as count
    FROM tenant_nojomarwa.tickets
    GROUP BY status
    ORDER BY count DESC
) sub;

-- 7.2 Recent ticket status transitions
SELECT 
    'recent_status_transitions' AS check_type,
    COALESCE(
        jsonb_agg(jsonb_build_object(
            'ticket_id', ticket_id,
            'from_status', from_status,
            'to_status', to_status,
            'changed_by_role', changed_by_role,
            'reason', reason,
            'created_at', created_at
        ) ORDER BY created_at DESC),
        '[]'::jsonb
    ) AS result
FROM tenant_nojomarwa.ticket_status_history
LIMIT 20;

-- ============================================================================
-- SECTION 8: VALIDATION - FUNCTION LOGIC CHECK
-- ============================================================================

SELECT '=== SECTION 8: FUNCTION LOGIC VALIDATION ===' AS section;

-- 8.1 Check if transition_ticket_status contains team permission checks
SELECT 
    'transition_function_has_team_permissions' AS check_type,
    jsonb_build_object(
        'has_allow_agent_pending', (
            SELECT COUNT(*) > 0 FROM pg_proc p
            JOIN pg_namespace n ON p.pronamespace = n.oid
            WHERE n.nspname = 'tenant_nojomarwa'
            AND p.proname = 'transition_ticket_status'
            AND pg_get_functiondef(p.oid) LIKE '%allow_agent_pending%'
        ),
        'has_allow_agent_close', (
            SELECT COUNT(*) > 0 FROM pg_proc p
            JOIN pg_namespace n ON p.pronamespace = n.oid
            WHERE n.nspname = 'tenant_nojomarwa'
            AND p.proname = 'transition_ticket_status'
            AND pg_get_functiondef(p.oid) LIKE '%allow_agent_close%'
        ),
        'has_status_permissions_lookup', (
            SELECT COUNT(*) > 0 FROM pg_proc p
            JOIN pg_namespace n ON p.pronamespace = n.oid
            WHERE n.nspname = 'tenant_nojomarwa'
            AND p.proname = 'transition_ticket_status'
            AND pg_get_functiondef(p.oid) LIKE '%status_permissions%'
        )
    ) AS result;

-- ============================================================================
-- SECTION 9: CROSS-SCHEMA COMPARISON (Optional - if other tenants exist)
-- ============================================================================

SELECT '=== SECTION 9: CROSS-SCHEMA COMPARISON ===' AS section;

-- 9.1 Check which tenant schemas have status_permissions column
SELECT 
    'schemas_with_status_permissions' AS check_type,
    jsonb_agg(jsonb_build_object(
        'schema_name', table_schema,
        'has_column', true
    )) AS result
FROM information_schema.columns
WHERE table_name = 'teams'
AND column_name = 'status_permissions'
AND table_schema LIKE 'tenant_%';

-- 9.2 Check which tenant schemas have pending_status_notifications table
SELECT 
    'schemas_with_pending_notifications' AS check_type,
    jsonb_agg(jsonb_build_object(
        'schema_name', table_schema,
        'has_table', true
    )) AS result
FROM information_schema.tables
WHERE table_name = 'pending_status_notifications'
AND table_schema LIKE 'tenant_%';

-- ============================================================================
-- SECTION 10: FINAL SUMMARY
-- ============================================================================

SELECT '=== SECTION 10: FINAL DIAGNOSTIC SUMMARY ===' AS section;

SELECT 
    'diagnostic_summary' AS check_type,
    jsonb_build_object(
        'timestamp', NOW(),
        'tenant_checked', 'tenant_nojomarwa',
        'checks_performed', jsonb_build_array(
            'public_functions',
            'teams_status_permissions_column',
            'pending_status_notifications_table',
            'tenant_functions',
            'team_permissions_data',
            'agent_team_relationships',
            'ticket_status_distribution',
            'function_logic_validation'
        ),
        'expected_public_functions', jsonb_build_array(
            'get_team_status_permissions',
            'update_team_status_permissions',
            'get_pending_status_notifications',
            'review_pending_status'
        ),
        'expected_tenant_functions', jsonb_build_array(
            'transition_ticket_status',
            'get_pending_status_notifications',
            'review_pending_status'
        ),
        'expected_columns', jsonb_build_object(
            'teams.status_permissions', 'JSONB with allow_agent_pending and allow_agent_close'
        ),
        'expected_tables', jsonb_build_array(
            'pending_status_notifications'
        )
    ) AS result;

-- ============================================================================
-- END OF DIAGNOSTIC SCRIPT
-- ============================================================================
