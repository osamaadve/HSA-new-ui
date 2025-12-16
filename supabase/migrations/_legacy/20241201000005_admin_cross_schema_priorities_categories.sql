-- =====================================================
-- ADMIN CROSS-SCHEMA PRIORITIES & CATEGORIES MANAGEMENT
-- =====================================================
-- Allow system admins to manage priorities and categories in tenant schemas
-- Phase 1.4: Priorities & Categories CRUD operations
-- =====================================================

-- =====================================================
-- Function: admin_get_tenant_priorities
-- Description: Get all priorities from tenant's isolated schema
-- =====================================================
CREATE OR REPLACE FUNCTION admin_get_tenant_priorities(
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
            ''priorities'', COALESCE((
                SELECT JSON_AGG(row_to_json(p))
                FROM (
                    SELECT *
                    FROM %I.ticket_priorities
                    ORDER BY level ASC
                ) p
            ), ''[]''::json)
        )',
        schema_name_var
    );
    
    EXECUTE query INTO result;
    RETURN result;
    
EXCEPTION
    WHEN OTHERS THEN
        RETURN JSON_BUILD_OBJECT(
            'success', false,
            'error', 'Failed to query priorities: ' || SQLERRM
        );
END;
$$;

GRANT EXECUTE ON FUNCTION admin_get_tenant_priorities TO authenticated;
COMMENT ON FUNCTION admin_get_tenant_priorities IS 'System admin: Get all priorities from tenant schema';

-- =====================================================
-- Function: admin_create_tenant_priority
-- Description: Create a new priority in tenant's isolated schema
-- =====================================================
CREATE OR REPLACE FUNCTION admin_create_tenant_priority(
    tenant_id_param UUID,
    priority_data JSONB
)
RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    schema_name_var TEXT;
    result JSON;
    query TEXT;
    new_priority_id UUID;
BEGIN
    SELECT schema_name INTO schema_name_var
    FROM public.tenants
    WHERE id = tenant_id_param;
    
    IF schema_name_var IS NULL THEN
        RETURN JSON_BUILD_OBJECT('success', false, 'error', 'Tenant not found');
    END IF;
    
    -- Validate required fields
    IF priority_data->>'name' IS NULL OR priority_data->>'name' = '' THEN
        RETURN JSON_BUILD_OBJECT('success', false, 'error', 'Name is required');
    END IF;
    
    IF priority_data->>'level' IS NULL THEN
        RETURN JSON_BUILD_OBJECT('success', false, 'error', 'Level is required');
    END IF;
    
    IF priority_data->>'response_time_hours' IS NULL THEN
        RETURN JSON_BUILD_OBJECT('success', false, 'error', 'Response time hours is required');
    END IF;
    
    new_priority_id := gen_random_uuid();
    
    query := FORMAT('
        INSERT INTO %I.ticket_priorities (
            id, name, level, color, response_time_hours, is_default
        ) VALUES (
            %L, %L, %L, %L, %L, %L
        ) RETURNING row_to_json(ticket_priorities.*)',
        schema_name_var,
        new_priority_id,
        priority_data->>'name',
        (priority_data->>'level')::INTEGER,
        COALESCE(priority_data->>'color', '#808080'),
        (priority_data->>'response_time_hours')::INTEGER,
        COALESCE((priority_data->>'is_default')::BOOLEAN, false)
    );
    
    EXECUTE query INTO result;
    
    -- Audit log
    INSERT INTO public.audit_logs (
        user_id, tenant_id, action, table_name, record_id, changes, created_at
    ) VALUES (
        auth.uid(), tenant_id_param, 'admin_create_tenant_priority',
        schema_name_var || '.ticket_priorities', new_priority_id,
        JSON_BUILD_OBJECT('created_priority', result, 'admin_user_id', auth.uid())::jsonb,
        NOW()
    );
    
    RETURN JSON_BUILD_OBJECT('success', true, 'priority', result);
    
EXCEPTION
    WHEN unique_violation THEN
        RETURN JSON_BUILD_OBJECT('success', false, 'error', 'Priority name or level already exists');
    WHEN OTHERS THEN
        RETURN JSON_BUILD_OBJECT('success', false, 'error', 'Failed to create priority: ' || SQLERRM);
END;
$$;

GRANT EXECUTE ON FUNCTION admin_create_tenant_priority TO authenticated;
COMMENT ON FUNCTION admin_create_tenant_priority IS 'System admin: Create priority in tenant schema';

