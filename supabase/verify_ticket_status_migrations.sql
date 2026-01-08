-- =====================================================
-- VERIFICATION SCRIPT: Ticket Status System Migrations
-- =====================================================
-- Run this AFTER applying the migrations to verify everything worked
-- =====================================================

\echo '=================================================='
\echo 'MIGRATION VERIFICATION REPORT'
\echo 'Ticket Status System Redesign'
\echo '=================================================='
\echo ''

-- =====================================================
-- 1. Check Status Constraint Updated
-- =====================================================
\echo '1. STATUS CONSTRAINT VERIFICATION'
\echo '-----------------------------------'

DO $$
DECLARE
  constraint_def text;
  has_solved boolean := false;
BEGIN
  SELECT pg_get_constraintdef(c.oid) INTO constraint_def
  FROM pg_constraint c
  JOIN pg_class t ON c.conrelid = t.oid
  JOIN pg_namespace n ON t.relnamespace = n.oid
  WHERE t.relname = 'tickets'
    AND c.conname = 'tickets_status_check'
    AND n.nspname = 'tenant_nojomarwa'
  LIMIT 1;
  
  IF constraint_def LIKE '%solved%' THEN
    RAISE NOTICE '✓ SUCCESS: Status constraint includes solved status';
    has_solved := true;
  ELSE
    RAISE WARNING '✗ FAILED: Status constraint does NOT include solved status';
  END IF;
  
  IF constraint_def LIKE '%resolved%' THEN
    RAISE NOTICE '✓ SUCCESS: Status constraint includes resolved status (backward compat)';
  END IF;
END $$;

\echo ''

-- =====================================================
-- 2. Check Evaluation Columns Exist
-- =====================================================
\echo '2. EVALUATION COLUMNS VERIFICATION'
\echo '------------------------------------'

DO $$
DECLARE
  solved_at_exists boolean;
  client_eval_exists boolean;
  client_eval_at_exists boolean;
  client_eval_notes_exists boolean;
  client_eval_rating_exists boolean;
BEGIN  
  SELECT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'tenant_nojomarwa'
      AND table_name = 'tickets'
      AND column_name = 'solved_at'
  ) INTO solved_at_exists;
  
  SELECT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'tenant_nojomarwa'
      AND table_name = 'tickets'
      AND column_name = 'client_evaluation'
  ) INTO client_eval_exists;
  
  SELECT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'tenant_nojomarwa'
      AND table_name = 'tickets'
      AND column_name = 'client_evaluation_at'
  ) INTO client_eval_at_exists;
  
  SELECT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'tenant_nojomarwa'
      AND table_name = 'tickets'
      AND column_name = 'client_evaluation_notes'
  ) INTO client_eval_notes_exists;
  
  SELECT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'tenant_nojomarwa'
      AND table_name = 'tickets'
      AND column_name = 'client_evaluation_rating'
  ) INTO client_eval_rating_exists;
  
  IF solved_at_exists THEN
    RAISE NOTICE '✓ Column: solved_at';
  ELSE
    RAISE WARNING '✗ MISSING: solved_at column';
  END IF;
  
  IF client_eval_exists THEN
    RAISE NOTICE '✓ Column: client_evaluation';
  ELSE
    RAISE WARNING '✗ MISSING: client_evaluation column';
  END IF;
  
  IF client_eval_at_exists THEN
    RAISE NOTICE '✓ Column: client_evaluation_at';
  ELSE
    RAISE WARNING '✗ MISSING: client_evaluation_at column';
  END IF;
  
  IF client_eval_notes_exists THEN
    RAISE NOTICE '✓ Column: client_evaluation_notes';
  ELSE
    RAISE WARNING '✗ MISSING: client_evaluation_notes column';
  END IF;
  
  IF client_eval_rating_exists THEN
    RAISE NOTICE '✓ Column: client_evaluation_rating';
  ELSE
    RAISE WARNING '✗ MISSING: client_evaluation_rating column';
  END IF;
  
  IF solved_at_exists AND client_eval_exists AND client_eval_at_exists 
     AND client_eval_notes_exists AND client_eval_rating_exists THEN
    RAISE NOTICE '';
    RAISE NOTICE '✓ SUCCESS: All 5 evaluation columns exist';
  ELSE
    RAISE WARNING '';
    RAISE WARNING '✗ FAILED: Some evaluation columns are missing';
  END IF;
END $$;

\echo ''

