-- =====================================================
-- WHATSAPP INTEGRATION VERIFICATION SCRIPT
-- =====================================================
-- Run these SELECT queries individually to verify installation
-- Schema: tenant_nojomarwa
-- =====================================================

-- =====================================================
-- SECTION 1: TABLE STRUCTURE VERIFICATION
-- =====================================================

-- 1.1 Check whatsapp_contacts table exists and structure
SELECT 
  column_name,
  data_type,
  is_nullable,
  column_default
FROM information_schema.columns
WHERE table_schema = 'tenant_nojomarwa'
  AND table_name = 'whatsapp_contacts'
ORDER BY ordinal_position;

-- Expected: ~20 columns including id, phone_number, user_id, auth_status, verification_code, etc.

-- =====================================================

-- 1.2 Check processed_whatsapp_messages table
SELECT 
  column_name,
  data_type,
  is_nullable
FROM information_schema.columns
WHERE table_schema = 'tenant_nojomarwa'
  AND table_name = 'processed_whatsapp_messages'
ORDER BY ordinal_position;

-- Expected: message_id, contact_id, processed_at

-- =====================================================

-- 1.3 Check whatsapp_message_queue table
SELECT 
  column_name,
  data_type,
  is_nullable
FROM information_schema.columns
WHERE table_schema = 'tenant_nojomarwa'
  AND table_name = 'whatsapp_message_queue'
ORDER BY ordinal_position;

-- Expected: ~15 columns including id, contact_id, phone_number, message_text, status, etc.

-- =====================================================

-- 1.4 Check messaging_channels has WhatsApp columns
SELECT 
  column_name,
  data_type
FROM information_schema.columns
WHERE table_schema = 'tenant_nojomarwa'
  AND table_name = 'messaging_channels'
  AND column_name IN ('provider_type', 'session_name', 'phone_number', 
                       'session_status', 'auth_settings', 'rate_limits')
ORDER BY column_name;

-- Expected: 6 WhatsApp-specific columns

-- =====================================================

-- 1.5 Check tickets has whatsapp_contact_id column
SELECT 
  column_name,
  data_type
FROM information_schema.columns
WHERE table_schema = 'tenant_nojomarwa'
  AND table_name = 'tickets'
  AND column_name IN ('whatsapp_contact_id', 'source');

-- Expected: 2 columns

-- =====================================================

-- 1.6 Check chat_sessions has WhatsApp columns
SELECT 
  column_name,
  data_type
FROM information_schema.columns
WHERE table_schema = 'tenant_nojomarwa'
  AND table_name = 'chat_sessions'
  AND column_name IN ('whatsapp_contact_id', 'external_id', 'channel');

-- Expected: 3 columns

-- =====================================================

-- 1.7 Check chat_messages has agent columns
SELECT 
  column_name,
  data_type
FROM information_schema.columns
WHERE table_schema = 'tenant_nojomarwa'
  AND table_name = 'chat_messages'
  AND column_name IN ('agent_id', 'delivery_status', 'external_message_id');

-- Expected: 3 columns

-- =====================================================
-- SECTION 2: CONSTRAINTS VERIFICATION
-- =====================================================

-- 2.1 Check whatsapp_contacts constraints
SELECT 
  constraint_name,
  constraint_type
FROM information_schema.table_constraints
WHERE table_schema = 'tenant_nojomarwa'
  AND table_name = 'whatsapp_contacts';

-- Expected: PRIMARY KEY, UNIQUE (phone), FOREIGN KEY (user_id), CHECK (auth_status)

-- =====================================================

-- 2.2 Check tickets source constraint includes 'whatsapp'
SELECT 
  pg_get_constraintdef(c.oid) as constraint_definition
FROM pg_constraint c
JOIN pg_namespace n ON c.connamespace = n.oid
JOIN pg_class t ON c.conrelid = t.oid
WHERE n.nspname = 'tenant_nojomarwa'
  AND t.relname = 'tickets'
  AND c.conname LIKE '%source%';

-- Expected: CHECK constraint including 'whatsapp'

-- =====================================================

-- 2.3 Check chat_sessions channel constraint includes 'whatsapp'
SELECT 
  pg_get_constraintdef(c.oid) as constraint_definition
FROM pg_constraint c
JOIN pg_namespace n ON c.connamespace = n.oid
JOIN pg_class t ON c.conrelid = t.oid
WHERE n.nspname = 'tenant_nojomarwa'
  AND t.relname = 'chat_sessions'
  AND c.conname LIKE '%channel%';

