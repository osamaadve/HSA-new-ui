-- =====================================================
-- MANUAL SCRIPT: Enable Realtime for Specific Tenant
-- =====================================================
-- Run this script for each tenant that needs realtime updates
-- Replace 'tenant_taiz' with your actual tenant schema name
-- =====================================================

-- Step 1: Enable REPLICA IDENTITY FULL on tenant tables
-- This is required for postgres_changes to send old/new values
ALTER TABLE tenant_taiz.chat_sessions REPLICA IDENTITY FULL;
ALTER TABLE tenant_taiz.chat_messages REPLICA IDENTITY FULL;

-- Optional tables (run if they exist)
ALTER TABLE tenant_taiz.ai_conversation_alerts REPLICA IDENTITY FULL;
ALTER TABLE tenant_taiz.conversation_session_tags REPLICA IDENTITY FULL;
ALTER TABLE tenant_taiz.ai_conversation_read_status REPLICA IDENTITY FULL;

-- Step 2: Add tenant tables to the supabase_realtime publication
-- IMPORTANT: Supabase Realtime only listens to tables in this publication
ALTER PUBLICATION supabase_realtime ADD TABLE tenant_taiz.chat_sessions;
ALTER PUBLICATION supabase_realtime ADD TABLE tenant_taiz.chat_messages;

-- Optional tables
ALTER PUBLICATION supabase_realtime ADD TABLE tenant_taiz.ai_conversation_alerts;
ALTER PUBLICATION supabase_realtime ADD TABLE tenant_taiz.conversation_session_tags;

-- Step 3: Verify the publication includes your tenant tables
SELECT schemaname, tablename 
FROM pg_publication_tables 
WHERE pubname = 'supabase_realtime'
ORDER BY schemaname, tablename;

-- =====================================================
-- ALTERNATIVELY: Use the helper function
-- =====================================================
-- If you ran the main migration, you can use this function:
-- SELECT public.enable_tenant_realtime('tenant_taiz');
-- But you still need to manually add tables to the publication (Step 2)

-- =====================================================
-- DIAGNOSTIC: Check RLS status on tables
-- =====================================================
-- If you're getting CHANNEL_ERROR, RLS might be blocking subscriptions

-- =====================================================
-- FIX: "no primary key" error for Realtime
-- =====================================================
-- Supabase Realtime requires tables to have a PRIMARY KEY constraint
-- Check if primary keys exist:

SELECT 
    tc.table_schema,
    tc.table_name,
    kc.column_name,
    tc.constraint_type
FROM information_schema.table_constraints tc
JOIN information_schema.key_column_usage kc 
    ON tc.constraint_name = kc.constraint_name
    AND tc.table_schema = kc.table_schema
WHERE tc.table_schema = 'tenant_taiz'
  AND tc.table_name IN ('chat_sessions', 'chat_messages', 'ai_conversation_alerts')
  AND tc.constraint_type = 'PRIMARY KEY';

-- If no results, the tables need PRIMARY KEY constraints added.
-- For views or tables without PK, Supabase Realtime won't work.
-- Check if these are views:
SELECT table_name, table_type 
FROM information_schema.tables 
WHERE table_schema = 'tenant_taiz' 
  AND table_name IN ('chat_sessions', 'chat_messages', 'ai_conversation_alerts');

-- If they are VIEWS, you need to subscribe to the underlying BASE TABLES instead.
-- chat_sessions might be a VIEW on a base table.

-- =====================================================
-- Check if RLS is enabled
SELECT schemaname, tablename, rowsecurity 
FROM pg_tables 
WHERE schemaname = 'tenant_taiz' 
  AND tablename IN ('chat_sessions', 'chat_messages', 'ai_conversation_alerts');

-- Check existing policies
SELECT schemaname, tablename, policyname, permissive, roles, cmd, qual
FROM pg_policies
WHERE schemaname = 'tenant_taiz'
  AND tablename IN ('chat_sessions', 'chat_messages', 'ai_conversation_alerts');

-- =====================================================
-- FIX: Enable RLS with permissive policies for Realtime
-- =====================================================
-- Option 1: Disable RLS (simplest, but less secure)
-- ALTER TABLE tenant_taiz.chat_sessions DISABLE ROW LEVEL SECURITY;
-- ALTER TABLE tenant_taiz.chat_messages DISABLE ROW LEVEL SECURITY;

-- Option 2: Add SELECT policies for authenticated users (recommended)
-- First enable RLS if not already enabled
ALTER TABLE tenant_taiz.chat_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenant_taiz.chat_messages ENABLE ROW LEVEL SECURITY;

-- Drop existing policies if they exist (to avoid conflicts)
DROP POLICY IF EXISTS "realtime_chat_sessions_select" ON tenant_taiz.chat_sessions;
DROP POLICY IF EXISTS "realtime_chat_messages_select" ON tenant_taiz.chat_messages;

-- Create permissive SELECT policies for authenticated users
CREATE POLICY "realtime_chat_sessions_select" ON tenant_taiz.chat_sessions
    FOR SELECT TO authenticated USING (true);

CREATE POLICY "realtime_chat_messages_select" ON tenant_taiz.chat_messages
    FOR SELECT TO authenticated USING (true);

-- Verify policies were created
SELECT tablename, policyname, cmd 
FROM pg_policies 
WHERE schemaname = 'tenant_taiz' 
  AND tablename IN ('chat_sessions', 'chat_messages');
