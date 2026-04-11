-- =====================================================
-- Debug Script: Extract ALL data for a WhatsApp contact
-- =====================================================
-- Run this in the Supabase SQL Editor against your production DB.
-- Replace the contact phone number or contact_id below.
-- =====================================================

-- ⚙️ CONFIGURATION: Set the tenant schema and contact identifier
-- Option A: Find by phone number
WITH contact AS (
    SELECT 
        wc.id AS contact_id,
        wc.phone_number,
        wc.display_name,
        wc.current_session_id,
        wc.user_id,
        wc.last_user_message_at,
        wc.total_sessions,
        wc.updated_at AS contact_updated_at
    FROM tenant_taiz.whatsapp_contacts wc
    WHERE wc.phone_number LIKE '%779370487%'  -- ← CHANGE THIS to the customer's phone
    LIMIT 1
)

-- =====================================================
-- 1. CONTACT INFO
-- =====================================================
SELECT '== 1. CONTACT INFO ==' AS section, to_jsonb(contact.*) AS data FROM contact

UNION ALL

-- =====================================================
-- 2. ALL SESSIONS for this contact (ordered by created date)
-- =====================================================
SELECT 
    '== 2. SESSIONS ==' AS section,
    jsonb_agg(
        jsonb_build_object(
            'session_id', cs.id,
            'started_at', cs.started_at,
            'ended_at', cs.ended_at,
            'last_message_at', cs.last_message_at,
            'last_template_sent_at', cs.last_template_sent_at,
            'mode', cs.mode,
            'mode_changed_at', cs.mode_changed_at,
            'channel', cs.channel,
            'is_current', (cs.id = contact.current_session_id),
            'metadata', cs.metadata
        ) ORDER BY cs.started_at DESC
    ) AS data
FROM tenant_taiz.chat_sessions cs, contact
WHERE cs.whatsapp_contact_id = contact.contact_id

UNION ALL

-- =====================================================
-- 3. ALL MESSAGES across all sessions (last 50)
-- =====================================================
SELECT section, data FROM (
    SELECT 
        '== 3. MESSAGES (last 50) ==' AS section,
        jsonb_agg(
            jsonb_build_object(
                'msg_id', cm.id,
                'session_id', cm.session_id,
                'role', cm.role,
                'content_preview', LEFT(cm.content, 120),
                'channel', cm.channel,
                'delivery_status', cm.delivery_status,
                'external_message_id', cm.external_message_id,
                'agent_id', cm.agent_id,
                'metadata_type', cm.metadata->>'type',
                'is_template', cm.metadata->>'is_template',
                'template_name', cm.metadata->>'template_name',
                'is_broadcast', cm.metadata->>'is_broadcast',
                'is_internal', cm.metadata->>'is_internal',
                'created_at', cm.created_at
            ) ORDER BY cm.created_at DESC
        ) AS data
    FROM (
        SELECT cm2.*
        FROM tenant_taiz.chat_messages cm2, contact
        WHERE cm2.session_id IN (
            SELECT cs2.id FROM tenant_taiz.chat_sessions cs2 
            WHERE cs2.whatsapp_contact_id = contact.contact_id
        )
        ORDER BY cm2.created_at DESC
        LIMIT 50
    ) cm, contact
) _msgs

UNION ALL

-- =====================================================
-- 4. CURRENT SESSION FUNCTION TEST
-- What would create_whatsapp_session return RIGHT NOW?
-- =====================================================
SELECT 
    '== 4. RPC FUNCTION SOURCE CHECK ==' AS section,
    jsonb_build_object(
        'has_v_template_session', 
        (SELECT prosrc LIKE '%v_template_session%' 
         FROM pg_proc 
         WHERE proname = 'create_whatsapp_session' 
         AND pronamespace = (SELECT oid FROM pg_namespace WHERE nspname = 'tenant_taiz')),
        'has_case3_fallback',
        (SELECT prosrc LIKE '%Case 3 FALLBACK%' OR prosrc LIKE '%fallback%' OR prosrc LIKE '%template_session%'
         FROM pg_proc 
         WHERE proname = 'create_whatsapp_session' 
         AND pronamespace = (SELECT oid FROM pg_namespace WHERE nspname = 'tenant_taiz')),
        'function_length',
        (SELECT LENGTH(prosrc)
         FROM pg_proc 
         WHERE proname = 'create_whatsapp_session' 
         AND pronamespace = (SELECT oid FROM pg_namespace WHERE nspname = 'tenant_taiz'))
    ) AS data;

