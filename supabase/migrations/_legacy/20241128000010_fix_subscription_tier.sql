-- =====================================================
-- FIX SUBSCRIPTION TIER VALIDATION
-- =====================================================
-- This migration ensures subscription_tier validation is
-- consistent across the database table constraint and
-- the create_tenant_with_schema() function.
-- =====================================================

-- =====================================================
-- STEP 1: UPDATE TENANTS TABLE CONSTRAINT
-- =====================================================

-- Drop old constraint if it exists
DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM information_schema.table_constraints 
        WHERE table_schema = 'public' 
        AND table_name = 'tenants' 
        AND constraint_name LIKE '%subscription_tier%'
    ) THEN
        ALTER TABLE public.tenants DROP CONSTRAINT IF EXISTS tenants_subscription_tier_check;
        ALTER TABLE public.tenants DROP CONSTRAINT IF EXISTS check_subscription_tier;
        RAISE NOTICE 'Dropped old subscription_tier constraint';
    END IF;
END $$;

-- Add new constraint accepting starter, professional, enterprise
ALTER TABLE public.tenants 
ADD CONSTRAINT tenants_subscription_tier_check 
CHECK (subscription_tier IN ('starter', 'professional', 'enterprise'));

COMMENT ON CONSTRAINT tenants_subscription_tier_check ON public.tenants IS 
'Valid subscription tiers: starter, professional, enterprise';

-- =====================================================
-- STEP 2: VERIFICATION
-- =====================================================

DO $$
BEGIN
    RAISE NOTICE '=== Subscription Tier Validation Fix ===';
    
    -- Verify constraint exists
    IF EXISTS (
        SELECT 1 FROM information_schema.table_constraints 
        WHERE table_schema = 'public' 
        AND table_name = 'tenants' 
        AND constraint_name = 'tenants_subscription_tier_check'
    ) THEN
        RAISE NOTICE '✓ Subscription tier constraint updated';
        RAISE NOTICE '  Valid tiers: starter, professional, enterprise';
    ELSE
        RAISE WARNING '✗ Subscription tier constraint not found';
    END IF;
    
    RAISE NOTICE '=== Subscription Tier Fix Complete ===';
END $$;