-- =====================================================
-- Function: admin_update_tenant_priority
-- Description: Update priority in tenant's isolated schema
-- =====================================================
CREATE OR REPLACE FUNCTION admin_update_tenant_priority(
    tenant_id_param UUID,
    priority_id_param UUID,
    priority_data JSONB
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
    query := FORMAT('SELECT row_to_json(ticket_priorities.*) FROM %I.ticket_priorities WHERE id = %L',
        schema_name_var, priority_id_param);
    EXECUTE query INTO old_data;
    
    IF old_data IS NULL THEN
        RETURN JSON_BUILD_OBJECT('success', false, 'error', 'Priority not found');
    END IF;
    
    -- Build SET clause
    IF priority_data ? 'name' THEN
        set_clauses := array_append(set_clauses, FORMAT('name = %L', priority_data->>'name'));
    END IF;
    
    IF priority_data ? 'level' THEN
        set_clauses := array_append(set_clauses, FORMAT('level = %L', (priority_data->>'level')::INTEGER));
    END IF;
    
    IF priority_data ? 'color' THEN
        set_clauses := array_append(set_clauses, FORMAT('color = %L', priority_data->>'color'));
    END IF;
    
    IF priority_data ? 'response_time_hours' THEN
        set_clauses := array_append(set_clauses, FORMAT('response_time_hours = %L', (priority_data->>'response_time_hours')::INTEGER));
    END IF;
    
    IF priority_data ? 'is_default' THEN
        set_clauses := array_append(set_clauses, FORMAT('is_default = %L', (priority_data->>'is_default')::BOOLEAN));
    END IF;
    
    IF array_length(set_clauses, 1) = 0 THEN
        RETURN JSON_BUILD_OBJECT('success', false, 'error', 'No fields to update');
    END IF;
    
    set_clause := array_to_string(set_clauses, ', ');
    
    query := FORMAT('
        UPDATE %I.ticket_priorities SET %s
        WHERE id = %L
        RETURNING row_to_json(ticket_priorities.*)',
        schema_name_var, set_clause, priority_id_param
    );
    
    EXECUTE query INTO result;
    
    -- Audit log
    INSERT INTO public.audit_logs (
        user_id, tenant_id, action, table_name, record_id, changes, created_at
    ) VALUES (
        auth.uid(), tenant_id_param, 'admin_update_tenant_priority',
        schema_name_var || '.ticket_priorities', priority_id_param,
        JSON_BUILD_OBJECT('old', old_data, 'new', result, 'admin_user_id', auth.uid())::jsonb,
        NOW()
    );
    
    RETURN JSON_BUILD_OBJECT('success', true, 'priority', result);
    
EXCEPTION
    WHEN unique_violation THEN
        RETURN JSON_BUILD_OBJECT('success', false, 'error', 'Priority name or level already exists');
    WHEN OTHERS THEN
        RETURN JSON_BUILD_OBJECT('success', false, 'error', 'Failed to update priority: ' || SQLERRM);
END;
$$;

GRANT EXECUTE ON FUNCTION admin_update_tenant_priority TO authenticated;
COMMENT ON FUNCTION admin_update_tenant_priority IS 'System admin: Update priority in tenant schema';

-- =====================================================
-- Function: admin_delete_tenant_priority
-- Description: Delete priority from tenant's isolated schema
-- =====================================================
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
    query TEXT;
    old_data JSON;
    ticket_count INTEGER;
BEGIN
    SELECT schema_name INTO schema_name_var
    FROM public.tenants WHERE id = tenant_id_param;
    
    IF schema_name_var IS NULL THEN
        RETURN JSON_BUILD_OBJECT('success', false, 'error', 'Tenant not found');
    END IF;
    
    -- Check if priority is in use
    query := FORMAT('SELECT COUNT(*) FROM %I.tickets WHERE priority_id = %L',
        schema_name_var, priority_id_param);
    EXECUTE query INTO ticket_count;
    
    IF ticket_count > 0 THEN
        RETURN JSON_BUILD_OBJECT(
            'success', false,
            'error', FORMAT('Cannot delete priority: %s tickets are using it', ticket_count)
        );
    END IF;
    
    -- Get data for audit
    query := FORMAT('SELECT row_to_json(ticket_priorities.*) FROM %I.ticket_priorities WHERE id = %L',
        schema_name_var, priority_id_param);
    EXECUTE query INTO old_data;
    
    IF old_data IS NULL THEN
        RETURN JSON_BUILD_OBJECT('success', false, 'error', 'Priority not found');
    END IF;
    
    -- Delete
    query := FORMAT('DELETE FROM %I.ticket_priorities WHERE id = %L',
        schema_name_var, priority_id_param);
    EXECUTE query;
    
    -- Audit log
    INSERT INTO public.audit_logs (
        user_id, tenant_id, action, table_name, record_id, changes, created_at
    ) VALUES (
        auth.uid(), tenant_id_param, 'admin_delete_tenant_priority',
        schema_name_var || '.ticket_priorities', priority_id_param,
        JSON_BUILD_OBJECT('deleted_priority', old_data, 'admin_user_id', auth.uid())::jsonb,
        NOW()
    );
    
    RETURN JSON_BUILD_OBJECT('success', true, 'message', 'Priority deleted successfully');
    
EXCEPTION
    WHEN OTHERS THEN
        RETURN JSON_BUILD_OBJECT('success', false, 'error', 'Failed to delete priority: ' || SQLERRM);
END;
$$;

GRANT EXECUTE ON FUNCTION admin_delete_tenant_priority TO authenticated;
COMMENT ON FUNCTION admin_delete_tenant_priority IS 'System admin: Delete priority from tenant schema';

-- =====================================================
-- Function: admin_get_tenant_categories
-- Description: Get all categories from tenant's isolated schema
-- =====================================================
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
                        (SELECT COUNT(*) FROM %I.tickets WHERE category_id = cat.id) as ticket_count
                    FROM %I.ticket_categories cat
                    ORDER BY name ASC
                ) c
            ), ''[]''::json)
        )',
        schema_name_var, schema_name_var, schema_name_var, schema_name_var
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

