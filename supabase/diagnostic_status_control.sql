-- ============================================================
-- DIAGNOSTIC SCRIPT: Verify Database State Before Status Control Changes
-- Run this in Supabase SQL Editor to verify current state
-- ============================================================

-- ============================================================
-- SECTION 1: Check transition_ticket_status Function Structure
-- ============================================================

-- 1.1: Get the function definition
SELECT 
    n.nspname AS schema_name,
    p.proname AS function_name,
    pg_get_functiondef(p.oid) AS function_definition
FROM pg_proc p
JOIN pg_namespace n ON p.pronamespace = n.oid
WHERE p.proname = 'transition_ticket_status'
  AND n.nspname = 'tenant_nojomarwa'
LIMIT 1;

-- 1.2: Get function parameters
SELECT 
    n.nspname AS schema_name,
    p.proname AS function_name,
    pg_get_function_arguments(p.oid) AS arguments,
    pg_get_function_result(p.oid) AS return_type
FROM pg_proc p
JOIN pg_namespace n ON p.pronamespace = n.oid
WHERE p.proname = 'transition_ticket_status'
ORDER BY n.nspname;

-- ============================================================
-- SECTION 2: Check Teams Table Structure (for settings)
-- ============================================================

-- 2.1: Teams table columns
SELECT 
    column_name, 
    data_type, 
    is_nullable,
    column_default
FROM information_schema.columns 
WHERE table_schema = 'tenant_nojomarwa' 
  AND table_name = 'teams'
ORDER BY ordinal_position;

-- 2.2: Check existing team settings structure
SELECT 
    id,
    name,
    settings,
    escalation_settings,
    jsonb_typeof(settings) AS settings_type,
    jsonb_typeof(escalation_settings) AS escalation_type
FROM tenant_nojomarwa.teams
LIMIT 5;

-- ============================================================
-- SECTION 3: Check Tickets Table Status Values
-- ============================================================

-- 3.1: Current status distribution
SELECT 
    status,
    COUNT(*) AS count
FROM tenant_nojomarwa.tickets
GROUP BY status
ORDER BY count DESC;

-- 3.2: Sample tickets with different statuses
SELECT 
    id,
    ticket_number,
    status,
    assignee_id,
    created_at,
    solved_at,
    closed_at
FROM tenant_nojomarwa.tickets
WHERE status IN ('in_progress', 'solved', 'closed', 'pending')
ORDER BY status, created_at DESC
LIMIT 10;

-- ============================================================
-- SECTION 4: Check Users and Roles
-- ============================================================

-- 4.1: User roles distribution
SELECT 
    role,
    COUNT(*) AS count
FROM tenant_nojomarwa.users
WHERE is_active = true
GROUP BY role
ORDER BY count DESC;

-- 4.2: Sample agents with team info
SELECT 
    u.id,
    u.full_name,
    u.role,
    u.team_id,
    t.name AS team_name,
    t.manager_id
FROM tenant_nojomarwa.users u
LEFT JOIN tenant_nojomarwa.teams t ON u.team_id = t.id
WHERE u.role = 'support_agent' AND u.is_active = true
LIMIT 5;

-- ============================================================
-- SECTION 5: Check Existing Notification Functions
-- ============================================================

-- 5.1: List notification-related functions
SELECT 
    n.nspname AS schema_name,
    p.proname AS function_name,
    pg_get_function_arguments(p.oid) AS arguments
FROM pg_proc p
JOIN pg_namespace n ON p.pronamespace = n.oid
WHERE p.proname LIKE '%notification%'
  AND n.nspname IN ('tenant_nojomarwa', 'public')
ORDER BY n.nspname, p.proname;

-- 5.2: Check notifications table structure
SELECT 
    column_name, 
    data_type, 
    is_nullable
FROM information_schema.columns 
WHERE table_schema = 'tenant_nojomarwa' 
  AND table_name = 'notifications'
ORDER BY ordinal_position;

-- ============================================================
-- SECTION 6: Check for Any Existing Status-Related Tables
-- ============================================================

