-- =====================================================
-- WHATSAPP INTEGRATION - FULL VERIFICATION SCRIPT
-- =====================================================
-- Run each query INDIVIDUALLY and send me the results
-- This will help identify exactly what's working and what's not
-- =====================================================

-- =====================================================
-- TEST 1: Check tenant_nojomarwa functions exist
-- =====================================================
-- EXPECTED: 8 rows
SELECT 
  routine_name,
  CASE 
    WHEN routine_name IN (
      'resolve_whatsapp_contact',
      'create_whatsapp_session', 
      'check_message_processed',
      'mark_message_processed',
      'get_whatsapp_config',
      'update_whatsapp_config',
      'get_whatsapp_conversation',
      'cleanup_processed_whatsapp_messages'
    ) THEN '✅ Expected'
    ELSE '⚠️ Extra'
  END as status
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

-- =====================================================
-- TEST 2: Check public wrapper functions exist  
-- =====================================================
-- EXPECTED: 9 rows
SELECT 
  routine_name,
  CASE 
    WHEN routine_name IN (
      'resolve_whatsapp_contact',
      'create_whatsapp_session',
      'check_message_processed',
      'mark_message_processed', 
      'get_whatsapp_config',
      'update_whatsapp_config',
      'get_whatsapp_conversation',
      'initiate_whatsapp_linking',
      'verify_whatsapp_linking'
    ) THEN '✅ Expected'
    ELSE '⚠️ Extra'
  END as status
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

-- =====================================================
-- TEST 3: Test tenant_nojomarwa.resolve_whatsapp_contact
-- =====================================================
-- EXPECTED: 1 row with contact_id, is_new_contact should be true
SELECT * FROM tenant_nojomarwa.resolve_whatsapp_contact('+966500000099', 'Verification Test');

-- =====================================================
-- TEST 4: Verify contact was created
-- =====================================================
-- EXPECTED: 1 row showing the test contact
SELECT id, phone_number, display_name, auth_status 
FROM tenant_nojomarwa.whatsapp_contacts 
WHERE phone_number = '+966500000099';

-- =====================================================
-- TEST 5: Test public.resolve_whatsapp_contact wrapper
-- =====================================================
-- EXPECTED: 1 row (should NOT get ambiguous column error)
SELECT config.* 
FROM public.tenants t
CROSS JOIN LATERAL public.resolve_whatsapp_contact(t.id, '+966500000098', 'Public Wrapper Test') config
WHERE t.schema_name = 'tenant_nojomarwa';

-- =====================================================
-- TEST 6: Test public.get_whatsapp_config wrapper
-- =====================================================
-- EXPECTED: 1 row with WhatsApp config (should NOT get ambiguous column error)
SELECT t.id as tenant_id, config.*
FROM public.tenants t
CROSS JOIN LATERAL public.get_whatsapp_config(t.id) config
WHERE t.schema_name = 'tenant_nojomarwa';

-- =====================================================
-- TEST 7: Test create_whatsapp_session with test contact
-- =====================================================
-- EXPECTED: 1 row with session_id, is_new_session=true
SELECT ws.* 
FROM tenant_nojomarwa.whatsapp_contacts wc
CROSS JOIN LATERAL tenant_nojomarwa.create_whatsapp_session(wc.id, 30) ws
WHERE wc.phone_number = '+966500000099'
LIMIT 1;

-- =====================================================
-- TEST 8: Verify session was created
-- =====================================================
-- EXPECTED: 1 row with channel='whatsapp'
SELECT 
  cs.id,
  cs.channel,
  cs.whatsapp_contact_id,
  cs.started_at
FROM tenant_nojomarwa.chat_sessions cs
JOIN tenant_nojomarwa.whatsapp_contacts wc ON cs.whatsapp_contact_id = wc.id
WHERE wc.phone_number = '+966500000099';

-- =====================================================
-- TEST 9: Test check_message_processed
-- =====================================================
-- EXPECTED: false
SELECT tenant_nojomarwa.check_message_processed('verify_test_msg_001');

-- =====================================================
-- TEST 10: Test mark_message_processed and verify
-- =====================================================
-- EXPECTED: No error, then 1 row
SELECT tenant_nojomarwa.mark_message_processed('verify_test_msg_001', NULL);

SELECT message_id, processed_at 
FROM tenant_nojomarwa.processed_whatsapp_messages
WHERE message_id = 'verify_test_msg_001';

-- =====================================================
-- TEST 11: Test update_whatsapp_config
-- =====================================================
-- EXPECTED: true
SELECT tenant_nojomarwa.update_whatsapp_config(
  NULL,  -- provider_type (keep current)
  NULL,  -- is_enabled (keep current)
  NULL,  -- session_name (keep current)
  '+966501234567',  -- phone_number (update this)
  NULL,  -- auth_settings
  NULL,  -- rate_limits
  NULL   -- config
);

-- =====================================================
-- TEST 12: Verify config was updated
-- =====================================================
-- EXPECTED: phone_number = '+966501234567'
SELECT phone_number FROM tenant_nojomarwa.get_whatsapp_config();

-- =====================================================
-- TEST 13: Test get_whatsapp_conversation
-- =====================================================
-- EXPECTED: 0 rows (no messages yet) - should NOT error
SELECT * FROM tenant_nojomarwa.get_whatsapp_conversation(
  (SELECT id FROM tenant_nojomarwa.whatsapp_contacts WHERE phone_number = '+966500000099'),
  10
);

-- =====================================================
-- TEST 14: Summary of all tables
-- =====================================================
SELECT 
  'whatsapp_contacts' as table_name,
  (SELECT COUNT(*) FROM tenant_nojomarwa.whatsapp_contacts)::text as row_count,
  '✅' as status
UNION ALL
SELECT 
  'processed_whatsapp_messages',
  (SELECT COUNT(*) FROM tenant_nojomarwa.processed_whatsapp_messages)::text,
  '✅'
UNION ALL
SELECT 
  'whatsapp_message_queue',
  (SELECT COUNT(*) FROM tenant_nojomarwa.whatsapp_message_queue)::text,
  '✅'
UNION ALL
SELECT 
  'messaging_channels (whatsapp)',
  (SELECT COUNT(*) FROM tenant_nojomarwa.messaging_channels WHERE channel_type = 'whatsapp')::text,
  CASE 
    WHEN (SELECT COUNT(*) FROM tenant_nojomarwa.messaging_channels WHERE channel_type = 'whatsapp') = 1 
    THEN '✅' 
    ELSE '⚠️ Should be 1' 
  END;

-- =====================================================
-- CLEANUP TEST DATA (Run after verification)
-- =====================================================
-- DELETE FROM tenant_nojomarwa.processed_whatsapp_messages WHERE message_id LIKE 'verify_test_msg_%';
-- DELETE FROM tenant_nojomarwa.chat_sessions WHERE whatsapp_contact_id IN (SELECT id FROM tenant_nojomarwa.whatsapp_contacts WHERE phone_number LIKE '+9665000000%');
-- DELETE FROM tenant_nojomarwa.whatsapp_contacts WHERE phone_number LIKE '+9665000000%';
