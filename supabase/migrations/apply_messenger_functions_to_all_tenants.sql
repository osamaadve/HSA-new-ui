-- =====================================================
-- APPLY MESSENGER FUNCTIONS TO ALL TENANT SCHEMAS
-- Run this script to apply Messenger tables and functions to ALL tenants
-- This is idempotent - safe to run multiple times
-- Following the same pattern as apply_whatsapp_functions_to_all_tenants.sql
-- =====================================================

DO $$
DECLARE
    tenant_schema TEXT;
BEGIN
    RAISE NOTICE 'Starting Messenger deployment to all tenant schemas...';
    
    -- Loop through all tenant schemas
    FOR tenant_schema IN 
        SELECT schema_name 
        FROM information_schema.schemata 
        WHERE schema_name LIKE 'tenant_%'
        ORDER BY schema_name
    LOOP
        RAISE NOTICE 'Processing schema: %', tenant_schema;
        
        -- =====================================================
        -- TABLE 1: messenger_contacts
        -- =====================================================
        BEGIN
            IF NOT EXISTS (
                SELECT 1 FROM information_schema.tables 
                WHERE table_schema = tenant_schema 
                AND table_name = 'messenger_contacts'
            ) THEN
                EXECUTE format($tbl$
                    CREATE TABLE %I.messenger_contacts (
                        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
                        psid VARCHAR NOT NULL UNIQUE,
                        user_id UUID REFERENCES %I.users(id) ON DELETE SET NULL,
                        display_name VARCHAR,
                        first_name VARCHAR,
                        last_name VARCHAR,
                        profile_pic_url VARCHAR,
                        locale VARCHAR,
                        auth_status VARCHAR DEFAULT 'unauthenticated' 
                            CHECK (auth_status IN ('unauthenticated', 'pending_verification', 'authenticated')),
                        verification_code VARCHAR,
                        verification_expires_at TIMESTAMPTZ,
                        verification_attempts INTEGER DEFAULT 0,
                        pending_email VARCHAR,
                        last_verified_at TIMESTAMPTZ,
                        last_message_at TIMESTAMPTZ,
                        total_messages INTEGER DEFAULT 0,
                        is_blocked BOOLEAN DEFAULT FALSE,
                        metadata JSONB DEFAULT '{}',
                        created_at TIMESTAMPTZ DEFAULT NOW(),
                        updated_at TIMESTAMPTZ DEFAULT NOW()
                    )
                $tbl$, tenant_schema, tenant_schema);

                EXECUTE format('CREATE INDEX idx_%s_messenger_contacts_psid ON %I.messenger_contacts(psid)', 
                    replace(tenant_schema, 'tenant_', ''), tenant_schema);
                EXECUTE format('CREATE INDEX idx_%s_messenger_contacts_user_id ON %I.messenger_contacts(user_id)', 
                    replace(tenant_schema, 'tenant_', ''), tenant_schema);

                RAISE NOTICE '  ✓ Created messenger_contacts in %', tenant_schema;
            ELSE
                RAISE NOTICE '  - messenger_contacts already exists in %', tenant_schema;
            END IF;
        EXCEPTION WHEN OTHERS THEN
            RAISE WARNING '  ✗ Failed to create messenger_contacts in %: %', tenant_schema, SQLERRM;
        END;
        
        -- =====================================================
        -- TABLE 2: messenger_messages
        -- =====================================================
        BEGIN
            IF NOT EXISTS (
                SELECT 1 FROM information_schema.tables 
                WHERE table_schema = tenant_schema 
                AND table_name = 'messenger_messages'
            ) THEN
                EXECUTE format($tbl$
                    CREATE TABLE %I.messenger_messages (
                        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
                        contact_id UUID NOT NULL REFERENCES %I.messenger_contacts(id) ON DELETE CASCADE,
                        message_id VARCHAR UNIQUE,
                        direction VARCHAR NOT NULL CHECK (direction IN ('inbound', 'outbound')),
                        content TEXT,
                        message_type VARCHAR DEFAULT 'text',
                        attachments JSONB,
                        delivery_status VARCHAR DEFAULT 'sent' 
                            CHECK (delivery_status IN ('pending', 'sent', 'delivered', 'read', 'failed')),
                        failure_reason VARCHAR,
                        metadata JSONB DEFAULT '{}',
                        created_at TIMESTAMPTZ DEFAULT NOW()
                    )
                $tbl$, tenant_schema, tenant_schema);

                EXECUTE format('CREATE INDEX idx_%s_messenger_messages_contact_id ON %I.messenger_messages(contact_id)', 
                    replace(tenant_schema, 'tenant_', ''), tenant_schema);
                EXECUTE format('CREATE INDEX idx_%s_messenger_messages_created_at ON %I.messenger_messages(created_at)', 
                    replace(tenant_schema, 'tenant_', ''), tenant_schema);

                RAISE NOTICE '  ✓ Created messenger_messages in %', tenant_schema;
            ELSE
                RAISE NOTICE '  - messenger_messages already exists in %', tenant_schema;
            END IF;
        EXCEPTION WHEN OTHERS THEN
            RAISE WARNING '  ✗ Failed to create messenger_messages in %: %', tenant_schema, SQLERRM;
        END;
        
        -- =====================================================
        -- TABLE 3: processed_messenger_messages
        -- =====================================================
        BEGIN
            IF NOT EXISTS (
                SELECT 1 FROM information_schema.tables 
                WHERE table_schema = tenant_schema 
                AND table_name = 'processed_messenger_messages'
            ) THEN
                EXECUTE format($tbl$
                    CREATE TABLE %I.processed_messenger_messages (
                        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
                        message_id VARCHAR NOT NULL UNIQUE,
                        contact_id UUID REFERENCES %I.messenger_contacts(id),
                        processed_at TIMESTAMPTZ DEFAULT NOW()
                    )
                $tbl$, tenant_schema, tenant_schema);

                EXECUTE format('CREATE INDEX idx_%s_processed_messenger_msg ON %I.processed_messenger_messages(message_id)', 
                    replace(tenant_schema, 'tenant_', ''), tenant_schema);

                RAISE NOTICE '  ✓ Created processed_messenger_messages in %', tenant_schema;
            ELSE
                RAISE NOTICE '  - processed_messenger_messages already exists in %', tenant_schema;
            END IF;
        EXCEPTION WHEN OTHERS THEN
            RAISE WARNING '  ✗ Failed to create processed_messenger_messages in %: %', tenant_schema, SQLERRM;
        END;
        
        -- =====================================================
        -- FUNCTION 1: check_messenger_message_processed
        -- =====================================================
        BEGIN
            EXECUTE format('DROP FUNCTION IF EXISTS %I.check_messenger_message_processed(TEXT)', tenant_schema);
            
            EXECUTE format($func$
                CREATE OR REPLACE FUNCTION %I.check_messenger_message_processed(
                    p_message_id TEXT
                )
                RETURNS BOOLEAN
                LANGUAGE plpgsql
                AS $body$
                DECLARE
                  v_exists BOOLEAN;
                BEGIN
                  SELECT EXISTS(
                    SELECT 1 FROM %I.processed_messenger_messages
                    WHERE message_id = p_message_id
                  ) INTO v_exists;
                  
                  RETURN v_exists;
                END;
                $body$;
            $func$, tenant_schema, tenant_schema);
            
            RAISE NOTICE '  ✓ Created check_messenger_message_processed in %', tenant_schema;
        EXCEPTION WHEN OTHERS THEN
            RAISE WARNING '  ✗ Failed to create check_messenger_message_processed in %: %', tenant_schema, SQLERRM;
        END;
        
        -- =====================================================
        -- FUNCTION 2: mark_messenger_message_processed
        -- =====================================================
        BEGIN
            EXECUTE format('DROP FUNCTION IF EXISTS %I.mark_messenger_message_processed(TEXT, UUID)', tenant_schema);
            
            EXECUTE format($func$
                CREATE OR REPLACE FUNCTION %I.mark_messenger_message_processed(
                    p_message_id TEXT,
                    p_contact_id UUID DEFAULT NULL
                )
                RETURNS VOID
                LANGUAGE plpgsql
                AS $body$
                BEGIN
                  INSERT INTO %I.processed_messenger_messages (message_id, contact_id)
                  VALUES (p_message_id, p_contact_id)
                  ON CONFLICT (message_id) DO NOTHING;
                END;
                $body$;
            $func$, tenant_schema, tenant_schema);
            
            RAISE NOTICE '  ✓ Created mark_messenger_message_processed in %', tenant_schema;
        EXCEPTION WHEN OTHERS THEN
            RAISE WARNING '  ✗ Failed to create mark_messenger_message_processed in %: %', tenant_schema, SQLERRM;
        END;
        
        RAISE NOTICE '  ✅ Completed processing %', tenant_schema;
        RAISE NOTICE '';
        
    END LOOP;
    
    RAISE NOTICE '✅ Messenger deployment completed!';
    RAISE NOTICE '';
    RAISE NOTICE 'Summary:';
    RAISE NOTICE '  - messenger_contacts table';
    RAISE NOTICE '  - messenger_messages table';
    RAISE NOTICE '  - processed_messenger_messages table';
    RAISE NOTICE '  - check_messenger_message_processed function';
    RAISE NOTICE '  - mark_messenger_message_processed function';
    RAISE NOTICE '';
    RAISE NOTICE 'Applied to % tenant schemas', (
        SELECT COUNT(*) 
        FROM information_schema.schemata 
        WHERE schema_name LIKE 'tenant_%'
    );