-- =====================================================
-- 5. SEPARATE QUERY: Full function source (run separately)
-- =====================================================
-- Uncomment and run this separately to see the full function:
/*
SELECT prosrc 
FROM pg_proc 
WHERE proname = 'create_whatsapp_session' 
AND pronamespace = (SELECT oid FROM pg_namespace WHERE nspname = 'tenant_taiz');
*/

-- =====================================================
-- 6. SEPARATE QUERY: Specific sessions comparison
-- =====================================================
-- Replace with the actual session IDs from your test:
SELECT 
    cs.id AS session_id,
    cs.started_at,
    cs.ended_at,
    cs.last_message_at,
    cs.last_template_sent_at,
    cs.mode,
    cs.mode_changed_at,
    cs.mode_changed_by,
    cs.channel,
    cs.whatsapp_contact_id,
    cs.metadata,
    (SELECT wc.current_session_id FROM tenant_taiz.whatsapp_contacts wc WHERE wc.id = cs.whatsapp_contact_id) AS contact_current_session_id,
    (cs.id = (SELECT wc.current_session_id FROM tenant_taiz.whatsapp_contacts wc WHERE wc.id = cs.whatsapp_contact_id)) AS is_contacts_current_session
FROM tenant_taiz.chat_sessions cs
WHERE cs.id IN (
    '94bf2494-f67f-4975-9e32-22bcac138c23',  -- old session (template sent here)
    'c2065e7e-92ee-443e-9edf-6c3a2df75fd7'   -- new session (created incorrectly)
)
ORDER BY cs.started_at;

-- =====================================================
-- 7. TIMELINE: All events for this contact in chronological order
-- =====================================================
SELECT 
    event_time,
    event_type,
    session_id,
    detail
FROM (
    -- Session starts
    SELECT 
        cs.started_at AS event_time,
        'SESSION_START' AS event_type,
        cs.id AS session_id,
        format('mode=%s channel=%s', cs.mode, cs.channel) AS detail
    FROM tenant_taiz.chat_sessions cs
    WHERE cs.whatsapp_contact_id = (
        SELECT id FROM tenant_taiz.whatsapp_contacts WHERE phone_number LIKE '%779370487%' LIMIT 1
    )
    
    UNION ALL
    
    -- Session ends
    SELECT 
        cs.ended_at AS event_time,
        'SESSION_END' AS event_type,
        cs.id AS session_id,
        format('lasted=%s', cs.ended_at - cs.started_at) AS detail
    FROM tenant_taiz.chat_sessions cs
    WHERE cs.whatsapp_contact_id = (
        SELECT id FROM tenant_taiz.whatsapp_contacts WHERE phone_number LIKE '%779370487%' LIMIT 1
    )
    AND cs.ended_at IS NOT NULL
    
    UNION ALL
    
    -- Template sends
    SELECT 
        cs.last_template_sent_at AS event_time,
        'TEMPLATE_SENT' AS event_type,
        cs.id AS session_id,
        'last_template_sent_at updated' AS detail
    FROM tenant_taiz.chat_sessions cs
    WHERE cs.whatsapp_contact_id = (
        SELECT id FROM tenant_taiz.whatsapp_contacts WHERE phone_number LIKE '%779370487%' LIMIT 1
    )
    AND cs.last_template_sent_at IS NOT NULL
    
    UNION ALL
    
    -- Messages
    SELECT 
        cm.created_at AS event_time,
        format('MSG_%s', UPPER(cm.role)) AS event_type,
        cm.session_id,
        format('content=%s meta_type=%s delivery=%s', 
            LEFT(cm.content, 60), 
            cm.metadata->>'type',
            cm.delivery_status
        ) AS detail
    FROM tenant_taiz.chat_messages cm
    WHERE cm.session_id IN (
        SELECT cs2.id FROM tenant_taiz.chat_sessions cs2 
        WHERE cs2.whatsapp_contact_id = (
            SELECT id FROM tenant_taiz.whatsapp_contacts WHERE phone_number LIKE '%779370487%' LIMIT 1
        )
    )
) events
WHERE event_time IS NOT NULL
ORDER BY event_time DESC
LIMIT 100;
