-- ============================================================
-- COMPREHENSIVE DIAGNOSTIC FOR ESCALATION SYSTEM
-- Run these to debug why escalation requests are not appearing
-- ============================================================

-- ============================================================
-- STEP 1: Check request_escalation function definition
-- ============================================================

SELECT pg_get_functiondef(oid) as request_escalation_function
FROM pg_proc 
WHERE proname = 'request_escalation' 
  AND pronamespace = (SELECT oid FROM pg_namespace WHERE nspname = 'tenant_nojomarwa');


-- ============================================================
-- STEP 2: Check pending_escalation_requests table exists and schema
-- ============================================================

SELECT column_name, data_type, is_nullable
FROM information_schema.columns 
WHERE table_schema = 'tenant_nojomarwa'
  AND table_name = 'pending_escalation_requests'
ORDER BY ordinal_position;


-- ============================================================
-- STEP 3: Check ALL records in pending_escalation_requests
-- (not just pending status)
-- ============================================================

SELECT * FROM tenant_nojomarwa.pending_escalation_requests
ORDER BY requested_at DESC
LIMIT 20;


-- ============================================================
-- STEP 4: Check if get_pending_escalation_requests function exists
-- ============================================================

SELECT pg_get_functiondef(oid) as get_pending_escalation_requests_function
FROM pg_proc 
WHERE proname = 'get_pending_escalation_requests' 
  AND pronamespace = (SELECT oid FROM pg_namespace WHERE nspname = 'tenant_nojomarwa');


-- ============================================================
-- STEP 5: Test request_escalation directly (need ticket_id and target_team)
-- First, get a test ticket
-- ============================================================

SELECT 
    t.id as ticket_id,
    t.ticket_number,
    t.status,
    t.team_id,
    tm.name as team_name,
    t.assignee_id,
    u.full_name as assignee_name
FROM tenant_nojomarwa.tickets t
LEFT JOIN tenant_nojomarwa.teams tm ON tm.id = t.team_id
LEFT JOIN tenant_nojomarwa.users u ON u.id = t.assignee_id
WHERE t.status NOT IN ('closed', 'resolved')
ORDER BY t.created_at DESC
LIMIT 10;


-- ============================================================
-- STEP 6: Get teams to use as targets
-- ============================================================

SELECT id, name, manager_id
FROM tenant_nojomarwa.teams
WHERE is_active = true
ORDER BY name;


-- ============================================================
-- STEP 7: Check team escalation settings (require_manager_approval)
-- ============================================================

SELECT 
    t.id,
    t.name,
    t.escalation_settings->>'require_manager_approval' as require_approval,
    t.escalation_settings->>'allow_agent_escalation' as allow_agent
FROM tenant_nojomarwa.teams t
WHERE t.escalation_settings IS NOT NULL;


-- ============================================================
-- STEP 8: Check if public.request_escalation wrapper exists
-- ============================================================

SELECT 
    routine_schema,
    routine_name,
    data_type as return_type
FROM information_schema.routines 
WHERE routine_name = 'request_escalation'
ORDER BY routine_schema;


-- ============================================================
-- STEP 9: Test calling get_pending_escalation_requests
-- ============================================================

SELECT tenant_nojomarwa.get_pending_escalation_requests();


-- ============================================================
-- STEP 10: Check recent notifications for escalation-related types
-- ============================================================

SELECT 
    id, 
    user_id,
    type,
    title,
    content,
    priority,
    data,
    is_read,
    created_at
FROM tenant_nojomarwa.notifications
WHERE type LIKE '%escalation%'
ORDER BY created_at DESC
LIMIT 10;