END $$;

-- =====================================================
-- VERIFICATION REPORT
-- =====================================================

DO $$
DECLARE
    tenant_schema TEXT;
    table_count INTEGER;
    func_count INTEGER;
BEGIN
    RAISE NOTICE '';
    RAISE NOTICE '=== MESSENGER VERIFICATION REPORT ===';
    RAISE NOTICE '';
    
    FOR tenant_schema IN 
        SELECT schema_name 
        FROM information_schema.schemata 
        WHERE schema_name LIKE 'tenant_%'
        ORDER BY schema_name
    LOOP
        -- Count tables
        SELECT COUNT(*) INTO table_count
        FROM information_schema.tables
        WHERE table_schema = tenant_schema
        AND table_name IN ('messenger_contacts', 'messenger_messages', 'processed_messenger_messages');
        
        -- Count functions
        SELECT COUNT(*) INTO func_count
        FROM pg_proc p
        JOIN pg_namespace n ON p.pronamespace = n.oid
        WHERE n.nspname = tenant_schema
        AND p.proname IN ('check_messenger_message_processed', 'mark_messenger_message_processed');
        
        RAISE NOTICE '% : % / 3 tables, % / 2 functions', tenant_schema, table_count, func_count;
    END LOOP;
    
    RAISE NOTICE '';
    RAISE NOTICE '=== END VERIFICATION ===';
END $$;
