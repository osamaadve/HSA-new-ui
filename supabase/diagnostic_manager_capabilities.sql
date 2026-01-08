-- ============================================================
-- Diagnostic: Manager Capabilities & Migration Verification
-- ============================================================

-- Reference specific tenant schema (nojomarwa) for checking
-- 1. Check if new functions exist
SELECT 
    n.nspname as schema_name,
    p.proname as function_name,
    pg_get_function_arguments(p.oid) as arguments
FROM pg_proc p
JOIN pg_namespace n ON p.pronamespace = n.oid
WHERE n.nspname = 'tenant_nojomarwa'
AND p.proname IN (
    'get_ticket_escalation_status', 
    'update_team_escalation_settings',
    'escalate_ticket'
);

-- 2. Check escalation settings in teams table to see if 'escalation_cooldown_minutes' or 'hours' is used
SELECT 
    id as team_id,
    name as team_name,
    escalation_settings
FROM tenant_nojomarwa.teams
WHERE escalation_settings IS NOT NULL
LIMIT 5;

-- 3. Check definition of update_team_escalation_settings to see what keys it accepts
SELECT 
    pg_get_functiondef(p.oid) as func_def
FROM pg_proc p
JOIN pg_namespace n ON p.pronamespace = n.oid
WHERE n.nspname = 'tenant_nojomarwa'
AND p.proname = 'update_team_escalation_settings';

-- 4. Check definition of escalate_ticket to see if it uses team limits
SELECT 
    pg_get_functiondef(p.oid) as func_def
FROM pg_proc p
JOIN pg_namespace n ON p.pronamespace = n.oid
WHERE n.nspname = 'tenant_nojomarwa'
AND p.proname = 'escalate_ticket';

-- 5. Check if 'assignee_id' column exists in ticket_escalation_history (from 20260105000004)
SELECT 
    column_name, 
    data_type 
FROM information_schema.columns 
WHERE table_schema = 'tenant_nojomarwa' 
AND table_name = 'ticket_escalation_history';