-- =====================================================
-- 3. Check ticket_status_history Table
-- =====================================================
\echo '3. STATUS HISTORY TABLE VERIFICATION'
\echo '--------------------------------------'

DO $$
DECLARE
  table_exists boolean;
  index_count integer;
BEGIN
  SELECT EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'tenant_nojomarwa'
      AND table_name = 'ticket_status_history'
  ) INTO table_exists;
  
  IF table_exists THEN
    RAISE NOTICE '✓ SUCCESS: ticket_status_history table exists';
    
    -- Check indexes
    SELECT COUNT(*) INTO index_count
    FROM pg_indexes
    WHERE schemaname = 'tenant_nojomarwa'
      AND tablename = 'ticket_status_history';
    
    RAISE NOTICE '✓ Found % indexes on ticket_status_history', index_count;
    
    IF index_count >= 3 THEN
      RAISE NOTICE '✓ SUCCESS: All required indexes present';
    ELSE
      RAISE WARNING '⚠ WARNING: Expected 3 indexes, found %', index_count;
    END IF;
  ELSE
    RAISE WARNING '✗ FAILED: ticket_status_history table does NOT exist';
  END IF;
END $$;

\echo ''

-- =====================================================
-- 4. Check RPC Functions
-- =====================================================
\echo '4. RPC FUNCTIONS VERIFICATION'
\echo '-------------------------------'

DO $$
DECLARE
  transition_func_exists boolean;
  history_func_exists boolean;
  public_transition_exists boolean;
  public_history_exists boolean;
BEGIN
  -- Check tenant_nojomarwa.transition_ticket_status
  SELECT EXISTS (
    SELECT 1 FROM pg_proc p
    JOIN pg_namespace n ON p.pronamespace = n.oid
    WHERE n.nspname = 'tenant_nojomarwa'
      AND p.proname = 'transition_ticket_status'
  ) INTO transition_func_exists;
  
  IF transition_func_exists THEN
    RAISE NOTICE '✓ Function: tenant_nojomarwa.transition_ticket_status()';
  ELSE
    RAISE WARNING '✗ MISSING: tenant_nojomarwa.transition_ticket_status()';
  END IF;
  
  -- Check tenant_nojomarwa.get_ticket_status_history
  SELECT EXISTS (
    SELECT 1 FROM pg_proc p
    JOIN pg_namespace n ON p.pronamespace = n.oid
    WHERE n.nspname = 'tenant_nojomarwa'
      AND p.proname = 'get_ticket_status_history'
  ) INTO history_func_exists;
  
  IF history_func_exists THEN
    RAISE NOTICE '✓ Function: tenant_nojomarwa.get_ticket_status_history()';
  ELSE
    RAISE WARNING '✗ MISSING: tenant_nojomarwa.get_ticket_status_history()';
  END IF;
  
  -- Check public wrappers
  SELECT EXISTS (
    SELECT 1 FROM pg_proc p
    JOIN pg_namespace n ON p.pronamespace = n.oid
    WHERE n.nspname = 'public'
      AND p.proname = 'transition_ticket_status'
  ) INTO public_transition_exists;
  
  IF public_transition_exists THEN
    RAISE NOTICE '✓ Function: public.transition_ticket_status()';
  ELSE
    RAISE WARNING '✗ MISSING: public.transition_ticket_status()';
  END IF;
  
  SELECT EXISTS (
    SELECT 1 FROM pg_proc p
    JOIN pg_namespace n ON p.pronamespace = n.oid
    WHERE n.nspname = 'public'
      AND p.proname = 'get_ticket_status_history'
  ) INTO public_history_exists;
  
  IF public_history_exists THEN
    RAISE NOTICE '✓ Function: public.get_ticket_status_history()';
  ELSE
    RAISE WARNING '✗ MISSING: public.get_ticket_status_history()';
  END IF;
  
  IF transition_func_exists AND history_func_exists 
     AND public_transition_exists AND public_history_exists THEN
    RAISE NOTICE '';
    RAISE NOTICE '✓ SUCCESS: All 4 required functions exist';
  ELSE
    RAISE WARNING '';
    RAISE WARNING '✗ FAILED: Some functions are missing';
  END IF;
END $$;

\echo ''

-- =====================================================
-- 5. Test Function Execution (Optional)
-- =====================================================
\echo '5. FUNCTION EXECUTION TEST (Quick Test)'
\echo '-----------------------------------------'