-- Expected: CHECK constraint including 'whatsapp'

-- =====================================================

-- 2.4 Check chat_messages role constraint includes 'agent'
SELECT 
  pg_get_constraintdef(c.oid) as constraint_definition
FROM pg_constraint c
JOIN pg_namespace n ON c.connamespace = n.oid
JOIN pg_class t ON c.conrelid = t.oid
WHERE n.nspname = 'tenant_nojomarwa'
  AND t.relname = 'chat_messages'
  AND c.conname LIKE '%role%';

-- Expected: CHECK constraint including 'agent'

-- =====================================================
-- SECTION 3: INDEXES VERIFICATION
-- =====================================================

-- 3.1 Check all WhatsApp-related indexes
SELECT 
  indexname,
  indexdef
FROM pg_indexes
WHERE schemaname = 'tenant_nojomarwa'
  AND (
    tablename IN ('whatsapp_contacts', 'processed_whatsapp_messages', 'whatsapp_message_queue')
    OR indexname LIKE '%whatsapp%'
    OR indexname LIKE '%tickets_source%'
  )
ORDER BY tablename, indexname;

-- Expected: Multiple indexes on whatsapp tables

-- =====================================================
-- SECTION 4: TENANT SCHEMA FUNCTIONS VERIFICATION
-- =====================================================

-- 4.1 Check all WhatsApp RPC functions in tenant schema
SELECT 
  routine_name,
  routine_type,
  security_type
FROM information_schema.routines
WHERE routine_schema = 'tenant_nojomarwa'
  AND routine_name IN (
    'resolve_whatsapp_contact',
    'create_whatsapp_session',
    'check_message_processed',
    'mark_message_processed',
    'get_whatsapp_config',
    'update_whatsapp_config',
    'get_whatsapp_conversation',
    'cleanup_processed_whatsapp_messages'
  )
ORDER BY routine_name;

-- Expected: 8 functions

-- =====================================================
-- SECTION 5: PUBLIC WRAPPER FUNCTIONS VERIFICATION
-- =====================================================

-- 5.1 Check all WhatsApp RPC functions in public schema
SELECT 
  routine_name,
  routine_type,
  security_type
FROM information_schema.routines
WHERE routine_schema = 'public'
  AND routine_name IN (
    'resolve_whatsapp_contact',
    'create_whatsapp_session',
    'check_message_processed',
    'mark_message_processed',
    'get_whatsapp_config',
    'update_whatsapp_config',
    'get_whatsapp_conversation',
    'initiate_whatsapp_linking',
    'verify_whatsapp_linking'
  )
ORDER BY routine_name;

-- Expected: 9 public wrapper functions

-- =====================================================

-- 5.2 Verify public function signatures (first parameter should be tenant_id)
SELECT 
  p.proname as function_name,
  pg_get_function_arguments(p.oid) as arguments
FROM pg_proc p
JOIN pg_namespace n ON p.pronamespace = n.oid
WHERE n.nspname = 'public'
  AND p.proname LIKE '%whatsapp%'
ORDER BY p.proname;

-- Expected: All should have p_tenant_id as first parameter

-- =====================================================
-- SECTION 6: MESSAGING CHANNEL CONFIG VERIFICATION
-- =====================================================

-- 6.1 Check if WhatsApp channel exists
SELECT 
  id,
  channel_type,
  provider,
  provider_type,
  is_enabled,
  session_name,
  session_status,
  auth_settings,
  rate_limits
FROM tenant_nojomarwa.messaging_channels
WHERE channel_type = 'whatsapp';

-- Expected: 1 row with WhatsApp configuration

-- =====================================================

-- 6.2 Test get_whatsapp_config function
SELECT * FROM tenant_nojomarwa.get_whatsapp_config();

-- Expected: Returns WhatsApp configuration row

-- =====================================================
-- SECTION 7: FUNCTION EXECUTION TESTS (Safe SELECT-based)
-- =====================================================

-- 7.1 Test resolve_whatsapp_contact (dry run with test number)
-- This creates a test contact - you can delete it after
SELECT * FROM tenant_nojomarwa.resolve_whatsapp_contact(
  '+966500000001',  -- Test phone number
  'Test Contact'    -- Test name
);

-- Expected: Returns contact_id, is_new_contact=true

-- =====================================================

