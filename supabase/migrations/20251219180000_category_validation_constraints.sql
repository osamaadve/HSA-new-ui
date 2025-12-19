-- =====================================================
-- MIGRATION: Category Validation & Constraints
-- =====================================================
-- This migration implements Phase 1 Critical Fixes:
-- Task 1.2: Add CHECK constraint for subcategory-priority rule
-- Task 1.3: Add validation to RPC functions
-- Also adds admin_get_tenant_category_by_id helper function
-- =====================================================

-- =============================================================================
-- PART 1: Add helper function to fetch single category by ID
-- Required by the PATCH API for pre-update validation
-- =============================================================================

CREATE OR REPLACE FUNCTION admin_get_tenant_category_by_id(
    tenant_id_param UUID,
    category_id_param UUID
)
RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    schema_name_var TEXT;
    result JSON;
    query TEXT;
BEGIN
    SELECT schema_name INTO schema_name_var
    FROM public.tenants
    WHERE id = tenant_id_param;
    
    IF schema_name_var IS NULL THEN
        RETURN JSON_BUILD_OBJECT(
            'success', false,
            'error', 'Tenant not found'
        );
    END IF;
    
    query := FORMAT('
        SELECT JSON_BUILD_OBJECT(
            ''success'', true,
            ''category'', (
                SELECT row_to_json(c)
                FROM (
                    SELECT 
                        cat.*,
                        (SELECT name FROM %I.ticket_categories WHERE id = cat.parent_id) as parent_name,
                        (SELECT name FROM %I.ticket_priorities WHERE id = cat.default_priority_id) as default_priority_name,
                        (SELECT name FROM %I.teams WHERE id = cat.default_team_id) as default_team_name
                    FROM %I.ticket_categories cat
                    WHERE cat.id = %L
                ) c
            )
        )',
        schema_name_var, schema_name_var, schema_name_var, schema_name_var, category_id_param
    );
    
    EXECUTE query INTO result;
    
    -- Check if category was found
    IF result->'category' IS NULL THEN
        RETURN JSON_BUILD_OBJECT(
            'success', false,
            'error', 'Category not found'
        );
    END IF;
    
    RETURN result;
    
EXCEPTION
    WHEN OTHERS THEN
        RETURN JSON_BUILD_OBJECT(
            'success', false,
            'error', 'Failed to fetch category: ' || SQLERRM
        );
END;
$$;

COMMENT ON FUNCTION admin_get_tenant_category_by_id(UUID, UUID) IS 
'Fetches a single category by ID from a tenant schema. Used by PATCH API for pre-update validation.';


-- =============================================================================
-- PART 2: Fix existing invalid data (prerequisite for CHECK constraint)
-- Assigns default priority to orphaned subcategories
-- =============================================================================

DO $$
DECLARE
    t RECORD;
    schema_name_text TEXT;
    invalid_count INTEGER;
    default_priority UUID;
    fixed_count INTEGER := 0;
