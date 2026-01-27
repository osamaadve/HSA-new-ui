-- =====================================================
-- APPLY WHATSAPP FUNCTIONS TO ALL TENANT SCHEMAS
-- Run this script to apply tenant-specific functions to ALL tenants
-- This is idempotent - safe to run multiple times
-- =====================================================

DO $$
DECLARE
    tenant_schema TEXT;
    function_sql TEXT;
BEGIN
    RAISE NOTICE 'Starting WhatsApp function deployment to all tenant schemas...';
    
    -- Loop through all tenant schemas
    FOR tenant_schema IN 
        SELECT schema_name 
        FROM information_schema.schemata 
        WHERE schema_name LIKE 'tenant_%'
        ORDER BY schema_name
    LOOP
        RAISE NOTICE 'Processing schema: %', tenant_schema;
        
        -- =====================================================
        -- FUNCTION 1: check_message_processed
        -- =====================================================
        BEGIN
            -- Drop existing function first
            EXECUTE format('DROP FUNCTION IF EXISTS %I.check_message_processed(TEXT)', tenant_schema);
            
            function_sql := format($func$
                CREATE OR REPLACE FUNCTION %I.check_message_processed(
                    p_message_id TEXT
                )
                RETURNS BOOLEAN
                LANGUAGE plpgsql
                AS $body$
                DECLARE
                  v_exists BOOLEAN;
                BEGIN
                  SELECT EXISTS(
                    SELECT 1 FROM %I.processed_whatsapp_messages
                    WHERE message_id = p_message_id
                  ) INTO v_exists;
                  
                  RETURN v_exists;
                END;
                $body$;
            $func$, tenant_schema, tenant_schema);
            
            EXECUTE function_sql;
            RAISE NOTICE '  ✓ Created check_message_processed in %', tenant_schema;
        EXCEPTION WHEN OTHERS THEN
            RAISE WARNING '  ✗ Failed to create check_message_processed in %: %', tenant_schema, SQLERRM;
        END;
        
        -- =====================================================
        -- FUNCTION 2: mark_message_processed
        -- =====================================================
        BEGIN
            -- Drop existing function first
            EXECUTE format('DROP FUNCTION IF EXISTS %I.mark_message_processed(TEXT, UUID)', tenant_schema);
            
            function_sql := format($func$
                CREATE OR REPLACE FUNCTION %I.mark_message_processed(
                    p_message_id TEXT,
                    p_contact_id UUID
                )
                RETURNS VOID
                LANGUAGE plpgsql
                AS $body$
                BEGIN
                  INSERT INTO %I.processed_whatsapp_messages (message_id, contact_id)
                  VALUES (p_message_id, p_contact_id)
                  ON CONFLICT (message_id) DO NOTHING;
                END;
                $body$;
            $func$, tenant_schema, tenant_schema);
            
            EXECUTE function_sql;
            RAISE NOTICE '  ✓ Created mark_message_processed in %', tenant_schema;
        EXCEPTION WHEN OTHERS THEN
            RAISE WARNING '  ✗ Failed to create mark_message_processed in %: %', tenant_schema, SQLERRM;
        END;
        
        -- =====================================================
        -- FUNCTION 3: initiate_whatsapp_linking
        -- =====================================================
        BEGIN
            -- Drop existing function first
            EXECUTE format('DROP FUNCTION IF EXISTS %I.initiate_whatsapp_linking(UUID, TEXT)', tenant_schema);
            
            function_sql := format($func$
                CREATE OR REPLACE FUNCTION %I.initiate_whatsapp_linking(
                    p_contact_id UUID,
                    p_email TEXT
                )
                RETURNS TABLE (
                    success BOOLEAN,
                    user_exists BOOLEAN,
                    verification_code TEXT,
                    code_sent BOOLEAN,
                    message TEXT
                )
                LANGUAGE plpgsql
                AS $body$
                DECLARE
                    v_user_id UUID;
                    v_otp TEXT;
                    v_existing_auth_status TEXT;
                BEGIN
                    -- Generate 6-digit OTP
                    v_otp := LPAD(FLOOR(random() * 1000000)::TEXT, 6, '0');
                    
                    -- Check if user exists
                    SELECT id INTO v_user_id FROM %I.users WHERE email = p_email;
                    
                    -- Check if contact is already linked
                    SELECT auth_status INTO v_existing_auth_status 
                    FROM %I.whatsapp_contacts 
                    WHERE id = p_contact_id;
                    
                    IF v_existing_auth_status = 'authenticated' THEN
                        RETURN QUERY SELECT FALSE, TRUE, NULL::TEXT, FALSE, 'Contact already linked'::TEXT;
                        RETURN;
                    END IF;
                    
                    -- Update contact with verification code
                    UPDATE %I.whatsapp_contacts
                    SET 
                        verification_code = v_otp,
                        verification_expires_at = now() + interval '10 minutes',
                        verification_attempts = 0,
                        pending_email = p_email,
                        auth_status = 'pending_verification',
                        updated_at = now()
                    WHERE id = p_contact_id;
                    
                    RETURN QUERY SELECT 
                        TRUE,
                        (v_user_id IS NOT NULL),
                        v_otp,
                        TRUE,
                        'Verification code generated'::TEXT;
                END;
                $body$;
            $func$, tenant_schema, tenant_schema, tenant_schema, tenant_schema);
            
            EXECUTE function_sql;
            RAISE NOTICE '  ✓ Created initiate_whatsapp_linking in %', tenant_schema;
        EXCEPTION WHEN OTHERS THEN
            RAISE WARNING '  ✗ Failed to create initiate_whatsapp_linking in %: %', tenant_schema, SQLERRM;
        END;
        
        -- =====================================================
        -- FUNCTION 4: verify_whatsapp_linking
        -- =====================================================
        BEGIN
            -- Drop existing function first
            EXECUTE format('DROP FUNCTION IF EXISTS %I.verify_whatsapp_linking(UUID, TEXT)', tenant_schema);
            
            function_sql := format($func$
                CREATE OR REPLACE FUNCTION %I.verify_whatsapp_linking(
                    p_contact_id UUID,
                    p_otp TEXT
                )
                RETURNS TABLE (
                    success BOOLEAN,
                    user_id UUID,
                    user_email TEXT,
                    message TEXT
                )
                LANGUAGE plpgsql
                AS $body$
                DECLARE
                    v_contact RECORD;
                    v_user_id UUID;
                    v_user_email TEXT;
                BEGIN
                    -- Get contact with verification info
                    SELECT * INTO v_contact
                    FROM %I.whatsapp_contacts
                    WHERE id = p_contact_id;
                    
                    IF v_contact IS NULL THEN
                        RETURN QUERY SELECT FALSE, NULL::UUID, NULL::TEXT, 'Contact not found'::TEXT;
                        RETURN;
                    END IF;
                    
                    -- Check if OTP expired
                    IF v_contact.verification_expires_at < now() THEN
                        RETURN QUERY SELECT FALSE, NULL::UUID, NULL::TEXT, 'Verification code expired'::TEXT;
                        RETURN;
                    END IF;
                    
                    -- Check OTP attempts
                    IF v_contact.verification_attempts >= 3 THEN
                        RETURN QUERY SELECT FALSE, NULL::UUID, NULL::TEXT, 'Too many attempts'::TEXT;
                        RETURN;
                    END IF;
                    
                    -- Verify OTP
                    IF v_contact.verification_code = p_otp THEN
                        -- Get or create user
                        SELECT id, email INTO v_user_id, v_user_email
                        FROM %I.users
                        WHERE email = v_contact.pending_email;
                        
                        IF v_user_id IS NULL THEN
                            -- Create new customer user
                            INSERT INTO %I.users (email, role, status)
                            VALUES (v_contact.pending_email, 'customer', 'active')
                            RETURNING id, email INTO v_user_id, v_user_email;
                        END IF;
                        
                        -- Link contact to user
                        UPDATE %I.whatsapp_contacts
                        SET 
                            user_id = v_user_id,
                            auth_status = 'authenticated',
                            verification_code = NULL,
                            verification_expires_at = NULL,
                            verification_attempts = 0,
                            pending_email = NULL,
                            last_verified_at = now(),
                            updated_at = now()
                        WHERE id = p_contact_id;
                        
                        RETURN QUERY SELECT TRUE, v_user_id, v_user_email, 'Successfully linked'::TEXT;
                    ELSE
                        -- Increment attempts
                        UPDATE %I.whatsapp_contacts
                        SET verification_attempts = verification_attempts + 1
                        WHERE id = p_contact_id;
                        
                        RETURN QUERY SELECT FALSE, NULL::UUID, NULL::TEXT, 'Invalid verification code'::TEXT;
                    END IF;
                END;
                $body$;
            $func$, tenant_schema, tenant_schema, tenant_schema, tenant_schema, tenant_schema, tenant_schema);
            
            EXECUTE function_sql;
            RAISE NOTICE '  ✓ Created verify_whatsapp_linking in %', tenant_schema;
        EXCEPTION WHEN OTHERS THEN
            RAISE WARNING '  ✗ Failed to create verify_whatsapp_linking in %: %', tenant_schema, SQLERRM;
        END;
        
        RAISE NOTICE '  ✅ Completed processing %', tenant_schema;
        RAISE NOTICE '';
        
    END LOOP;
    
    RAISE NOTICE '✅ WhatsApp function deployment completed!';
    RAISE NOTICE '';
    RAISE NOTICE 'Summary:';
    RAISE NOTICE '  - check_message_processed';
    RAISE NOTICE '  - mark_message_processed';
    RAISE NOTICE '  - initiate_whatsapp_linking';
    RAISE NOTICE '  - verify_whatsapp_linking';
    RAISE NOTICE '';
    RAISE NOTICE 'Applied to % tenant schemas', (
        SELECT COUNT(*) 
        FROM information_schema.schemata 
        WHERE schema_name LIKE 'tenant_%'
    );
END $$;

-- =====================================================
-- VERIFICATION
-- =====================================================

-- Verify functions were created in all tenant schemas
DO $$
DECLARE
    tenant_schema TEXT;
    func_count INTEGER;
BEGIN
    RAISE NOTICE '';
    RAISE NOTICE '=== VERIFICATION REPORT ===';
    RAISE NOTICE '';
    
    FOR tenant_schema IN 
        SELECT schema_name 
        FROM information_schema.schemata 
        WHERE schema_name LIKE 'tenant_%'
        ORDER BY schema_name
    LOOP
        SELECT COUNT(*) INTO func_count
        FROM pg_proc p
        JOIN pg_namespace n ON p.pronamespace = n.oid
        WHERE n.nspname = tenant_schema
        AND p.proname IN (
            'check_message_processed',
            'mark_message_processed',
            'initiate_whatsapp_linking',
            'verify_whatsapp_linking'
        );
        
        RAISE NOTICE '% : % / 4 functions', tenant_schema, func_count;
    END LOOP;
    
    RAISE NOTICE '';
    RAISE NOTICE '=== END VERIFICATION ===';
END $$;