GRANT EXECUTE ON FUNCTION admin_get_tenant_categories TO authenticated;
COMMENT ON FUNCTION admin_get_tenant_categories IS 'System admin: Get all categories from tenant schema with counts';

-- =====================================================
-- Function: admin_create_tenant_category
-- Description: Create a new category in tenant's isolated schema
-- =====================================================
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
            id, name, description, parent_id, is_active
        ) VALUES (
            %L, %L, %L, %L, %L
        ) RETURNING row_to_json(ticket_categories.*)',
        schema_name_var,
        new_category_id,
        category_data->>'name',
        COALESCE(category_data->>'description', ''),
        (category_data->>'parent_id')::UUID,
        COALESCE((category_data->>'is_active')::BOOLEAN, true)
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

GRANT EXECUTE ON FUNCTION admin_create_tenant_category TO authenticated;
COMMENT ON FUNCTION admin_create_tenant_category IS 'System admin: Create category in tenant schema';

-- =====================================================
-- Function: admin_update_tenant_category
-- Description: Update category in tenant's isolated schema
-- =====================================================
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

GRANT EXECUTE ON FUNCTION admin_update_tenant_category TO authenticated;
COMMENT ON FUNCTION admin_update_tenant_category IS 'System admin: Update category in tenant schema';

-- =====================================================
-- Function: admin_delete_tenant_category
-- Description: Delete category from tenant's isolated schema
-- =====================================================
CREATE OR REPLACE FUNCTION admin_delete_tenant_category(
    tenant_id_param UUID,
    category_id_param UUID
)
RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    schema_name_var TEXT;
    query TEXT;
    old_data JSON;
    ticket_count INTEGER;
    child_count INTEGER;
BEGIN
    SELECT schema_name INTO schema_name_var
    FROM public.tenants WHERE id = tenant_id_param;
    
    IF schema_name_var IS NULL THEN
        RETURN JSON_BUILD_OBJECT('success', false, 'error', 'Tenant not found');
    END IF;
    
    -- Check if category has children
    query := FORMAT('SELECT COUNT(*) FROM %I.ticket_categories WHERE parent_id = %L',
        schema_name_var, category_id_param);
    EXECUTE query INTO child_count;
    
    IF child_count > 0 THEN
        RETURN JSON_BUILD_OBJECT(
            'success', false,
            'error', FORMAT('Cannot delete category: %s subcategories exist', child_count)
        );
    END IF;
    
    -- Check if category is in use by tickets
    query := FORMAT('SELECT COUNT(*) FROM %I.tickets WHERE category_id = %L',
        schema_name_var, category_id_param);
    EXECUTE query INTO ticket_count;
    
    IF ticket_count > 0 THEN
        RETURN JSON_BUILD_OBJECT(
            'success', false,
            'error', FORMAT('Cannot delete category: %s tickets are using it', ticket_count)
        );
    END IF;
    
    -- Get data for audit
    query := FORMAT('SELECT row_to_json(ticket_categories.*) FROM %I.ticket_categories WHERE id = %L',
        schema_name_var, category_id_param);
    EXECUTE query INTO old_data;
    
    IF old_data IS NULL THEN
        RETURN JSON_BUILD_OBJECT('success', false, 'error', 'Category not found');
    END IF;
    
    -- Delete
    query := FORMAT('DELETE FROM %I.ticket_categories WHERE id = %L',
        schema_name_var, category_id_param);
    EXECUTE query;
    
    -- Audit log
    INSERT INTO public.audit_logs (
        user_id, tenant_id, action, table_name, record_id, changes, created_at
    ) VALUES (
        auth.uid(), tenant_id_param, 'admin_delete_tenant_category',
        schema_name_var || '.ticket_categories', category_id_param,
        JSON_BUILD_OBJECT('deleted_category', old_data, 'admin_user_id', auth.uid())::jsonb,
        NOW()
    );
    
    RETURN JSON_BUILD_OBJECT('success', true, 'message', 'Category deleted successfully');
    
EXCEPTION
    WHEN OTHERS THEN
        RETURN JSON_BUILD_OBJECT('success', false, 'error', 'Failed to delete category: ' || SQLERRM);
END;
$$;

GRANT EXECUTE ON FUNCTION admin_delete_tenant_category TO authenticated;
COMMENT ON FUNCTION admin_delete_tenant_category IS 'System admin: Delete category from tenant schema';
