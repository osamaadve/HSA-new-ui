-- =====================================================
-- MIGRATE EXISTING USER IDS FOR CONSISTENCY
-- =====================================================
-- Migration: 20241203100004_migrate_user_ids_consistency.sql
-- Purpose: Update existing tenant users so id = auth_user_id
-- This ensures consistent IDs across auth.users and tenant.users
-- =====================================================

-- This migration updates all tenant schemas to ensure users.id = users.auth_user_id
-- It also updates all foreign key references in related tables

DO $$
DECLARE
    v_schema RECORD;
    v_user RECORD;
    v_old_id UUID;
    v_new_id UUID;
    v_count INTEGER := 0;
    v_updated INTEGER := 0;
BEGIN
    RAISE NOTICE '=== Starting User ID Consistency Migration ===';
    
    -- Loop through all tenant schemas
    FOR v_schema IN 
        SELECT schema_name, id as tenant_id, name as tenant_name
        FROM public.tenants 
        WHERE status = 'active'
    LOOP
        RAISE NOTICE 'Processing tenant: % (schema: %)', v_schema.tenant_name, v_schema.schema_name;
        
        -- Find users where id != auth_user_id
        FOR v_user IN EXECUTE format('
            SELECT id, auth_user_id, email
            FROM %I.users
            WHERE id != auth_user_id
        ', v_schema.schema_name)
        LOOP
            v_old_id := v_user.id;
            v_new_id := v_user.auth_user_id;
            v_count := v_count + 1;
            
            RAISE NOTICE '  Migrating user % (%): % -> %', 
                v_user.email, v_schema.schema_name, v_old_id, v_new_id;
            
            -- Step 1: Update tickets.requester_id
            EXECUTE format('
                UPDATE %I.tickets 
                SET requester_id = $1 
                WHERE requester_id = $2
            ', v_schema.schema_name)
            USING v_new_id, v_old_id;
            
            -- Step 2: Update tickets.assignee_id
            EXECUTE format('
                UPDATE %I.tickets 
                SET assignee_id = $1 
                WHERE assignee_id = $2
            ', v_schema.schema_name)
            USING v_new_id, v_old_id;
            
            -- Step 3: Update ticket_messages.sender_id
            EXECUTE format('
                UPDATE %I.ticket_messages 
                SET sender_id = $1 
                WHERE sender_id = $2
            ', v_schema.schema_name)
            USING v_new_id, v_old_id;
            
            -- Step 4: Update users table - set id = auth_user_id
            -- Need to temporarily disable FK constraints or delete and recreate
            -- Using a safer approach: insert new row, update references, delete old row
            
            -- Insert new user record with correct id
            EXECUTE format('
                INSERT INTO %I.users (id, auth_user_id, email, full_name, role, team_id, avatar_url, is_active, created_at, updated_at)
                SELECT $1, auth_user_id, email, full_name, role, team_id, avatar_url, is_active, created_at, NOW()
                FROM %I.users WHERE id = $2
                ON CONFLICT (id) DO NOTHING
            ', v_schema.schema_name, v_schema.schema_name)
            USING v_new_id, v_old_id;
            
            -- Delete old user record (only if new one was created)
            EXECUTE format('
                DELETE FROM %I.users 
                WHERE id = $1 
                AND EXISTS (SELECT 1 FROM %I.users WHERE id = $2)
            ', v_schema.schema_name, v_schema.schema_name)
            USING v_old_id, v_new_id;
            
            v_updated := v_updated + 1;
        END LOOP;
        
    END LOOP;
    
    RAISE NOTICE '=== Migration Complete ===';
    RAISE NOTICE 'Total users processed: %', v_count;
    RAISE NOTICE 'Users migrated: %', v_updated;
END $$;


-- =====================================================
-- VERIFICATION: Check for any remaining inconsistencies
-- =====================================================
DO $$
DECLARE
    v_schema RECORD;
    v_inconsistent_count INTEGER;
    v_total_inconsistent INTEGER := 0;
BEGIN
    RAISE NOTICE '=== Verifying Migration ===';
    
    FOR v_schema IN 
        SELECT schema_name, name as tenant_name
        FROM public.tenants 
        WHERE status = 'active'
    LOOP
        EXECUTE format('
            SELECT COUNT(*) FROM %I.users WHERE id != auth_user_id
        ', v_schema.schema_name)
        INTO v_inconsistent_count;
        
        IF v_inconsistent_count > 0 THEN
            RAISE WARNING 'Tenant % still has % users with inconsistent IDs', 
                v_schema.tenant_name, v_inconsistent_count;
            v_total_inconsistent := v_total_inconsistent + v_inconsistent_count;
        ELSE
            RAISE NOTICE 'Tenant % - OK (all users consistent)', v_schema.tenant_name;
        END IF;
    END LOOP;
    
    IF v_total_inconsistent = 0 THEN
        RAISE NOTICE '✅ All tenant users now have consistent IDs (id = auth_user_id)';
    ELSE
        RAISE WARNING '⚠️ Found % users with inconsistent IDs across all tenants', v_total_inconsistent;
    END IF;
END $$;


-- =====================================================
-- Add constraint to prevent future inconsistencies (optional)
-- =====================================================
-- Note: This adds a CHECK constraint to ensure id = auth_user_id
-- Only run this if you want to enforce this at the database level
-- Uncomment the following if you want to add the constraint to template schema:

-- ALTER TABLE template.users ADD CONSTRAINT users_id_equals_auth_user_id 
--     CHECK (id = auth_user_id);

COMMENT ON SCHEMA public IS 'User ID consistency migration applied - tenant.users.id now equals auth.users.id';