-- Test that transition_ticket_status function signature is correct
-- (This won't actually transition anything, just checks the function exists and is callable)

DO $$
DECLARE
  func_sig text;
BEGIN
  SELECT pg_get_functiondef(p.oid) INTO func_sig
  FROM pg_proc p
  JOIN pg_namespace n ON p.pronamespace = n.oid
  WHERE n.nspname = 'tenant_nojomarwa'
    AND p.proname = 'transition_ticket_status'
  LIMIT 1;
  
  IF func_sig IS NOT NULL THEN
    RAISE NOTICE '✓ Function definition retrieved successfully';
    IF func_sig LIKE '%p_ticket_id%' AND func_sig LIKE '%p_new_status%' THEN
      RAISE NOTICE '✓ Function has correct parameter signature';
    END IF;
  END IF;
END $$;

\echo ''

-- =====================================================
-- 6. Current System Status
-- =====================================================
\echo '6. CURRENT SYSTEM STATUS'
\echo '-------------------------'

-- Show current ticket distribution
SELECT 
  status,
  COUNT(*) as count
FROM tenant_nojomarwa.tickets
GROUP BY status
ORDER BY count DESC;

\echo ''
\echo 'Note: You should now see "solved" as a valid status value'
\echo ''

-- =====================================================
-- 7. FINAL VERDICT
-- =====================================================
\echo '=================================================='
\echo 'FINAL VERDICT'
\echo '=================================================='

DO $$
DECLARE
  all_checks_passed boolean := true;
  status_ok boolean;
  columns_ok boolean;
  table_ok boolean;
  funcs_ok boolean;
BEGIN
  -- Check 1: Status constraint
  SELECT pg_get_constraintdef(c.oid) LIKE '%solved%' INTO status_ok
  FROM pg_constraint c
  JOIN pg_class t ON c.conrelid = t.oid
  JOIN pg_namespace n ON t.relnamespace = n.oid
  WHERE t.relname = 'tickets'
    AND c.conname = 'tickets_status_check'
    AND n.nspname = 'tenant_nojomarwa';
  
  -- Check 2: Columns
  SELECT (
    SELECT COUNT(*) FROM information_schema.columns
    WHERE table_schema = 'tenant_nojomarwa'
      AND table_name = 'tickets'
      AND column_name IN ('solved_at', 'client_evaluation', 'client_evaluation_at', 
                          'client_evaluation_notes', 'client_evaluation_rating')
  ) = 5 INTO columns_ok;
  
  -- Check 3: Table
  SELECT EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'tenant_nojomarwa'
      AND table_name = 'ticket_status_history'
  ) INTO table_ok;
  
  -- Check 4: Functions
  SELECT (
    SELECT COUNT(*) FROM pg_proc p
    JOIN pg_namespace n ON p.pronamespace = n.oid
    WHERE (n.nspname = 'tenant_nojomarwa' AND p.proname IN ('transition_ticket_status', 'get_ticket_status_history'))
       OR (n.nspname = 'public' AND p.proname IN ('transition_ticket_status', 'get_ticket_status_history'))
  ) = 4 INTO funcs_ok;
  
  all_checks_passed := status_ok AND columns_ok AND table_ok AND funcs_ok;
  
  IF all_checks_passed THEN
    RAISE NOTICE '';
    RAISE NOTICE '🎉 ✓✓✓ ALL MIGRATIONS COMPLETED SUCCESSFULLY ✓✓✓';
    RAISE NOTICE '';
    RAISE NOTICE 'You can now:';
    RAISE NOTICE '1. Test status transitions via API';
    RAISE NOTICE '2. Integrate frontend components';
    RAISE NOTICE '3. Test the client evaluation flow';
  ELSE
    RAISE WARNING '';
    RAISE WARNING '⚠⚠⚠ SOME MIGRATIONS FAILED ⚠⚠⚠';
    RAISE WARNING '';
    RAISE WARNING 'Failed checks:';
    IF NOT status_ok THEN
      RAISE WARNING '  - Status constraint missing "solved"';
    END IF;
    IF NOT columns_ok THEN
      RAISE WARNING '  - Missing evaluation columns';
    END IF;
    IF NOT table_ok THEN
      RAISE WARNING '  - ticket_status_history table missing';
    END IF;
    IF NOT funcs_ok THEN
      RAISE WARNING '  - Some RPC functions missing';
    END IF;
    RAISE WARNING '';
    RAISE WARNING 'Please review the errors above and re-run failed migrations.';
  END IF;
END $$;

\echo '=================================================='
