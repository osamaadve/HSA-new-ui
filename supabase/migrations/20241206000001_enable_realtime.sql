-- =====================================================
-- ENABLE REALTIME ON TICKET TABLES
-- =====================================================
-- This migration enables Supabase Realtime subscriptions
-- on tickets and ticket_messages tables for all tenants.
-- =====================================================

-- =====================================================
-- STEP 1: Enable Realtime on template schema tables
-- =====================================================

-- Enable realtime on tickets table
ALTER PUBLICATION supabase_realtime ADD TABLE template.tickets;

-- Enable realtime on ticket_messages table  
ALTER PUBLICATION supabase_realtime ADD TABLE template.ticket_messages;

-- =====================================================
-- STEP 2: Enable Realtime on all tenant schemas
-- =====================================================

DO $$
DECLARE
    tenant_record RECORD;
    schema_exists BOOLEAN;
    table_exists BOOLEAN;
BEGIN
    FOR tenant_record IN 
        SELECT schema_name 
        FROM tenants 
        WHERE status = 'active' 
        AND schema_name IS NOT NULL
    LOOP
        -- Check if schema exists
        SELECT EXISTS (
            SELECT 1 FROM information_schema.schemata 
            WHERE schema_name = tenant_record.schema_name
        ) INTO schema_exists;
        
        IF NOT schema_exists THEN
            RAISE NOTICE 'Schema % does not exist, skipping...', tenant_record.schema_name;
            CONTINUE;
        END IF;

        -- Check if tickets table exists
        SELECT EXISTS (
            SELECT 1 FROM information_schema.tables 
            WHERE table_schema = tenant_record.schema_name 
            AND table_name = 'tickets'
        ) INTO table_exists;
        
        IF table_exists THEN
            BEGIN
                EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE %I.tickets', tenant_record.schema_name);
                RAISE NOTICE 'Enabled realtime on %.tickets', tenant_record.schema_name;
            EXCEPTION WHEN duplicate_object THEN
                RAISE NOTICE 'Realtime already enabled on %.tickets', tenant_record.schema_name;
            END;
        END IF;

        -- Check if ticket_messages table exists
        SELECT EXISTS (
            SELECT 1 FROM information_schema.tables 
            WHERE table_schema = tenant_record.schema_name 
            AND table_name = 'ticket_messages'
        ) INTO table_exists;
        
        IF table_exists THEN
            BEGIN
                EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE %I.ticket_messages', tenant_record.schema_name);
                RAISE NOTICE 'Enabled realtime on %.ticket_messages', tenant_record.schema_name;
            EXCEPTION WHEN duplicate_object THEN
                RAISE NOTICE 'Realtime already enabled on %.ticket_messages', tenant_record.schema_name;
            END;
        END IF;
    END LOOP;
END $$;

-- =====================================================
-- STEP 3: Create function to enable realtime for new tenants
-- =====================================================
-- This function should be called after tenant provisioning

CREATE OR REPLACE FUNCTION enable_tenant_realtime(p_schema_name TEXT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
    -- Enable realtime on tickets
    BEGIN
        EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE %I.tickets', p_schema_name);
    EXCEPTION WHEN duplicate_object THEN
        -- Already enabled, ignore
    END;

    -- Enable realtime on ticket_messages
    BEGIN
        EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE %I.ticket_messages', p_schema_name);
    EXCEPTION WHEN duplicate_object THEN
        -- Already enabled, ignore
    END;
END;
$$;

COMMENT ON FUNCTION enable_tenant_realtime IS 'Enables Supabase Realtime on tickets and messages for a tenant schema';

-- =====================================================
-- Verification
-- =====================================================
DO $$
BEGIN
    RAISE NOTICE '✅ Realtime enabled on tickets and ticket_messages tables';
    RAISE NOTICE '   - Template schema tables added to publication';
    RAISE NOTICE '   - All active tenant schemas processed';
    RAISE NOTICE '   - Helper function created for new tenants';
END $$;
