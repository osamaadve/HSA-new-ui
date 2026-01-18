-- Landing Page System - Verification Tests
-- Run this script to verify all database components are created correctly

-- ============================================================================
-- TEST 1: Verify Tables Exist
-- ============================================================================
SELECT 
  table_name,
  CASE 
    WHEN table_name IN ('landing_page_configs', 'landing_page_sections', 'landing_page_assets') 
    THEN '✅' 
    ELSE '❌' 
  END as status
FROM information_schema.tables
WHERE table_schema = 'public'
AND table_name LIKE 'landing_page%'
ORDER BY table_name;

-- Expected: 3 tables (configs, sections, assets)

-- ============================================================================
-- TEST 2: Verify Table Structure
-- ============================================================================
-- Check landing_page_configs columns
SELECT column_name, data_type, is_nullable
FROM information_schema.columns
WHERE table_schema = 'public' 
AND table_name = 'landing_page_configs'
ORDER BY ordinal_position;

-- Expected: 17 columns including id, tenant_id, logo_url, colors, cta settings, status, etc.

-- ============================================================================
-- TEST 3: Verify Foreign Keys
-- ============================================================================
SELECT
  tc.table_name,
  kcu.column_name,
  ccu.table_name AS foreign_table_name,
  ccu.column_name AS foreign_column_name,
  tc.constraint_name
FROM information_schema.table_constraints AS tc
JOIN information_schema.key_column_usage AS kcu
  ON tc.constraint_name = kcu.constraint_name
  AND tc.table_schema = kcu.table_schema
JOIN information_schema.constraint_column_usage AS ccu
  ON ccu.constraint_name = tc.constraint_name
  AND ccu.table_schema = tc.table_schema
WHERE tc.constraint_type = 'FOREIGN KEY'
AND tc.table_schema = 'public'
AND tc.table_name LIKE 'landing_page%'
ORDER BY tc.table_name;

-- Expected: At least 4 FK constraints

-- ============================================================================
-- TEST 4: Verify Indexes
-- ============================================================================
SELECT
  schemaname,
  tablename,
  indexname,
  indexdef
FROM pg_indexes
WHERE schemaname = 'public'
AND tablename LIKE 'landing_page%'
ORDER BY tablename, indexname;

-- Expected: 8+ indexes (primary keys + custom indexes)

-- ============================================================================
-- TEST 5: Verify RLS is Enabled
-- ============================================================================
SELECT 
  tablename,
  rowsecurity AS rls_enabled
FROM pg_tables
WHERE schemaname = 'public'
AND tablename LIKE 'landing_page%'
ORDER BY tablename;

-- Expected: All 3 tables should have rls_enabled = true

-- ============================================================================
-- TEST 6: Verify RLS Policies
-- ============================================================================
SELECT 
  schemaname,
  tablename,
  policyname,
  permissive,
  roles,
  cmd
FROM pg_policies
WHERE schemaname = 'public'
AND tablename LIKE 'landing_page%'
ORDER BY tablename, policyname;

-- Expected: 6 policies (2 per table: system_admins + tenant_users)

-- ============================================================================
-- TEST 7: Verify Triggers
-- ============================================================================
SELECT 
  event_object_table AS table_name,
  trigger_name,
  event_manipulation,
  action_timing
FROM information_schema.triggers
WHERE event_object_schema = 'public'
AND event_object_table LIKE 'landing_page%'
ORDER BY event_object_table, trigger_name;

-- Expected: 2 triggers (updated_at for configs and sections)

-- ============================================================================
-- TEST 8: Verify RPC Functions Exist
-- ============================================================================
SELECT 
  routine_name,
  routine_type,
  data_type AS return_type
FROM information_schema.routines
WHERE routine_schema = 'public'
AND routine_name LIKE '%landing_page%'
ORDER BY routine_name;

-- Expected: 6 functions
-- - get_landing_page_config
-- - get_published_landing_page
-- - publish_landing_page
-- - reset_landing_page_to_default
-- - initialize_tenant_landing_page
-- - reorder_landing_page_sections
-- - update_landing_page_updated_at (trigger function)

-- ============================================================================
-- TEST 9: Test RPC Functions (Functional Test)
-- ============================================================================
-- Note: These will fail if you don't have test data, but verifies syntax is correct

-- Test initialize function (requires valid tenant_id)
-- SELECT public.initialize_tenant_landing_page('YOUR_TEST_TENANT_ID');

-- Test get config (will return null if no config exists)
-- SELECT public.get_landing_page_config('YOUR_TEST_TENANT_ID');

-- ============================================================================
-- TEST 10: Verify Constraints
-- ============================================================================
SELECT
  tc.table_name,
  tc.constraint_name,
  tc.constraint_type,
  cc.check_clause
FROM information_schema.table_constraints tc
LEFT JOIN information_schema.check_constraints cc
  ON tc.constraint_name = cc.constraint_name
WHERE tc.table_schema = 'public'
AND tc.table_name LIKE 'landing_page%'
AND tc.constraint_type IN ('CHECK', 'UNIQUE')
ORDER BY tc.table_name, tc.constraint_type;

-- Expected: Multiple CHECK constraints for enums and hex colors, UNIQUE constraints

-- ============================================================================
-- SUMMARY CHECK
-- ============================================================================
SELECT 
  'Tables' as component,
  COUNT(*) as count,
  CASE WHEN COUNT(*) = 3 THEN '✅' ELSE '❌' END as status
FROM information_schema.tables
WHERE table_schema = 'public' AND table_name LIKE 'landing_page%'

UNION ALL

SELECT 
  'RPC Functions',
  COUNT(*),
  CASE WHEN COUNT(*) >= 6 THEN '✅' ELSE '❌' END
FROM information_schema.routines
WHERE routine_schema = 'public' AND routine_name LIKE '%landing_page%'

UNION ALL

SELECT 
  'RLS Policies',
  COUNT(*),
  CASE WHEN COUNT(*) >= 6 THEN '✅' ELSE '❌' END
FROM pg_policies
WHERE schemaname = 'public' AND tablename LIKE 'landing_page%'

UNION ALL

SELECT 
  'Indexes',
  COUNT(*),
  CASE WHEN COUNT(*) >= 8 THEN '✅' ELSE '❌' END
FROM pg_indexes
WHERE schemaname = 'public' AND tablename LIKE 'landing_page%'

UNION ALL

SELECT 
  'Triggers',
  COUNT(*),
  CASE WHEN COUNT(*) = 2 THEN '✅' ELSE '❌' END
FROM information_schema.triggers
WHERE event_object_schema = 'public' AND event_object_table LIKE 'landing_page%';
