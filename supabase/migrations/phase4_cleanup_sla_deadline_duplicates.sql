-- =====================================================
-- Phase 4: Cleanup Duplicate calculate_sla_deadline Functions
-- =====================================================
-- Generated: 2026-01-26
-- Purpose: Remove old/deprecated versions of calculate_sla_deadline
--          Keep only the Phase 4 version with category SLA support
-- =====================================================

-- =====================================================
-- Analysis of 3 existing functions:
-- =====================================================
-- 1. calculate_sla_deadline(p_schema_name, p_priority_id)
--    - Wrapper function that calls #3 with NULL team_id
--    - DEPRECATED - Drop this
--
-- 2. calculate_sla_deadline(p_start_time, p_hours, p_schema_name, p_category_id, p_priority_id, p_team_id)
--    - KEEP THIS - Most complete version from phase4_update_category_sla_functions.sql
--    - Supports category SLA (NEW Civil Services requirement)
--    - Supports priority SLA (fallback)
--    - Supports explicit hours parameter
--
-- 3. calculate_sla_deadline(p_schema_name, p_priority_id, p_team_id)
--    - Old version, only supports priority SLA
--    - No category support
--    - DEPRECATED - Drop this
-- =====================================================

-- =====================================================
-- DROP old/deprecated versions
-- =====================================================

-- Drop wrapper function (Function 1)
DROP FUNCTION IF EXISTS public.calculate_sla_deadline(TEXT, UUID);

-- Drop old version without category support (Function 3)
DROP FUNCTION IF EXISTS public.calculate_sla_deadline(TEXT, UUID, UUID);

-- =====================================================
-- Verification
-- =====================================================
DO $$
BEGIN
    RAISE NOTICE '✅ Cleaned up duplicate calculate_sla_deadline functions';
    RAISE NOTICE '';
    RAISE NOTICE 'DROPPED (deprecated):';
    RAISE NOTICE '  ❌ calculate_sla_deadline(p_schema_name, p_priority_id)';
    RAISE NOTICE '     - Was just a wrapper, no longer needed';
    RAISE NOTICE '';
    RAISE NOTICE '  ❌ calculate_sla_deadline(p_schema_name, p_priority_id, p_team_id)';
    RAISE NOTICE '     - Old version without category SLA support';
    RAISE NOTICE '';
    RAISE NOTICE 'KEPT (current):';
    RAISE NOTICE '  ✅ calculate_sla_deadline(p_start_time, p_hours, p_schema_name, p_category_id, p_priority_id, p_team_id)';
    RAISE NOTICE '     - Full Phase 4 version with category SLA support';
    RAISE NOTICE '     - Priority order: explicit hours → category SLA → priority SLA → 24h default';
    RAISE NOTICE '';
    RAISE NOTICE '📋 Function signature:';
    RAISE NOTICE '   calculate_sla_deadline(';
    RAISE NOTICE '     p_start_time TIMESTAMPTZ,';
    RAISE NOTICE '     p_hours INTEGER,';
    RAISE NOTICE '     p_schema_name TEXT DEFAULT ''tenant_taiz'',';
    RAISE NOTICE '     p_category_id UUID DEFAULT NULL,';
    RAISE NOTICE '     p_priority_id UUID DEFAULT NULL,';
    RAISE NOTICE '     p_team_id UUID DEFAULT NULL';
    RAISE NOTICE '   ) RETURNS TIMESTAMPTZ';
END $$;

-- =====================================================
-- Verify only one version remains
-- =====================================================
DO $$
DECLARE
    v_count INTEGER;
BEGIN
    SELECT COUNT(*) INTO v_count
    FROM pg_proc p
    JOIN pg_namespace n ON p.pronamespace = n.oid
    WHERE n.nspname = 'public'
      AND p.proname = 'calculate_sla_deadline';
    
    IF v_count = 1 THEN
        RAISE NOTICE '';
        RAISE NOTICE '✅ SUCCESS: Only 1 calculate_sla_deadline function exists';
    ELSE
        RAISE WARNING '⚠️  WARNING: Found % calculate_sla_deadline functions (expected 1)', v_count;
    END IF;
END $$;
