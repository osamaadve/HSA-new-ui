-- =====================================================
-- CLEANUP DUPLICATE CHAT MESSAGES
-- =====================================================
--
-- Problem: Webhook handlers AND ai-chat-rag both stored user + assistant
-- messages, resulting in every message being duplicated in chat_messages.
--
-- This script removes duplicates by keeping the FIRST inserted record
-- (the one with the earliest created_at) for each duplicate pair.
--
-- Run this ONCE after deploying the webhook fixes.
-- =====================================================

-- Delete duplicate messages: keep the one with the LOWEST id (earliest insert)
-- Duplicates are identified by: same session_id + same role + same content + same minute
DELETE FROM template.chat_messages
WHERE id IN (
    SELECT id FROM (
        SELECT id,
            ROW_NUMBER() OVER (
                PARTITION BY session_id, role, 
                    LEFT(content, 200),  -- match on first 200 chars
                    date_trunc('minute', created_at)  -- within same minute
                ORDER BY id ASC  -- keep the first one
            ) AS rn
        FROM template.chat_messages
        WHERE channel IS NOT NULL OR channel IS NULL  -- all messages
    ) sub
    WHERE sub.rn > 1
);

-- Report how many were deleted
DO $$
DECLARE
    v_deleted integer;
BEGIN
    GET DIAGNOSTICS v_deleted = ROW_COUNT;
    RAISE NOTICE 'Deleted % duplicate chat messages', v_deleted;
END $$;

-- =====================================================
-- VERIFY: Check for remaining duplicates
-- =====================================================
-- SELECT session_id, role, LEFT(content, 50), date_trunc('minute', created_at), COUNT(*)
-- FROM template.chat_messages
-- GROUP BY session_id, role, LEFT(content, 50), date_trunc('minute', created_at)
-- HAVING COUNT(*) > 1
-- ORDER BY COUNT(*) DESC
-- LIMIT 20;
