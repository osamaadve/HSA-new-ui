-- =====================================================
-- DIAGNOSTIC: Ticket Transfer Feature Verification
-- Run these queries in Supabase SQL Editor
-- =====================================================

-- =====================================================
-- QUERY 1: Check if pending_transfer_requests table exists
-- =====================================================
SELECT 
    table_schema,
    table_name,
    (SELECT COUNT(*) FROM tenant_nojomarwa.pending_transfer_requests) as row_count
FROM information_schema.tables 
WHERE table_name = 'pending_transfer_requests'
  AND table_schema = 'tenant_nojomarwa';

-- =====================================================
-- QUERY 2: Check table columns structure
-- =====================================================
SELECT 
    column_name,
    data_type,
    column_default,
    is_nullable
FROM information_schema.columns 
WHERE table_schema = 'tenant_nojomarwa' 
  AND table_name = 'pending_transfer_requests'
ORDER BY ordinal_position;

-- =====================================================
-- QUERY 3: Check existing transfer-related functions
-- =====================================================
SELECT 
    p.proname as function_name,
    pg_get_function_arguments(p.oid) as arguments,
    pg_get_function_result(p.oid) as return_type
FROM pg_proc p
JOIN pg_namespace n ON p.pronamespace = n.oid
WHERE n.nspname = 'tenant_nojomarwa'
  AND p.proname LIKE '%transfer%'
ORDER BY p.proname;

-- =====================================================
-- QUERY 4: Check PUBLIC wrappers for transfer
-- =====================================================
SELECT 
    p.proname as function_name,
    pg_get_function_arguments(p.oid) as arguments
FROM pg_proc p
JOIN pg_namespace n ON p.pronamespace = n.oid
WHERE n.nspname = 'public'
  AND p.proname LIKE '%transfer%'
ORDER BY p.proname;

-- =====================================================
-- QUERY 5: Check teams table structure for transfer settings
-- =====================================================
SELECT 
    column_name,
    data_type,
    column_default
FROM information_schema.columns 
WHERE table_schema = 'tenant_nojomarwa' 
  AND table_name = 'teams'
ORDER BY ordinal_position;

-- =====================================================
-- QUERY 6: Check if teams have any transfer-related settings
-- =====================================================
SELECT 
    id,
    name,
    settings,
    escalation_settings,
    -- Check if settings contain any transfer-related keys
    settings ? 'allow_transfers' as has_allow_transfers_in_settings,
    escalation_settings ? 'allow_transfers' as has_allow_transfers_in_escalation
FROM tenant_nojomarwa.teams
LIMIT 5;

-- =====================================================
-- QUERY 7: Check existing transfer requests (if any)
-- =====================================================
SELECT 
    ptr.id,
    ptr.status,
    ptr.reason,
    ptr.requested_at,
    ptr.reviewed_at,
    fa.full_name as from_agent,
    ta.full_name as to_agent,
    t.ticket_number
FROM tenant_nojomarwa.pending_transfer_requests ptr
JOIN tenant_nojomarwa.users fa ON fa.id = ptr.from_agent_id
JOIN tenant_nojomarwa.users ta ON ta.id = ptr.to_agent_id
JOIN tenant_nojomarwa.tickets t ON t.id = ptr.ticket_id
ORDER BY ptr.requested_at DESC
LIMIT 10;

-- =====================================================
-- QUERY 8: Verify list_eligible_agents function source
-- =====================================================
SELECT 
    p.proname,
    pg_get_functiondef(p.oid) as function_definition
FROM pg_proc p
JOIN pg_namespace n ON p.pronamespace = n.oid
WHERE n.nspname = 'tenant_nojomarwa'
  AND p.proname = 'list_eligible_agents';
