-- ============================================
-- RESET SCRIPT FOR tenant_taiz
-- Clears ALL data before running seed scripts
-- ============================================
-- 
-- IMPORTANT: Run this script BEFORE running the seed data
-- This will DELETE ALL existing data in the tenant schema
--
-- Execution Order:
-- 1. Run this script (reset_tenant_taiz.sql)
-- 2. Run Phase1_tenant_taiz_Implementation.md migrations
-- 3. Run seed_service_catalog.sql
-- ============================================

-- ============================================
-- STEP 1: Disable triggers temporarily
-- ============================================
SET session_replication_role = 'replica';

-- ============================================
-- STEP 2: Delete data in dependency order
-- (Children first, then parents)
-- ============================================

-- Level 1: Tables with most dependencies (delete first)
DELETE FROM tenant_taiz.attachments;
DELETE FROM tenant_taiz.ticket_messages;
DELETE FROM tenant_taiz.ticket_status_history;
DELETE FROM tenant_taiz.ticket_escalation_history;
DELETE FROM tenant_taiz.pending_escalation_requests;
DELETE FROM tenant_taiz.pending_transfer_requests;
DELETE FROM tenant_taiz.pending_status_notifications;
DELETE FROM tenant_taiz.sla_extension_requests;
DELETE FROM tenant_taiz.notifications;

-- Level 2: Chat-related tables
DELETE FROM tenant_taiz.chat_attachments;
DELETE FROM tenant_taiz.chat_messages;
DELETE FROM tenant_taiz.chat_handoff_requests;

-- Level 3: Tickets (depends on many tables)
DELETE FROM tenant_taiz.tickets;

-- Level 4: Chat sessions (after tickets cleared)
DELETE FROM tenant_taiz.chat_sessions;

-- Level 5: Service catalog (depends on categories)
DELETE FROM tenant_taiz.service_catalog;

-- Level 6: Knowledge base
DELETE FROM tenant_taiz.knowledge_embeddings;
DELETE FROM tenant_taiz.knowledge_articles;

-- Level 7: WhatsApp data
DELETE FROM tenant_taiz.processed_whatsapp_messages;
DELETE FROM tenant_taiz.whatsapp_contacts;

-- Level 8: Users (after all user references cleared)
DELETE FROM tenant_taiz.users;

-- Level 9: Categories (self-referencing - subcategories first)
DELETE FROM tenant_taiz.ticket_categories WHERE parent_id IS NOT NULL;
DELETE FROM tenant_taiz.ticket_categories WHERE parent_id IS NULL;

-- Level 10: Teams (after users and categories cleared)
DELETE FROM tenant_taiz.teams;

-- Level 11: Reference tables
DELETE FROM tenant_taiz.ticket_priorities;
DELETE FROM tenant_taiz.districts;

-- Level 12: Settings tables (keep or reset based on preference)
DELETE FROM tenant_taiz.suggested_questions;

-- Optional: Reset settings to defaults (uncomment if needed)
-- DELETE FROM tenant_taiz.business_settings;
-- DELETE FROM tenant_taiz.ticket_settings;
-- DELETE FROM tenant_taiz.global_escalation_settings;
-- DELETE FROM tenant_taiz.messaging_channels;

-- ============================================
-- STEP 3: Reset sequences
-- ============================================
ALTER SEQUENCE IF EXISTS tenant_taiz.tickets_ticket_number_seq RESTART WITH 1;

-- ============================================
-- STEP 4: Re-enable triggers
-- ============================================
SET session_replication_role = 'origin';

-- ============================================
-- VERIFICATION
-- ============================================
DO $$
DECLARE
    v_count INTEGER;
BEGIN
    RAISE NOTICE '========================================';
    RAISE NOTICE 'RESET VERIFICATION - tenant_taiz';
    RAISE NOTICE '========================================';
    
    -- Check critical tables are empty
    SELECT COUNT(*) INTO v_count FROM tenant_taiz.tickets;
    RAISE NOTICE 'tickets: % rows', v_count;
    
    SELECT COUNT(*) INTO v_count FROM tenant_taiz.users;
    RAISE NOTICE 'users: % rows', v_count;
    
    SELECT COUNT(*) INTO v_count FROM tenant_taiz.teams;
    RAISE NOTICE 'teams: % rows', v_count;
    
    SELECT COUNT(*) INTO v_count FROM tenant_taiz.ticket_categories;
    RAISE NOTICE 'ticket_categories: % rows', v_count;
    
    SELECT COUNT(*) INTO v_count FROM tenant_taiz.ticket_priorities;
    RAISE NOTICE 'ticket_priorities: % rows', v_count;
    
    SELECT COUNT(*) INTO v_count FROM tenant_taiz.districts;
    RAISE NOTICE 'districts: % rows', v_count;
    
    SELECT COUNT(*) INTO v_count FROM tenant_taiz.service_catalog;
    RAISE NOTICE 'service_catalog: % rows', v_count;
    
    RAISE NOTICE '========================================';
    RAISE NOTICE 'Reset complete! Ready for seed data.';
    RAISE NOTICE '========================================';
END $$;