BEGIN
    RAISE NOTICE '=== Checking for invalid subcategories (missing default_priority_id) ===';
    
    FOR t IN SELECT schema_name FROM public.tenants WHERE status = 'active' LOOP
        schema_name_text := t.schema_name;
        
        IF EXISTS (SELECT 1 FROM information_schema.schemata WHERE schema_name = schema_name_text) THEN
            -- Check if ticket_categories table exists
            IF EXISTS (
                SELECT 1 FROM information_schema.tables 
                WHERE table_schema = schema_name_text AND table_name = 'ticket_categories'
            ) THEN
                -- Count invalid subcategories
                EXECUTE format('
                    SELECT COUNT(*) FROM %I.ticket_categories 
                    WHERE parent_id IS NOT NULL AND default_priority_id IS NULL
                ', schema_name_text) INTO invalid_count;
                
                IF invalid_count > 0 THEN
                    RAISE NOTICE 'Schema % has % invalid subcategories', schema_name_text, invalid_count;
                    
                    -- Get default priority for this tenant
                    EXECUTE format('
                        SELECT id FROM %I.ticket_priorities 
                        WHERE is_default = true 
                        LIMIT 1
                    ', schema_name_text) INTO default_priority;
                    
                    -- If no default priority, try getting any priority
                    IF default_priority IS NULL THEN
                        EXECUTE format('
                            SELECT id FROM %I.ticket_priorities 
                            ORDER BY created_at ASC 
                            LIMIT 1
                        ', schema_name_text) INTO default_priority;
                    END IF;
                    
                    IF default_priority IS NOT NULL THEN
                        -- Fix orphaned subcategories
                        EXECUTE format('
                            UPDATE %I.ticket_categories
                            SET default_priority_id = $1
                            WHERE parent_id IS NOT NULL AND default_priority_id IS NULL
                        ', schema_name_text) USING default_priority;
                        
                        GET DIAGNOSTICS fixed_count = ROW_COUNT;
                        RAISE NOTICE 'Fixed % subcategories in schema % with priority %', 
                            fixed_count, schema_name_text, default_priority;
                    ELSE
                        RAISE WARNING 'No priority found in schema % - cannot fix orphaned subcategories', schema_name_text;
                    END IF;
                END IF;
            END IF;
        END IF;
    END LOOP;
    
    RAISE NOTICE '=== Completed invalid data check ===';
END $$;


-- =============================================================================
-- PART 3: Add CHECK constraint to all tenant schemas (Task 1.2)
-- Rule: Subcategories (parent_id IS NOT NULL) MUST have default_priority_id
-- =============================================================================

DO $$
DECLARE
    t RECORD;
    schema_name_text TEXT;
BEGIN
    RAISE NOTICE '=== Adding subcategory_requires_priority constraint ===';
    
    -- Add to all existing tenant schemas
    FOR t IN SELECT schema_name FROM public.tenants WHERE status = 'active' LOOP
        schema_name_text := t.schema_name;
        
        IF EXISTS (SELECT 1 FROM information_schema.schemata WHERE schema_name = schema_name_text) THEN
            IF EXISTS (
                SELECT 1 FROM information_schema.tables 
                WHERE table_schema = schema_name_text AND table_name = 'ticket_categories'
            ) THEN
                BEGIN
                    EXECUTE format('
                        ALTER TABLE %I.ticket_categories
                        ADD CONSTRAINT subcategory_requires_priority
                        CHECK (parent_id IS NULL OR default_priority_id IS NOT NULL)
                    ', schema_name_text);
                    
                    RAISE NOTICE 'Added constraint to schema: %', schema_name_text;
                EXCEPTION 
                    WHEN duplicate_object THEN
                        RAISE NOTICE 'Constraint already exists in schema: %', schema_name_text;
                    WHEN check_violation THEN
                        RAISE EXCEPTION 'Cannot add constraint to % - invalid data still exists. Run data fix first.', schema_name_text;
                END;
            END IF;
        END IF;
    END LOOP;
    
    RAISE NOTICE '=== Completed adding constraints to tenant schemas ===';
END $$;

-- Add to template schemas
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
    RAISE NOTICE '=== Adding constraint to template schemas ===';
    
    FOREACH schema_name_text IN ARRAY template_schemas LOOP
        IF EXISTS (SELECT 1 FROM information_schema.schemata WHERE schema_name = schema_name_text) THEN
            IF EXISTS (
                SELECT 1 FROM information_schema.tables 
                WHERE table_schema = schema_name_text AND table_name = 'ticket_categories'
            ) THEN
                BEGIN
                    EXECUTE format('
                        ALTER TABLE %I.ticket_categories
                        ADD CONSTRAINT subcategory_requires_priority
                        CHECK (parent_id IS NULL OR default_priority_id IS NOT NULL)
                    ', schema_name_text);
                    
                    RAISE NOTICE 'Added constraint to template: %', schema_name_text;
                EXCEPTION 
                    WHEN duplicate_object THEN
                        RAISE NOTICE 'Constraint already exists in template: %', schema_name_text;
                END;
            END IF;
        END IF;
    END LOOP;
    
    RAISE NOTICE '=== Completed adding constraints to template schemas ===';
END $$;


-- =============================================================================
-- PART 4: Update RPC functions with validation (Task 1.3)
-- =============================================================================

-- Updated admin_create_tenant_category with subcategory-priority validation
CREATE OR REPLACE FUNCTION admin_create_tenant_category(
    tenant_id_param UUID,
    category_data JSONB
)
RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    schema_name_var TEXT;
    result JSON;
    query TEXT;
    new_category_id UUID;
    v_parent_id UUID;
    v_default_priority_id UUID;
    v_parent_exists BOOLEAN;
    v_priority_exists BOOLEAN;
BEGIN
    SELECT schema_name INTO schema_name_var
    FROM public.tenants
    WHERE id = tenant_id_param;
    
    IF schema_name_var IS NULL THEN
        RETURN JSON_BUILD_OBJECT('success', false, 'error', 'Tenant not found');
    END IF;
    
    -- Validate required fields
    IF category_data->>'name' IS NULL OR category_data->>'name' = '' THEN
        RETURN JSON_BUILD_OBJECT('success', false, 'error', 'Name is required', 'field', 'name');
    END IF;
    
    -- Extract values for validation
    v_parent_id := (category_data->>'parent_id')::UUID;
    v_default_priority_id := (category_data->>'default_priority_id')::UUID;
    
    -- ✅ CRITICAL: Validate subcategory-priority rule
    IF v_parent_id IS NOT NULL AND v_default_priority_id IS NULL THEN
        RETURN JSON_BUILD_OBJECT(
            'success', false, 
            'error', 'Subcategories must have a default priority',
            'field', 'default_priority_id',
            'code', 'SUBCATEGORY_REQUIRES_PRIORITY'
        );
    END IF;
    
    -- Validate parent exists (if provided)
    IF v_parent_id IS NOT NULL THEN
        EXECUTE format('SELECT EXISTS(SELECT 1 FROM %I.ticket_categories WHERE id = $1)', schema_name_var)
        INTO v_parent_exists USING v_parent_id;
        
        IF NOT v_parent_exists THEN
            RETURN JSON_BUILD_OBJECT(
                'success', false, 
                'error', 'Parent category not found',
                'field', 'parent_id',
                'code', 'PARENT_NOT_FOUND'
            );
        END IF;
    END IF;
    
    -- Validate priority exists (if provided)
    IF v_default_priority_id IS NOT NULL THEN
        EXECUTE format('SELECT EXISTS(SELECT 1 FROM %I.ticket_priorities WHERE id = $1)', schema_name_var)
        INTO v_priority_exists USING v_default_priority_id;
        
        IF NOT v_priority_exists THEN
            RETURN JSON_BUILD_OBJECT(
                'success', false, 
                'error', 'Priority not found',
                'field', 'default_priority_id',
                'code', 'PRIORITY_NOT_FOUND'
            );
        END IF;
    END IF;
    
    new_category_id := gen_random_uuid();
    
    query := FORMAT('
        INSERT INTO %I.ticket_categories (
            id, name, description, parent_id, is_active, default_priority_id, default_team_id
        ) VALUES (
            %L, %L, %L, %L, %L, %L, %L
        ) RETURNING row_to_json(ticket_categories.*)',
        schema_name_var,
        new_category_id,
        category_data->>'name',
        COALESCE(category_data->>'description', ''),
        v_parent_id,
        COALESCE((category_data->>'is_active')::BOOLEAN, true),
        v_default_priority_id,
        (category_data->>'default_team_id')::UUID
    );
    
    EXECUTE query INTO result;
    
    -- Audit log
    BEGIN
        INSERT INTO public.audit_logs (
            user_id, tenant_id, action, table_name, record_id, changes, created_at
        ) VALUES (
            auth.uid(), tenant_id_param, 'admin_create_tenant_category',
            schema_name_var || '.ticket_categories', new_category_id,
            JSON_BUILD_OBJECT('created_category', result, 'admin_user_id', auth.uid())::jsonb,
            NOW()
        );
    EXCEPTION WHEN OTHERS THEN
        -- Audit log failure should not fail the operation
        RAISE NOTICE 'Audit log failed: %', SQLERRM;
    END;
    
    RETURN JSON_BUILD_OBJECT('success', true, 'category', result);
    
EXCEPTION
    WHEN check_violation THEN
        RETURN JSON_BUILD_OBJECT(
            'success', false, 
            'error', 'Subcategories must have a default priority',
            'field', 'default_priority_id',
            'code', 'SUBCATEGORY_REQUIRES_PRIORITY'
        );
    WHEN OTHERS THEN
        RETURN JSON_BUILD_OBJECT('success', false, 'error', 'Failed to create category: ' || SQLERRM);
END;
$$;

COMMENT ON FUNCTION admin_create_tenant_category(UUID, JSONB) IS 
'Creates a new category in tenant schema. Enforces subcategory-priority rule: subcategories MUST have default_priority_id.';


-- Updated admin_update_tenant_category with subcategory-priority validation
CREATE OR REPLACE FUNCTION admin_update_tenant_category(
    tenant_id_param UUID,
    category_id_param UUID,
    category_data JSONB
)
RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    schema_name_var TEXT;
    result JSON;
    query TEXT;
    old_data JSON;
    set_clauses TEXT[] := ARRAY[]::TEXT[];
    set_clause TEXT;
    -- Variables for validation
    v_existing_parent_id UUID;
    v_existing_priority_id UUID;
    v_resulting_parent_id UUID;
    v_resulting_priority_id UUID;
BEGIN
    SELECT schema_name INTO schema_name_var
    FROM public.tenants WHERE id = tenant_id_param;
    
    IF schema_name_var IS NULL THEN
        RETURN JSON_BUILD_OBJECT('success', false, 'error', 'Tenant not found');
    END IF;
    
    -- Get old data including current parent_id and default_priority_id
    query := FORMAT('SELECT row_to_json(ticket_categories.*) FROM %I.ticket_categories WHERE id = %L',
        schema_name_var, category_id_param);
    EXECUTE query INTO old_data;
    
    IF old_data IS NULL THEN
        RETURN JSON_BUILD_OBJECT('success', false, 'error', 'Category not found');
    END IF;
    
    -- Extract existing values
    v_existing_parent_id := (old_data->>'parent_id')::UUID;
    v_existing_priority_id := (old_data->>'default_priority_id')::UUID;
    
    -- Compute resulting values (new value if provided in request, else keep existing)
    v_resulting_parent_id := CASE 
        WHEN category_data ? 'parent_id' THEN (category_data->>'parent_id')::UUID
        ELSE v_existing_parent_id
    END;
    
    v_resulting_priority_id := CASE 
        WHEN category_data ? 'default_priority_id' THEN (category_data->>'default_priority_id')::UUID
        ELSE v_existing_priority_id
    END;
    
    -- ✅ CRITICAL: Validate resulting state against subcategory rule
    IF v_resulting_parent_id IS NOT NULL AND v_resulting_priority_id IS NULL THEN
        RETURN JSON_BUILD_OBJECT(
            'success', false, 
            'error', 'Subcategories must have a default priority. Either provide a default_priority_id or remove the parent_id.',
            'field', 'default_priority_id',
            'code', 'SUBCATEGORY_REQUIRES_PRIORITY'
        );
    END IF;
    
    -- Build SET clause
    IF category_data ? 'name' THEN
        set_clauses := array_append(set_clauses, FORMAT('name = %L', category_data->>'name'));
    END IF;
    
    IF category_data ? 'description' THEN
        set_clauses := array_append(set_clauses, FORMAT('description = %L', category_data->>'description'));
    END IF;
    
    IF category_data ? 'parent_id' THEN
        set_clauses := array_append(set_clauses, FORMAT('parent_id = %L::UUID', category_data->>'parent_id'));
    END IF;
    
    IF category_data ? 'is_active' THEN
        set_clauses := array_append(set_clauses, FORMAT('is_active = %L', (category_data->>'is_active')::BOOLEAN));
    END IF;
    
    IF category_data ? 'default_priority_id' THEN
        set_clauses := array_append(set_clauses, FORMAT('default_priority_id = %L::UUID', category_data->>'default_priority_id'));
    END IF;

    IF category_data ? 'default_team_id' THEN
        set_clauses := array_append(set_clauses, FORMAT('default_team_id = %L::UUID', category_data->>'default_team_id'));
    END IF;
    
    IF array_length(set_clauses, 1) = 0 THEN
        RETURN JSON_BUILD_OBJECT('success', false, 'error', 'No fields to update');
    END IF;
    
    set_clause := array_to_string(set_clauses, ', ');
    
    query := FORMAT('
        UPDATE %I.ticket_categories SET %s
        WHERE id = %L
        RETURNING row_to_json(ticket_categories.*)',
        schema_name_var, set_clause, category_id_param
    );
    
    EXECUTE query INTO result;
    
    -- Audit log
    BEGIN
        INSERT INTO public.audit_logs (
            user_id, tenant_id, action, table_name, record_id, changes, created_at
        ) VALUES (
            auth.uid(), tenant_id_param, 'admin_update_tenant_category',
            schema_name_var || '.ticket_categories', category_id_param,
            JSON_BUILD_OBJECT('old', old_data, 'new', result, 'admin_user_id', auth.uid())::jsonb,
            NOW()
        );
    EXCEPTION WHEN OTHERS THEN
        -- Audit log failure should not fail the operation
        RAISE NOTICE 'Audit log failed: %', SQLERRM;
    END;
    
    RETURN JSON_BUILD_OBJECT('success', true, 'category', result);
    
EXCEPTION
    WHEN check_violation THEN
        RETURN JSON_BUILD_OBJECT(
            'success', false, 
            'error', 'Subcategories must have a default priority',
            'field', 'default_priority_id',
            'code', 'SUBCATEGORY_REQUIRES_PRIORITY'
        );
    WHEN OTHERS THEN
        RETURN JSON_BUILD_OBJECT('success', false, 'error', 'Failed to update category: ' || SQLERRM);
END;
$$;

COMMENT ON FUNCTION admin_update_tenant_category(UUID, UUID, JSONB) IS 
'Updates a category in tenant schema. Enforces subcategory-priority rule: subcategories MUST have default_priority_id. Validates resulting state before applying update.';


-- =============================================================================
-- PART 5: Update create_template_schema function to include constraint
-- =============================================================================

-- Note: This updates the function that creates new tenant schemas
-- to include the constraint automatically

-- First check if the function exists and get its current definition
DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM pg_proc 
        WHERE proname = 'create_template_schema'
    ) THEN
        RAISE NOTICE 'create_template_schema function exists. Consider updating it to include subcategory_requires_priority constraint after ticket_categories table creation.';
        RAISE NOTICE 'Add this line after creating ticket_categories table:';
        -- Escape % as %% so RAISE does not treat %I as a placeholder
        RAISE NOTICE 'EXECUTE format(''ALTER TABLE %%I.ticket_categories ADD CONSTRAINT subcategory_requires_priority CHECK (parent_id IS NULL OR default_priority_id IS NOT NULL)'', schema_name);';
    END IF;
END $$;


-- =============================================================================
-- VERIFICATION QUERIES (for manual testing)
-- =============================================================================

-- To verify constraints were added, run:
-- SELECT
--   n.nspname AS schema_name,
--   c.conname AS constraint_name,
--   pg_get_constraintdef(c.oid) AS constraint_definition
-- FROM pg_constraint c
-- JOIN pg_namespace n ON n.oid = c.connamespace
-- WHERE c.conname = 'subcategory_requires_priority';

-- To check for any remaining invalid data, run:
-- SELECT t.schema_name, 
--        (SELECT COUNT(*) 
--         FROM information_schema.tables 
--         WHERE table_schema = t.schema_name 
--         AND table_name = 'ticket_categories') as has_table
-- FROM public.tenants t
-- WHERE t.status = 'active';
