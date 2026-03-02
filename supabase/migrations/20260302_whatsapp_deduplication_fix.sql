-- =====================================================
-- WhatsApp Message Deduplication Race Condition Fix
-- =====================================================
-- Root cause: Separate check_message_processed + mark_message_processed calls
-- create a race condition where parallel requests both pass the check before
-- either marks the message, causing duplicate processing.
--
-- Fix: Add atomic try_claim_message function that checks AND marks in one
-- atomic database operation using INSERT ON CONFLICT + ROW_COUNT.
--
-- Existing functions are NOT modified - this adds a new atomic alternative.
-- =====================================================

-- =====================================================
-- 1. ADD ATOMIC CLAIM FUNCTION TO PUBLIC SCHEMA
-- =====================================================

-- Atomic check-and-mark: Returns TRUE only if THIS call successfully claimed the message
-- Uses INSERT ON CONFLICT + ROW_COUNT to atomically determine if we won the race
CREATE OR REPLACE FUNCTION public.try_claim_message(
    p_tenant_id uuid,
    p_message_id text,
    p_contact_id uuid DEFAULT NULL
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
    v_schema TEXT;
    v_row_count INTEGER;
BEGIN
    -- Get tenant schema
    SELECT t.schema_name INTO v_schema 
    FROM public.tenants t 
    WHERE t.id = p_tenant_id;
    
    IF v_schema IS NULL THEN
        RAISE EXCEPTION 'Tenant not found: %', p_tenant_id;
    END IF;
    
    -- Atomic insert - only succeeds if message_id doesn't exist
    EXECUTE format(
        'INSERT INTO %I.processed_whatsapp_messages (message_id, contact_id)
         VALUES ($1, $2)
         ON CONFLICT (message_id) DO NOTHING',
        v_schema
    ) USING p_message_id, p_contact_id;
    
    -- ROW_COUNT = 1 means we inserted (claimed), 0 means conflict (already claimed)
    GET DIAGNOSTICS v_row_count = ROW_COUNT;
    
    RETURN v_row_count > 0;
END;
$function$;

-- =====================================================
-- 2. GRANT PERMISSIONS
-- =====================================================

GRANT EXECUTE ON FUNCTION public.try_claim_message(uuid, text, uuid) TO service_role;

-- =====================================================
-- 3. COMPLETION NOTICE
-- =====================================================

DO $$
BEGIN
    RAISE NOTICE '╔══════════════════════════════════════════════════════════════╗';
    RAISE NOTICE '║   WhatsApp Deduplication Race Condition Fix Applied          ║';
    RAISE NOTICE '╠══════════════════════════════════════════════════════════════╣';
    RAISE NOTICE '║  Added:                                                      ║';
    RAISE NOTICE '║    - public.try_claim_message(tenant_id, message_id, ...)    ║';
    RAISE NOTICE '║                                                              ║';
    RAISE NOTICE '║  This function atomically checks AND marks a message as      ║';
    RAISE NOTICE '║  processed in a single operation. Returns TRUE only if       ║';
    RAISE NOTICE '║  this specific call claimed the message (won the race).      ║';
    RAISE NOTICE '║                                                              ║';
    RAISE NOTICE '║  The webhook now uses this instead of separate check + mark  ║';
    RAISE NOTICE '║  to prevent duplicate processing from parallel requests.     ║';
    RAISE NOTICE '╚══════════════════════════════════════════════════════════════╝';
END $$;
