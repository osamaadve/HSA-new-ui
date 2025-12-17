-- Add default_priority_id and default_team_id to category tables (template + all tenants)
DO $$
DECLARE
    t RECORD;
    schema_name_text TEXT;
BEGIN
    -- Update template_schema if present
    IF EXISTS (SELECT 1 FROM information_schema.schemata WHERE schema_name = 'template_schema') THEN
        EXECUTE 'ALTER TABLE template_schema.ticket_categories ADD COLUMN IF NOT EXISTS default_priority_id UUID REFERENCES template_schema.ticket_priorities(id) ON DELETE SET NULL';
        EXECUTE 'ALTER TABLE template_schema.ticket_categories ADD COLUMN IF NOT EXISTS default_team_id UUID REFERENCES template_schema.teams(id) ON DELETE SET NULL';
    END IF;

    -- Update all existing tenant schemas, skipping missing ones
    FOR t IN SELECT schema_name FROM public.tenants LOOP
        schema_name_text := t.schema_name;
        IF EXISTS (SELECT 1 FROM information_schema.schemata WHERE schema_name = schema_name_text) THEN
            BEGIN
                EXECUTE FORMAT('ALTER TABLE %I.ticket_categories ADD COLUMN IF NOT EXISTS default_priority_id UUID REFERENCES %I.ticket_priorities(id) ON DELETE SET NULL', schema_name_text, schema_name_text);
            EXCEPTION WHEN undefined_table THEN
                RAISE NOTICE 'Skipping % due to missing ticket_categories table', schema_name_text;
            END;
            BEGIN
                EXECUTE FORMAT('ALTER TABLE %I.ticket_categories ADD COLUMN IF NOT EXISTS default_team_id UUID REFERENCES %I.teams(id) ON DELETE SET NULL', schema_name_text, schema_name_text);
            EXCEPTION WHEN undefined_table THEN
                RAISE NOTICE 'Skipping % due to missing ticket_categories table', schema_name_text;
            END;
        ELSE
            RAISE NOTICE 'Skipping missing schema: %', schema_name_text;
        END IF;
    END LOOP;
END
$$;


-- Update admin_get_tenant_categories to return the new columns (including resolved names)
CREATE OR REPLACE FUNCTION admin_get_tenant_categories(
    tenant_id_param UUID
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
            ''categories'', COALESCE((
                SELECT JSON_AGG(row_to_json(c))
                FROM (
                    SELECT 
                        cat.*,
                        (SELECT name FROM %I.ticket_categories WHERE id = cat.parent_id) as parent_name,
                        (SELECT COUNT(*) FROM %I.ticket_categories WHERE parent_id = cat.id) as child_count,
                        (SELECT COUNT(*) FROM %I.tickets WHERE category_id = cat.id) as ticket_count,
                        (SELECT name FROM %I.ticket_priorities WHERE id = cat.default_priority_id) as default_priority_name,
                        (SELECT name FROM %I.teams WHERE id = cat.default_team_id) as default_team_name
                    FROM %I.ticket_categories cat
                    ORDER BY name ASC
                ) c
            ), ''[]''::json)
        )',
        schema_name_var, schema_name_var, schema_name_var, 
        schema_name_var, schema_name_var, -- For priority/team name lookups
        schema_name_var
    );
    
    EXECUTE query INTO result;
    RETURN result;
    
EXCEPTION
    WHEN OTHERS THEN
        RETURN JSON_BUILD_OBJECT(
            'success', false,
            'error', 'Failed to query categories: ' || SQLERRM
        );
END;
$$;

-- Update admin_create_tenant_category to insert new columns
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
BEGIN
    SELECT schema_name INTO schema_name_var
    FROM public.tenants
    WHERE id = tenant_id_param;
    
    IF schema_name_var IS NULL THEN
        RETURN JSON_BUILD_OBJECT('success', false, 'error', 'Tenant not found');
    END IF;
    
    -- Validate required fields
    IF category_data->>'name' IS NULL OR category_data->>'name' = '' THEN
        RETURN JSON_BUILD_OBJECT('success', false, 'error', 'Name is required');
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
        (category_data->>'parent_id')::UUID,
        COALESCE((category_data->>'is_active')::BOOLEAN, true),
        (category_data->>'default_priority_id')::UUID,
        (category_data->>'default_team_id')::UUID
    );
    
    EXECUTE query INTO result;
    
    -- Audit log
    INSERT INTO public.audit_logs (
        user_id, tenant_id, action, table_name, record_id, changes, created_at
    ) VALUES (
        auth.uid(), tenant_id_param, 'admin_create_tenant_category',
        schema_name_var || '.ticket_categories', new_category_id,
        JSON_BUILD_OBJECT('created_category', result, 'admin_user_id', auth.uid())::jsonb,
        NOW()
    );
    
    RETURN JSON_BUILD_OBJECT('success', true, 'category', result);
    
EXCEPTION
    WHEN OTHERS THEN
        RETURN JSON_BUILD_OBJECT('success', false, 'error', 'Failed to create category: ' || SQLERRM);
END;
$$;

-- Update admin_update_tenant_category to update new columns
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
BEGIN
    SELECT schema_name INTO schema_name_var
    FROM public.tenants WHERE id = tenant_id_param;
    
    IF schema_name_var IS NULL THEN
        RETURN JSON_BUILD_OBJECT('success', false, 'error', 'Tenant not found');
    END IF;
    
    -- Get old data
    query := FORMAT('SELECT row_to_json(ticket_categories.*) FROM %I.ticket_categories WHERE id = %L',
        schema_name_var, category_id_param);
    EXECUTE query INTO old_data;
    
    IF old_data IS NULL THEN
        RETURN JSON_BUILD_OBJECT('success', false, 'error', 'Category not found');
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
    INSERT INTO public.audit_logs (
        user_id, tenant_id, action, table_name, record_id, changes, created_at
    ) VALUES (
        auth.uid(), tenant_id_param, 'admin_update_tenant_category',
        schema_name_var || '.ticket_categories', category_id_param,
        JSON_BUILD_OBJECT('old', old_data, 'new', result, 'admin_user_id', auth.uid())::jsonb,
        NOW()
    );
    
    RETURN JSON_BUILD_OBJECT('success', true, 'category', result);
    
EXCEPTION
    WHEN OTHERS THEN
        RETURN JSON_BUILD_OBJECT('success', false, 'error', 'Failed to update category: ' || SQLERRM);
END;
$$;
