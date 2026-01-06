-- =====================================================
-- MIGRATION: Priority Deletion Protection
-- =====================================================
-- Phase 2 Task 2.2: Protect against orphaning subcategories
-- 
-- Changes:
-- 1. Add admin_delete_tenant_priority RPC with dependency validation
-- 2. Change FK from ON DELETE SET NULL to ON DELETE RESTRICT
-- =====================================================

-- =============================================================================
-- PART 1: Create admin_delete_tenant_priority RPC function
-- This function checks for dependencies before allowing deletion
-- =============================================================================

CREATE OR REPLACE FUNCTION admin_delete_tenant_priority(
    tenant_id_param UUID,
    priority_id_param UUID
)
RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    schema_name_var TEXT;
    priority_name_var TEXT;
    category_count INTEGER;
    active_ticket_count INTEGER;
    categories_list JSON;
    is_default_priority BOOLEAN;
BEGIN
    -- Get tenant schema
    SELECT schema_name INTO schema_name_var
    FROM public.tenants
    WHERE id = tenant_id_param;
    
    IF schema_name_var IS NULL THEN
        RETURN JSON_BUILD_OBJECT('success', false, 'error', 'Tenant not found');
    END IF;
    
    -- Check if priority exists and get its details
    EXECUTE format('
        SELECT name, is_default FROM %I.ticket_priorities WHERE id = $1
    ', schema_name_var) INTO priority_name_var, is_default_priority USING priority_id_param;
    
    IF priority_name_var IS NULL THEN
        RETURN JSON_BUILD_OBJECT('success', false, 'error', 'Priority not found');
    END IF;
    
    -- Prevent deletion of default priority
    IF is_default_priority THEN
        RETURN JSON_BUILD_OBJECT(
            'success', false,
            'error', 'Cannot delete the default priority. Set another priority as default first.',
            'code', 'CANNOT_DELETE_DEFAULT'
        );
    END IF;
    
    -- Check for subcategories using this priority
    EXECUTE format('
        SELECT COUNT(*), COALESCE(json_agg(json_build_object(
            ''id'', id,
            ''name'', name,
            ''parent_name'', (SELECT name FROM %I.ticket_categories WHERE id = tc.parent_id)
        )), ''[]''::json)
        FROM %I.ticket_categories tc
        WHERE default_priority_id = $1
    ', schema_name_var, schema_name_var) 
    INTO category_count, categories_list USING priority_id_param;
    
    -- Block deletion if subcategories depend on this priority
    IF category_count > 0 THEN
        RETURN JSON_BUILD_OBJECT(
            'success', false,
            'error', format('Cannot delete priority. %s subcategories depend on it.', category_count),
            'code', 'PRIORITY_HAS_CATEGORY_DEPENDENCIES',
            'category_count', category_count,
            'categories', categories_list
        );
    END IF;
    
    -- Check for active tickets using this priority
    EXECUTE format('
        SELECT COUNT(*) FROM %I.tickets 
        WHERE priority_id = $1 AND status IN (''open'', ''in_progress'', ''pending'')
    ', schema_name_var) INTO active_ticket_count USING priority_id_param;
    
    -- Block deletion if active tickets use this priority
    IF active_ticket_count > 0 THEN
        RETURN JSON_BUILD_OBJECT(
            'success', false,
            'error', format('Cannot delete priority. %s active tickets use it.', active_ticket_count),
            'code', 'PRIORITY_HAS_ACTIVE_TICKETS',
            'active_ticket_count', active_ticket_count
        );
    END IF;
    
    -- Safe to delete - no dependencies
    EXECUTE format('DELETE FROM %I.ticket_priorities WHERE id = $1', schema_name_var)
    USING priority_id_param;
    
    -- Audit log
    BEGIN
        INSERT INTO public.audit_logs (
            user_id, tenant_id, action, table_name, record_id, changes, created_at
        ) VALUES (
            auth.uid(), tenant_id_param, 'admin_delete_tenant_priority',
            schema_name_var || '.ticket_priorities', priority_id_param,
            JSON_BUILD_OBJECT(
                'deleted_priority', priority_name_var,
                'admin_user_id', auth.uid()
            )::jsonb,
            NOW()
        );
    EXCEPTION WHEN OTHERS THEN
        RAISE NOTICE 'Audit log failed: %', SQLERRM;
    END;
    
    RETURN JSON_BUILD_OBJECT(
        'success', true,
        'message', format('Priority "%s" deleted successfully', priority_name_var)
    );
    
EXCEPTION
    WHEN foreign_key_violation THEN
        RETURN JSON_BUILD_OBJECT(
            'success', false,
            'error', 'Cannot delete priority. It is still referenced by other records.',
            'code', 'FOREIGN_KEY_VIOLATION'
        );
    WHEN OTHERS THEN
        RETURN JSON_BUILD_OBJECT('success', false, 'error', 'Failed to delete priority: ' || SQLERRM);
END;
$$;

COMMENT ON FUNCTION admin_delete_tenant_priority(UUID, UUID) IS 
'Deletes a priority after checking for dependencies. Blocks deletion if subcategories or active tickets depend on it.';

GRANT EXECUTE ON FUNCTION admin_delete_tenant_priority(UUID, UUID) TO authenticated;


-- =============================================================================
-- PART 2: Change FK constraint from ON DELETE SET NULL to ON DELETE RESTRICT
-- This prevents silent orphaning of subcategories
-- =============================================================================

DO $$
DECLARE
    t RECORD;
    schema_name_text TEXT;
BEGIN
    RAISE NOTICE '=== Updating FK constraint to ON DELETE RESTRICT ===';
    
    -- Update all existing tenant schemas
    FOR t IN SELECT schema_name FROM public.tenants WHERE status = 'active' LOOP
        schema_name_text := t.schema_name;
        
        IF EXISTS (SELECT 1 FROM information_schema.schemata WHERE schema_name = schema_name_text) THEN
            IF EXISTS (
                SELECT 1 FROM information_schema.tables 
                WHERE table_schema = schema_name_text AND table_name = 'ticket_categories'
            ) THEN
                BEGIN
                    -- Drop existing constraint
                    EXECUTE format('
                        ALTER TABLE %I.ticket_categories
                        DROP CONSTRAINT IF EXISTS ticket_categories_priority_fkey
                    ', schema_name_text);
                    
                    -- Also try alternate constraint names that might exist
                    EXECUTE format('
                        ALTER TABLE %I.ticket_categories
                        DROP CONSTRAINT IF EXISTS ticket_categories_default_priority_id_fkey
                    ', schema_name_text);
                    
                    -- Add new constraint with RESTRICT
                    EXECUTE format('
                        ALTER TABLE %I.ticket_categories
                        ADD CONSTRAINT ticket_categories_priority_fkey
                        FOREIGN KEY (default_priority_id)
                        REFERENCES %I.ticket_priorities(id)
                        ON DELETE RESTRICT
                    ', schema_name_text, schema_name_text);
                    
                    RAISE NOTICE 'Updated FK constraint for schema: %', schema_name_text;
                EXCEPTION 
                    WHEN undefined_object THEN
                        -- Constraint might not exist, try adding directly
                        BEGIN
                            EXECUTE format('
                                ALTER TABLE %I.ticket_categories
                                ADD CONSTRAINT ticket_categories_priority_fkey
                                FOREIGN KEY (default_priority_id)
                                REFERENCES %I.ticket_priorities(id)
                                ON DELETE RESTRICT
                            ', schema_name_text, schema_name_text);
                            RAISE NOTICE 'Added FK constraint for schema: %', schema_name_text;
                        EXCEPTION WHEN duplicate_object THEN
                            RAISE NOTICE 'Constraint already exists in schema: %', schema_name_text;
                        END;
                    WHEN OTHERS THEN
                        RAISE WARNING 'Failed to update FK in schema %: %', schema_name_text, SQLERRM;
                END;
            END IF;
        END IF;
    END LOOP;
    
    RAISE NOTICE '=== Completed updating tenant schemas ===';
END $$;

-- Update template schemas
DO $$
DECLARE
    template_schemas TEXT[] := ARRAY[
        'template_schema',
        'template_hotel', 'template_hospital', 'template_software', 
        'template_education', 'template_retail', 'template_realestate',
        'template_manufacturing', 'template_finance'
    ];
    schema_name_text TEXT;
BEGIN
    RAISE NOTICE '=== Updating FK constraint in template schemas ===';
    
    FOREACH schema_name_text IN ARRAY template_schemas LOOP
        IF EXISTS (SELECT 1 FROM information_schema.schemata WHERE schema_name = schema_name_text) THEN
            IF EXISTS (
                SELECT 1 FROM information_schema.tables 
                WHERE table_schema = schema_name_text AND table_name = 'ticket_categories'
            ) THEN
                BEGIN
                    -- Drop existing constraints (try both naming conventions)
                    EXECUTE format('
                        ALTER TABLE %I.ticket_categories
                        DROP CONSTRAINT IF EXISTS ticket_categories_priority_fkey
                    ', schema_name_text);
                    
                    EXECUTE format('
                        ALTER TABLE %I.ticket_categories
                        DROP CONSTRAINT IF EXISTS ticket_categories_default_priority_id_fkey
                    ', schema_name_text);
                    
                    -- Add new constraint with RESTRICT
                    EXECUTE format('
                        ALTER TABLE %I.ticket_categories
                        ADD CONSTRAINT ticket_categories_priority_fkey
                        FOREIGN KEY (default_priority_id)
                        REFERENCES %I.ticket_priorities(id)
                        ON DELETE RESTRICT
                    ', schema_name_text, schema_name_text);
                    
                    RAISE NOTICE 'Updated FK constraint for template: %', schema_name_text;
                EXCEPTION 
                    WHEN duplicate_object THEN
                        RAISE NOTICE 'Constraint already exists in template: %', schema_name_text;
                    WHEN OTHERS THEN
                        RAISE WARNING 'Failed to update FK in template %: %', schema_name_text, SQLERRM;
                END;
            END IF;
        END IF;
    END LOOP;
    
    RAISE NOTICE '=== Completed updating template schemas ===';
END $$;


-- =============================================================================
-- VERIFICATION QUERIES
-- =============================================================================

-- To verify FK constraint type, run:
-- SELECT
--   n.nspname AS schema_name,
--   c.conname AS constraint_name,
--   c.confdeltype AS delete_action
-- FROM pg_constraint c
-- JOIN pg_namespace n ON n.oid = c.connamespace
-- WHERE c.conname LIKE '%priority%'
-- AND c.contype = 'f';
--
-- delete_action: 'r' = RESTRICT, 'a' = NO ACTION, 'c' = CASCADE, 'n' = SET NULL

-- To test deletion protection:
-- 1. Create a subcategory with a priority
-- 2. Try to delete that priority directly via SQL
-- 3. Should fail with foreign_key_violation