-- 6.1: Look for status request/pending tables
SELECT 
    table_schema,
    table_name
FROM information_schema.tables
WHERE table_schema = 'tenant_nojomarwa'
  AND (table_name LIKE '%status%' OR table_name LIKE '%pending%' OR table_name LIKE '%request%')
ORDER BY table_name;

-- 6.2: Check ticket_status_history table structure
SELECT 
    column_name, 
    data_type, 
    is_nullable
FROM information_schema.columns 
WHERE table_schema = 'tenant_nojomarwa' 
  AND table_name = 'ticket_status_history'
ORDER BY ordinal_position;

-- ============================================================
-- SECTION 7: Verify Current State Machine in RPC
-- This extracts the CASE WHEN logic from transition_ticket_status
-- ============================================================

-- 7.1: Check what transitions are currently allowed
-- Run this to see the actual function code
DO $$ 
DECLARE
    func_body TEXT;
BEGIN
    SELECT pg_get_functiondef(p.oid)
    INTO func_body
    FROM pg_proc p
    JOIN pg_namespace n ON p.pronamespace = n.oid
    WHERE p.proname = 'transition_ticket_status'
      AND n.nspname = 'tenant_nojomarwa';
    
    -- Display summary
    RAISE NOTICE '=== TRANSITION RULES FOUND ===';
    
    IF func_body LIKE '%closed%open%' THEN
        RAISE NOTICE '⚠️  FOUND: closed → open transition (needs blocking for agents)';
    END IF;
    
    IF func_body LIKE '%closed%in_progress%' THEN
        RAISE NOTICE '⚠️  FOUND: closed → in_progress transition (needs blocking for agents)';
    END IF;
    
    IF func_body LIKE '%solved%in_progress%' AND func_body LIKE '%support_agent%' THEN
        RAISE NOTICE '⚠️  FOUND: solved → in_progress allowed for agents (needs review)';
    END IF;
    
    IF func_body LIKE '%pending%' AND func_body LIKE '%reason%' THEN
        RAISE NOTICE '✅ FOUND: pending requires reason';
    END IF;
    
    IF func_body LIKE '%solution_summary%' THEN
        RAISE NOTICE '✅ FOUND: solved requires solution_summary';
    END IF;
    
END $$;

-- ============================================================
-- SECTION 8: Summary Query
-- ============================================================

SELECT 
    'transition_ticket_status' AS component,
    CASE WHEN EXISTS (
        SELECT 1 FROM pg_proc p
        JOIN pg_namespace n ON p.pronamespace = n.oid
        WHERE p.proname = 'transition_ticket_status' AND n.nspname = 'tenant_nojomarwa'
    ) THEN '✅ EXISTS' ELSE '❌ MISSING' END AS status

UNION ALL

SELECT 
    'teams.settings column',
    CASE WHEN EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_schema = 'tenant_nojomarwa' AND table_name = 'teams' AND column_name = 'settings'
    ) THEN '✅ EXISTS' ELSE '❌ MISSING' END

UNION ALL

SELECT 
    'ticket_status_history table',
    CASE WHEN EXISTS (
        SELECT 1 FROM information_schema.tables 
        WHERE table_schema = 'tenant_nojomarwa' AND table_name = 'ticket_status_history'
    ) THEN '✅ EXISTS' ELSE '❌ MISSING' END

UNION ALL

SELECT 
    'notifications table',
    CASE WHEN EXISTS (
        SELECT 1 FROM information_schema.tables 
        WHERE table_schema = 'tenant_nojomarwa' AND table_name = 'notifications'
    ) THEN '✅ EXISTS' ELSE '❌ MISSING' END

UNION ALL

SELECT 
    'pending_status_notifications table',
    CASE WHEN EXISTS (
        SELECT 1 FROM information_schema.tables 
        WHERE table_schema = 'tenant_nojomarwa' AND table_name = 'pending_status_notifications'
    ) THEN '✅ EXISTS' ELSE '❌ TO BE CREATED' END;
