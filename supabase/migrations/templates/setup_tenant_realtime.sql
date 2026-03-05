-- =====================================================
-- TENANT REALTIME SETUP SCRIPT
-- =====================================================
-- This script configures Supabase Realtime for a specific tenant
-- Run this script after replacing 'TENANT_SCHEMA' with actual tenant name
--
-- Usage: Replace 'TENANT_SCHEMA' on line 17 with your tenant schema
-- Example: tenant_taiz, tenant_demo, etc.
-- =====================================================

DO $$
DECLARE
    -- ================================================
    -- SET THE TENANT SCHEMA HERE:
    -- ================================================
    v_schema TEXT := 'TENANT_SCHEMA';  -- <-- CHANGE THIS
    -- ================================================
    
    v_constraint_exists BOOLEAN;
    r RECORD;
BEGIN
    RAISE NOTICE '';
    RAISE NOTICE '==========================================';
    RAISE NOTICE 'Setting up Realtime for schema: %', v_schema;
    RAISE NOTICE '==========================================';

    -- =====================================================
    -- STEP 1: Add tables to supabase_realtime publication
    -- =====================================================
    RAISE NOTICE '';
    RAISE NOTICE 'STEP 1: Adding tables to publication...';
    
    -- Add chat_sessions
    BEGIN
        EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE %I.chat_sessions', v_schema);
        RAISE NOTICE '  ✓ Added %.chat_sessions', v_schema;
    EXCEPTION WHEN duplicate_object THEN
        RAISE NOTICE '  - %.chat_sessions already in publication', v_schema;
    END;

    -- Add chat_messages
    BEGIN
        EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE %I.chat_messages', v_schema);
        RAISE NOTICE '  ✓ Added %.chat_messages', v_schema;
    EXCEPTION WHEN duplicate_object THEN
        RAISE NOTICE '  - %.chat_messages already in publication', v_schema;
    END;

    -- Add ai_conversation_alerts
    BEGIN
        EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE %I.ai_conversation_alerts', v_schema);
        RAISE NOTICE '  ✓ Added %.ai_conversation_alerts', v_schema;
    EXCEPTION WHEN duplicate_object THEN
        RAISE NOTICE '  - %.ai_conversation_alerts already in publication', v_schema;
    END;

    -- Add conversation_session_tags
    BEGIN
        EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE %I.conversation_session_tags', v_schema);
        RAISE NOTICE '  ✓ Added %.conversation_session_tags', v_schema;
    EXCEPTION WHEN duplicate_object THEN
        RAISE NOTICE '  - %.conversation_session_tags already in publication', v_schema;
    END;

    -- Add notifications
    BEGIN
        EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE %I.notifications', v_schema);
        RAISE NOTICE '  ✓ Added %.notifications', v_schema;
    EXCEPTION WHEN duplicate_object THEN
        RAISE NOTICE '  - %.notifications already in publication', v_schema;
    END;

    -- Add ticket_messages
    BEGIN
        EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE %I.ticket_messages', v_schema);
        RAISE NOTICE '  ✓ Added %.ticket_messages', v_schema;
    EXCEPTION WHEN duplicate_object THEN
        RAISE NOTICE '  - %.ticket_messages already in publication', v_schema;
    END;

    -- Add tickets
    BEGIN
        EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE %I.tickets', v_schema);
        RAISE NOTICE '  ✓ Added %.tickets', v_schema;
    EXCEPTION WHEN duplicate_object THEN
        RAISE NOTICE '  - %.tickets already in publication', v_schema;
    END;

    -- =====================================================
    -- STEP 2: Set REPLICA IDENTITY FULL on tables
    -- =====================================================
    RAISE NOTICE '';
    RAISE NOTICE 'STEP 2: Setting REPLICA IDENTITY FULL...';
    
    EXECUTE format('ALTER TABLE %I.chat_sessions REPLICA IDENTITY FULL', v_schema);
    EXECUTE format('ALTER TABLE %I.chat_messages REPLICA IDENTITY FULL', v_schema);
    EXECUTE format('ALTER TABLE %I.ai_conversation_alerts REPLICA IDENTITY FULL', v_schema);
    EXECUTE format('ALTER TABLE %I.conversation_session_tags REPLICA IDENTITY FULL', v_schema);
    EXECUTE format('ALTER TABLE %I.notifications REPLICA IDENTITY FULL', v_schema);
    EXECUTE format('ALTER TABLE %I.ticket_messages REPLICA IDENTITY FULL', v_schema);
    EXECUTE format('ALTER TABLE %I.tickets REPLICA IDENTITY FULL', v_schema);
    RAISE NOTICE '  ✓ Set REPLICA IDENTITY FULL on all 7 tables';

    -- =====================================================
    -- STEP 3: Add PRIMARY KEY constraints if missing
    -- =====================================================
    RAISE NOTICE '';
    RAISE NOTICE 'STEP 3: Checking/adding PRIMARY KEY constraints...';
    
    -- chat_sessions
    SELECT EXISTS (
        SELECT 1 FROM information_schema.table_constraints 
        WHERE table_schema = v_schema 
        AND table_name = 'chat_sessions' 
        AND constraint_type = 'PRIMARY KEY'
    ) INTO v_constraint_exists;
    
    IF NOT v_constraint_exists THEN
        EXECUTE format('ALTER TABLE %I.chat_sessions ADD CONSTRAINT chat_sessions_pkey_%s PRIMARY KEY (id)', 
            v_schema, replace(v_schema, 'tenant_', ''));
        RAISE NOTICE '  ✓ Added PRIMARY KEY to %.chat_sessions', v_schema;
    ELSE
        RAISE NOTICE '  - %.chat_sessions already has PRIMARY KEY', v_schema;
    END IF;

    -- chat_messages
    SELECT EXISTS (
        SELECT 1 FROM information_schema.table_constraints 
        WHERE table_schema = v_schema 
        AND table_name = 'chat_messages' 
        AND constraint_type = 'PRIMARY KEY'
    ) INTO v_constraint_exists;
    
    IF NOT v_constraint_exists THEN
        EXECUTE format('ALTER TABLE %I.chat_messages ADD CONSTRAINT chat_messages_pkey_%s PRIMARY KEY (id)', 
            v_schema, replace(v_schema, 'tenant_', ''));
        RAISE NOTICE '  ✓ Added PRIMARY KEY to %.chat_messages', v_schema;
    ELSE
        RAISE NOTICE '  - %.chat_messages already has PRIMARY KEY', v_schema;
    END IF;

    -- ai_conversation_alerts
    SELECT EXISTS (
        SELECT 1 FROM information_schema.table_constraints 
        WHERE table_schema = v_schema 
        AND table_name = 'ai_conversation_alerts' 
        AND constraint_type = 'PRIMARY KEY'
    ) INTO v_constraint_exists;
    
    IF NOT v_constraint_exists THEN
        EXECUTE format('ALTER TABLE %I.ai_conversation_alerts ADD CONSTRAINT ai_conversation_alerts_pkey_%s PRIMARY KEY (id)', 
            v_schema, replace(v_schema, 'tenant_', ''));
        RAISE NOTICE '  ✓ Added PRIMARY KEY to %.ai_conversation_alerts', v_schema;
    ELSE
        RAISE NOTICE '  - %.ai_conversation_alerts already has PRIMARY KEY', v_schema;
    END IF;

    -- conversation_session_tags (composite key)
    SELECT EXISTS (
        SELECT 1 FROM information_schema.table_constraints 
        WHERE table_schema = v_schema 
        AND table_name = 'conversation_session_tags' 
        AND constraint_type = 'PRIMARY KEY'
    ) INTO v_constraint_exists;
    
    IF NOT v_constraint_exists THEN
        EXECUTE format('ALTER TABLE %I.conversation_session_tags ADD CONSTRAINT conversation_session_tags_pkey_%s PRIMARY KEY (session_id, tag_id)', 
            v_schema, replace(v_schema, 'tenant_', ''));
        RAISE NOTICE '  ✓ Added PRIMARY KEY to %.conversation_session_tags', v_schema;
    ELSE
        RAISE NOTICE '  - %.conversation_session_tags already has PRIMARY KEY', v_schema;
    END IF;

    -- notifications
    SELECT EXISTS (
        SELECT 1 FROM information_schema.table_constraints 
        WHERE table_schema = v_schema 
        AND table_name = 'notifications' 
        AND constraint_type = 'PRIMARY KEY'
    ) INTO v_constraint_exists;
    
    IF NOT v_constraint_exists THEN
        EXECUTE format('ALTER TABLE %I.notifications ADD CONSTRAINT notifications_pkey_%s PRIMARY KEY (id)', 
            v_schema, replace(v_schema, 'tenant_', ''));
        RAISE NOTICE '  ✓ Added PRIMARY KEY to %.notifications', v_schema;
    ELSE
        RAISE NOTICE '  - %.notifications already has PRIMARY KEY', v_schema;
    END IF;

    -- ticket_messages
    SELECT EXISTS (
        SELECT 1 FROM information_schema.table_constraints 
        WHERE table_schema = v_schema 
        AND table_name = 'ticket_messages' 
        AND constraint_type = 'PRIMARY KEY'
    ) INTO v_constraint_exists;
    
    IF NOT v_constraint_exists THEN
        EXECUTE format('ALTER TABLE %I.ticket_messages ADD CONSTRAINT ticket_messages_pkey_%s PRIMARY KEY (id)', 
            v_schema, replace(v_schema, 'tenant_', ''));
        RAISE NOTICE '  ✓ Added PRIMARY KEY to %.ticket_messages', v_schema;
    ELSE
        RAISE NOTICE '  - %.ticket_messages already has PRIMARY KEY', v_schema;
    END IF;

    -- tickets
    SELECT EXISTS (
        SELECT 1 FROM information_schema.table_constraints 
        WHERE table_schema = v_schema 
        AND table_name = 'tickets' 
        AND constraint_type = 'PRIMARY KEY'
    ) INTO v_constraint_exists;
    
    IF NOT v_constraint_exists THEN
        EXECUTE format('ALTER TABLE %I.tickets ADD CONSTRAINT tickets_pkey_%s PRIMARY KEY (id)', 
            v_schema, replace(v_schema, 'tenant_', ''));
        RAISE NOTICE '  ✓ Added PRIMARY KEY to %.tickets', v_schema;
    ELSE
        RAISE NOTICE '  - %.tickets already has PRIMARY KEY', v_schema;
    END IF;

    -- =====================================================
    -- STEP 4: Enable RLS on tables
    -- =====================================================
    RAISE NOTICE '';
    RAISE NOTICE 'STEP 4: Enabling Row Level Security...';
    
    FOR r IN 
        SELECT tablename 
        FROM pg_tables 
        WHERE schemaname = v_schema 
        AND tablename IN ('chat_sessions', 'chat_messages', 'ai_conversation_alerts', 'conversation_session_tags', 'notifications', 'ticket_messages', 'tickets')
    LOOP
        EXECUTE format('ALTER TABLE %I.%I ENABLE ROW LEVEL SECURITY', v_schema, r.tablename);
    END LOOP;
    RAISE NOTICE '  ✓ Enabled RLS on all tables';

    -- =====================================================
    -- DONE
    -- =====================================================
    RAISE NOTICE '';
    RAISE NOTICE '==========================================';
    RAISE NOTICE '✓ SETUP COMPLETE for %', v_schema;
    RAISE NOTICE '==========================================';
    RAISE NOTICE 'Run verify_tenant_realtime.sql to confirm setup';
END $$;