-- 7.2 Verify the test contact was created
SELECT 
  id,
  phone_number,
  display_name,
  auth_status,
  created_at
FROM tenant_nojomarwa.whatsapp_contacts
WHERE phone_number = '+966500000001';

-- Expected: 1 row with the test contact

-- =====================================================

-- 7.3 Test create_whatsapp_session with test contact
SELECT ws.* 
FROM tenant_nojomarwa.whatsapp_contacts wc
CROSS JOIN LATERAL tenant_nojomarwa.create_whatsapp_session(wc.id, 30) ws
WHERE wc.phone_number = '+966500000001';

-- Expected: Returns session_id, is_new_session=true

-- =====================================================

-- 7.4 Verify session was created
SELECT 
  cs.id,
  cs.channel,
  cs.status,
  cs.whatsapp_contact_id,
  cs.started_at
FROM tenant_nojomarwa.chat_sessions cs
JOIN tenant_nojomarwa.whatsapp_contacts wc ON cs.whatsapp_contact_id = wc.id
WHERE wc.phone_number = '+966500000001';

-- Expected: 1 row with channel='whatsapp'

-- =====================================================

-- 7.5 Test check_message_processed
SELECT tenant_nojomarwa.check_message_processed('test_msg_12345');

-- Expected: false (message not processed yet)

-- =====================================================

-- 7.6 Test mark_message_processed and verify
SELECT tenant_nojomarwa.mark_message_processed('test_msg_12345', NULL);

SELECT message_id, processed_at 
FROM tenant_nojomarwa.processed_whatsapp_messages
WHERE message_id = 'test_msg_12345';

-- Expected: 1 row with the test message

-- =====================================================

-- 7.7 Test public wrapper function (with actual tenant_id)
SELECT t.id as tenant_id, config.*
FROM public.tenants t
CROSS JOIN LATERAL public.get_whatsapp_config(t.id) config
WHERE t.schema_name = 'tenant_nojomarwa';

-- Expected: Returns config for tenant_nojomarwa

-- =====================================================
-- SECTION 8: CLEANUP TEST DATA (Optional)
-- =====================================================

-- Uncomment these DELETE statements to clean up test data:

-- DELETE FROM tenant_nojomarwa.processed_whatsapp_messages WHERE message_id = 'test_msg_12345';
-- DELETE FROM tenant_nojomarwa.chat_sessions WHERE whatsapp_contact_id IN (SELECT id FROM tenant_nojomarwa.whatsapp_contacts WHERE phone_number = '+966500000001');
-- DELETE FROM tenant_nojomarwa.whatsapp_contacts WHERE phone_number = '+966500000001';

-- =====================================================
-- SECTION 9: SUMMARY REPORT
-- =====================================================

-- 9.1 Full installation summary
SELECT 
  'Tables' as component,
  (SELECT COUNT(*) FROM information_schema.tables 
   WHERE table_schema = 'tenant_nojomarwa' 
   AND table_name IN ('whatsapp_contacts', 'processed_whatsapp_messages', 'whatsapp_message_queue'))::text 
   || ' of 3' as status
UNION ALL
SELECT 
  'Tenant Functions',
  (SELECT COUNT(*) FROM information_schema.routines 
   WHERE routine_schema = 'tenant_nojomarwa' 
   AND routine_name LIKE '%whatsapp%')::text 
   || ' functions'
UNION ALL
SELECT 
  'Public Wrappers',
  (SELECT COUNT(*) FROM information_schema.routines 
   WHERE routine_schema = 'public' 
   AND routine_name LIKE '%whatsapp%')::text 
   || ' functions'
UNION ALL
SELECT 
  'Indexes',
  (SELECT COUNT(*) FROM pg_indexes 
   WHERE schemaname = 'tenant_nojomarwa' 
   AND (indexname LIKE '%whatsapp%' OR tablename LIKE '%whatsapp%'))::text 
   || ' indexes'
UNION ALL
SELECT 
  'WhatsApp Channel',
  CASE WHEN EXISTS (
    SELECT 1 FROM tenant_nojomarwa.messaging_channels WHERE channel_type = 'whatsapp'
  ) THEN '✅ Configured' ELSE '❌ Missing' END;

-- Expected:
-- Tables: 3 of 3
-- Tenant Functions: 8 functions
-- Public Wrappers: 9 functions  
-- Indexes: ~6 indexes
-- WhatsApp Channel: ✅ Configured
