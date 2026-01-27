-- =====================================================
-- Phase 4: Cleanup Duplicate Functions
-- =====================================================
-- Generated: 2026-01-25
-- Purpose: Remove all overloaded versions of update_ticket and update_tenant_user
--          to prevent function signature conflicts
-- =====================================================

-- =====================================================
-- Drop ALL possible overloaded versions
-- =====================================================

-- update_ticket variations
DROP FUNCTION IF EXISTS public.update_ticket(UUID, UUID, UUID, JSONB);
DROP FUNCTION IF EXISTS public.update_ticket(UUID, UUID, JSONB, UUID);
DROP FUNCTION IF EXISTS public.update_ticket(UUID, UUID, JSONB);
DROP FUNCTION IF EXISTS public.update_ticket(UUID, JSONB, UUID);

-- update_tenant_user variations
DROP FUNCTION IF EXISTS public.update_tenant_user(UUID, UUID, UUID, JSONB);
DROP FUNCTION IF EXISTS public.update_tenant_user(UUID, UUID, JSONB, UUID);
DROP FUNCTION IF EXISTS public.update_tenant_user(UUID, UUID, JSONB);

-- =====================================================
-- Verification
-- =====================================================
DO $$
BEGIN
    RAISE NOTICE '✅ Cleaned up duplicate function definitions';
    RAISE NOTICE '';
    RAISE NOTICE 'Dropped all overloaded versions of:';
    RAISE NOTICE '  - update_ticket';
    RAISE NOTICE '  - update_tenant_user';
    RAISE NOTICE '';
    RAISE NOTICE 'Next step: Run phase4_update_ticket_user_mutations.sql';
END $$;
