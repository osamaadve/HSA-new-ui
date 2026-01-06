-- ============================================================
-- VERIFICATION SCRIPT FOR ESCALATION SYSTEM
-- Run each query separately in Supabase SQL Editor
-- Document the results to verify before applying migration
-- ============================================================

-- ============================================================
-- QUERY 1: Check notifications table schema
-- Purpose: Verify which columns exist (content vs message, data vs metadata)
-- ============================================================

SELECT column_name, data_type, is_nullable
FROM information_schema.columns 
WHERE table_schema = 'tenant_nojomarwa'  -- Replace with your active tenant schema
  AND table_name = 'notifications'
ORDER BY ordinal_position;


-- ============================================================
-- QUERY 2: Check a sample notification INSERT to see what works
-- Purpose: Verify which column names the table accepts
-- ============================================================

-- Try with 'content' column (expected to work)
SELECT 'content column check' as test,
       EXISTS (
         SELECT 1 FROM information_schema.columns 
         WHERE table_schema = 'tenant_nojomarwa'
           AND table_name = 'notifications' 
           AND column_name = 'content'
       ) as exists;

-- Try with 'message' column (expected to NOT exist)
SELECT 'message column check' as test,
       EXISTS (
         SELECT 1 FROM information_schema.columns 
         WHERE table_schema = 'tenant_nojomarwa'
           AND table_name = 'notifications' 
           AND column_name = 'message'
       ) as exists;

-- Try with 'data' column (expected to work)
SELECT 'data column check' as test,
       EXISTS (
         SELECT 1 FROM information_schema.columns 
         WHERE table_schema = 'tenant_nojomarwa'
           AND table_name = 'notifications' 
           AND column_name = 'data'
       ) as exists;

-- Try with 'metadata' column (expected to NOT exist)
SELECT 'metadata column check' as test,
       EXISTS (
         SELECT 1 FROM information_schema.columns 
         WHERE table_schema = 'tenant_nojomarwa'
           AND table_name = 'notifications' 
           AND column_name = 'metadata'
       ) as exists;


-- ============================================================
-- QUERY 3: Check tickets table for escalation columns
-- Purpose: Verify escalation-related columns exist
-- ============================================================

SELECT column_name, data_type
FROM information_schema.columns 
WHERE table_schema = 'tenant_nojomarwa'
  AND table_name = 'tickets'
  AND column_name IN (
    'assignee_id', 'assigned_to',  -- Check which one exists
    'escalation_count', 'escalated_at', 'escalated_by_user_id',
    'escalated_from_team_id', 'is_escalated'
  )
ORDER BY column_name;


-- ============================================================
-- QUERY 4: Check teams table for escalation_settings structure
-- Purpose: See actual JSONB keys stored in team settings
-- ============================================================

SELECT 
    id,
    name,
    escalation_settings,
    jsonb_object_keys(COALESCE(escalation_settings, '{}'::jsonb)) as setting_keys
FROM tenant_nojomarwa.teams
WHERE escalation_settings IS NOT NULL
  AND escalation_settings != '{}'::jsonb
LIMIT 5;


-- ============================================================
-- QUERY 5: Check global_escalation_settings structure
-- Purpose: Verify allowed_escalation_matrix format
-- ============================================================

SELECT 
    escalation_enabled,
    max_escalations_per_ticket,
    escalation_cooldown_hours,
    jsonb_typeof(allowed_escalation_matrix) as matrix_type,
    allowed_escalation_matrix
FROM tenant_nojomarwa.global_escalation_settings
LIMIT 1;


-- ============================================================
-- QUERY 6: Check current escalate_ticket function definition
-- Purpose: See which column names the current function uses
-- ============================================================

SELECT 
    routine_schema,
    routine_name,
    data_type as return_type
FROM information_schema.routines 
WHERE routine_name = 'escalate_ticket'
  AND routine_schema IN ('tenant_nojomarwa', 'public')
ORDER BY routine_schema;


-- ============================================================
-- QUERY 7: Check if assignee_id or assigned_to is used in tickets
-- Purpose: Verify which column name is correct
-- ============================================================

SELECT 
    'assignee_id exists' as test,
    EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_schema = 'tenant_nojomarwa'
          AND table_name = 'tickets' 
          AND column_name = 'assignee_id'
    ) as result
UNION ALL
SELECT 
    'assigned_to exists' as test,
    EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_schema = 'tenant_nojomarwa'
          AND table_name = 'tickets' 
          AND column_name = 'assigned_to'
    ) as result;


-- ============================================================
-- QUERY 8: Check ticket_escalation_history table columns
-- Purpose: Verify all required columns exist
-- ============================================================

SELECT column_name, data_type
FROM information_schema.columns 
WHERE table_schema = 'tenant_nojomarwa'
  AND table_name = 'ticket_escalation_history'
ORDER BY ordinal_position;


-- ============================================================
-- QUERY 9: Check active tenant schemas
-- Purpose: See which schemas will be affected by migration
-- ============================================================

SELECT id, name, schema_name, status
FROM public.tenants
WHERE status = 'active';


-- ============================================================
-- QUERY 10: Test the escalation matrix parsing (both formats)
-- Purpose: Verify which matrix format exists
-- ============================================================

SELECT 
    CASE 
        WHEN allowed_escalation_matrix ? 'allowed_paths' THEN 'OLD FORMAT (allowed_paths array)'
        ELSE 'NEW FORMAT (team_id keys)'
    END as matrix_format,
    jsonb_object_keys(allowed_escalation_matrix) as top_level_keys
FROM tenant_nojomarwa.global_escalation_settings
LIMIT 10;


-- ============================================================
-- QUERY 11: Check notification type constraint/enum
-- Purpose: See valid notification types
-- ============================================================

SELECT 
    constraint_name,
    check_clause
FROM information_schema.check_constraints
WHERE constraint_schema = 'tenant_nojomarwa'
  AND constraint_name LIKE '%notification%type%';

-- Alternative: Check if there's a type column with specific values
SELECT DISTINCT type 
FROM tenant_nojomarwa.notifications
ORDER BY type
LIMIT 20;
