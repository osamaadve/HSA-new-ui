-- =====================================================
-- TEMPLATE CRUD FUNCTIONS
-- =====================================================
-- This migration adds functions for managing templates
-- including listing, creating, updating, and deleting.
-- =====================================================

-- =====================================================
-- FUNCTION: List Templates
-- =====================================================

CREATE OR REPLACE FUNCTION list_templates(
    include_inactive BOOLEAN DEFAULT false
) RETURNS JSON AS $$
DECLARE
    templates_result JSON;
BEGIN
    SELECT JSON_AGG(
        JSON_BUILD_OBJECT(
            'id', t.id,
            'name', t.name,
            'slug', t.slug,
            'schema_name', t.schema_name,
            'description', t.description,
            'industry', t.industry,
            'icon', t.icon,
            'is_default', t.is_default,
            'is_active', t.is_active,
            'seed_data_tables', t.seed_data_tables,
            'metadata', t.metadata,
            'created_at', t.created_at,
            'updated_at', t.updated_at,
            'tenant_count', COALESCE(tc.count, 0)
        ) ORDER BY t.is_default DESC, t.name ASC
    ) INTO templates_result
    FROM public.tenant_templates t
    LEFT JOIN (
        SELECT template_id, COUNT(*) as count
        FROM public.tenants
        WHERE template_id IS NOT NULL
        GROUP BY template_id
    ) tc ON tc.template_id = t.id
    WHERE include_inactive = true OR t.is_active = true;
    
    RETURN COALESCE(templates_result, '[]'::JSON);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

COMMENT ON FUNCTION list_templates IS 'List all templates with optional inactive filter';

-- =====================================================
-- FUNCTION: Get Template by ID
-- =====================================================

CREATE OR REPLACE FUNCTION get_template(
    template_id_param UUID
) RETURNS JSON AS $$
DECLARE
    template_result JSON;
    tenant_count INTEGER;
    schema_exists BOOLEAN;
BEGIN
    -- Check if template exists
    IF NOT EXISTS (SELECT 1 FROM public.tenant_templates WHERE id = template_id_param) THEN
        RETURN JSON_BUILD_OBJECT(
            'success', false,
            'error', 'Template not found'
        );
    END IF;
    
    -- Get tenant count
    SELECT COUNT(*) INTO tenant_count
    FROM public.tenants
    WHERE template_id = template_id_param;
    
    -- Check if schema exists
    SELECT check_schema_exists(schema_name) INTO schema_exists
    FROM public.tenant_templates
    WHERE id = template_id_param;
    
    -- Build result
    SELECT JSON_BUILD_OBJECT(
        'success', true,
        'template', JSON_BUILD_OBJECT(
            'id', t.id,
            'name', t.name,
            'slug', t.slug,
            'schema_name', t.schema_name,
            'description', t.description,
            'industry', t.industry,
            'icon', t.icon,
            'is_default', t.is_default,
            'is_active', t.is_active,
            'seed_data_tables', t.seed_data_tables,
            'metadata', t.metadata,
            'created_at', t.created_at,
            'updated_at', t.updated_at
        ),
        'stats', JSON_BUILD_OBJECT(
            'tenant_count', tenant_count,
            'schema_exists', schema_exists
        )
    ) INTO template_result
    FROM public.tenant_templates t
    WHERE t.id = template_id_param;
    
    RETURN template_result;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

COMMENT ON FUNCTION get_template IS 'Get detailed template information by ID';

-- =====================================================
-- FUNCTION: Create Template
-- =====================================================

CREATE OR REPLACE FUNCTION create_template(
    name_param TEXT,
    slug_param TEXT,
    description_param TEXT DEFAULT NULL,
    industry_param TEXT DEFAULT 'general',
    icon_param TEXT DEFAULT 'building-2',
    seed_data_tables_param TEXT[] DEFAULT ARRAY['teams', 'ticket_priorities', 'ticket_categories']::TEXT[],
    metadata_param JSONB DEFAULT '{}'::JSONB,
    base_template_id UUID DEFAULT NULL
) RETURNS JSON AS $$
DECLARE
    new_template_id UUID;
    new_schema_name TEXT;
    base_template RECORD;
    clone_result JSONB;
BEGIN
    -- Validate inputs
    IF name_param IS NULL OR LENGTH(TRIM(name_param)) < 2 THEN
        RETURN JSON_BUILD_OBJECT(
            'success', false,
            'error', 'Template name must be at least 2 characters'
        );
    END IF;
    
    IF slug_param IS NULL OR slug_param !~ '^[a-z0-9-]+$' THEN
        RETURN JSON_BUILD_OBJECT(
            'success', false,
            'error', 'Slug must contain only lowercase letters, numbers, and hyphens'
        );
    END IF;
    
    -- Check if slug already exists
    IF EXISTS (SELECT 1 FROM public.tenant_templates WHERE slug = slug_param) THEN
        RETURN JSON_BUILD_OBJECT(
            'success', false,
            'error', 'Template slug already exists'
        );
    END IF;
    
    -- Generate schema name
    new_schema_name := 'template_' || REPLACE(slug_param, '-', '_');
    
    -- Check if schema name already exists
    IF EXISTS (SELECT 1 FROM public.tenant_templates WHERE schema_name = new_schema_name) THEN
        RETURN JSON_BUILD_OBJECT(
            'success', false,
            'error', 'Schema name already exists'
        );
    END IF;
    
    -- If base template provided, get it and clone the schema
    IF base_template_id IS NOT NULL THEN
        SELECT * INTO base_template
        FROM public.tenant_templates
        WHERE id = base_template_id AND is_active = true;
        
        IF NOT FOUND THEN
            RETURN JSON_BUILD_OBJECT(
                'success', false,
                'error', 'Base template not found or inactive'
            );
        END IF;
        
        -- Clone the base template schema
        clone_result := clone_schema(
            base_template.schema_name,
            new_schema_name,
            true,
            base_template.seed_data_tables
        );
        
        IF NOT (clone_result->>'success')::boolean THEN
            RETURN JSON_BUILD_OBJECT(
                'success', false,
                'error', 'Failed to clone schema: ' || COALESCE(clone_result->>'message', 'Unknown error')
            );
        END IF;
    ELSE
        -- Clone from default 'template' schema
        IF NOT check_schema_exists('template') THEN
            RETURN JSON_BUILD_OBJECT(
                'success', false,
                'error', 'Default template schema does not exist'
            );
        END IF;
        
        clone_result := clone_schema(
            'template',
            new_schema_name,
            true,
            seed_data_tables_param
        );
        
        IF NOT (clone_result->>'success')::boolean THEN
            RETURN JSON_BUILD_OBJECT(
                'success', false,
                'error', 'Failed to clone schema: ' || COALESCE(clone_result->>'message', 'Unknown error')
            );
        END IF;
    END IF;
    
    -- Create template record
    INSERT INTO public.tenant_templates (
        name,
        slug,
        schema_name,
        description,
        industry,
        icon,
        is_default,
        is_active,
        seed_data_tables,
        metadata
    ) VALUES (
        TRIM(name_param),
        LOWER(TRIM(slug_param)),
        new_schema_name,
        description_param,
        COALESCE(industry_param, 'general'),
        COALESCE(icon_param, 'building-2'),
        false,
        true,
        COALESCE(seed_data_tables_param, ARRAY['teams', 'ticket_priorities', 'ticket_categories']::TEXT[]),
        COALESCE(metadata_param, '{}'::JSONB) || jsonb_build_object(
            'created_from', COALESCE(base_template_id::TEXT, 'template'),
            'created_at', NOW()
        )
    ) RETURNING id INTO new_template_id;
    
    RETURN JSON_BUILD_OBJECT(
        'success', true,
        'template_id', new_template_id,
        'schema_name', new_schema_name,
        'message', 'Template created successfully'
    );
    
EXCEPTION WHEN OTHERS THEN
    -- Cleanup schema if it was created
    IF check_schema_exists(new_schema_name) THEN
        EXECUTE format('DROP SCHEMA %I CASCADE', new_schema_name);
    END IF;
    
    RETURN JSON_BUILD_OBJECT(
        'success', false,
        'error', 'Template creation failed: ' || SQLERRM
    );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

COMMENT ON FUNCTION create_template IS 'Create a new template by cloning an existing template or the default schema';

-- =====================================================
-- FUNCTION: Update Template
-- =====================================================

CREATE OR REPLACE FUNCTION update_template(
    template_id_param UUID,
    name_param TEXT DEFAULT NULL,
    description_param TEXT DEFAULT NULL,
    industry_param TEXT DEFAULT NULL,
    icon_param TEXT DEFAULT NULL,
    is_active_param BOOLEAN DEFAULT NULL,
    is_default_param BOOLEAN DEFAULT NULL,
    seed_data_tables_param TEXT[] DEFAULT NULL,
    metadata_param JSONB DEFAULT NULL
) RETURNS JSON AS $$
DECLARE
    updated_template RECORD;
BEGIN
    -- Check if template exists
    IF NOT EXISTS (SELECT 1 FROM public.tenant_templates WHERE id = template_id_param) THEN
        RETURN JSON_BUILD_OBJECT(
            'success', false,
            'error', 'Template not found'
        );
    END IF;
    
    -- Update template
    UPDATE public.tenant_templates
    SET 
        name = COALESCE(name_param, name),
        description = COALESCE(description_param, description),
        industry = COALESCE(industry_param, industry),
        icon = COALESCE(icon_param, icon),
        is_active = COALESCE(is_active_param, is_active),
        is_default = COALESCE(is_default_param, is_default),
        seed_data_tables = COALESCE(seed_data_tables_param, seed_data_tables),
        metadata = COALESCE(metadata_param, metadata),
        updated_at = NOW()
    WHERE id = template_id_param
    RETURNING * INTO updated_template;
    
    RETURN JSON_BUILD_OBJECT(
        'success', true,
        'template', JSON_BUILD_OBJECT(
            'id', updated_template.id,
            'name', updated_template.name,
            'slug', updated_template.slug,
            'schema_name', updated_template.schema_name,
            'description', updated_template.description,
            'industry', updated_template.industry,
            'icon', updated_template.icon,
            'is_default', updated_template.is_default,
            'is_active', updated_template.is_active,
            'updated_at', updated_template.updated_at
        )
    );
    
EXCEPTION WHEN OTHERS THEN
    RETURN JSON_BUILD_OBJECT(
        'success', false,
        'error', 'Update failed: ' || SQLERRM
    );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

COMMENT ON FUNCTION update_template IS 'Update template metadata and settings';

-- =====================================================
-- FUNCTION: Delete Template (Soft Delete)
-- =====================================================

CREATE OR REPLACE FUNCTION delete_template(
    template_id_param UUID,
    force_delete BOOLEAN DEFAULT false
) RETURNS JSON AS $$
DECLARE
    template_record RECORD;
    tenant_count INTEGER;
BEGIN
    -- Get template
    SELECT * INTO template_record
    FROM public.tenant_templates
    WHERE id = template_id_param;
    
    IF NOT FOUND THEN
        RETURN JSON_BUILD_OBJECT(
            'success', false,
            'error', 'Template not found'
        );
    END IF;
    
    -- Cannot delete default template
    IF template_record.is_default THEN
        RETURN JSON_BUILD_OBJECT(
            'success', false,
            'error', 'Cannot delete the default template. Set another template as default first.'
        );
    END IF;
    
    -- Check if tenants are using this template
    SELECT COUNT(*) INTO tenant_count
    FROM public.tenants
    WHERE template_id = template_id_param;
    
    IF tenant_count > 0 AND NOT force_delete THEN
        RETURN JSON_BUILD_OBJECT(
            'success', false,
            'error', format('%s tenants are using this template. Use force_delete to proceed.', tenant_count),
            'tenant_count', tenant_count
        );
    END IF;
    
    -- Soft delete: just mark as inactive
    UPDATE public.tenant_templates
    SET is_active = false,
        updated_at = NOW()
    WHERE id = template_id_param;
    
    RETURN JSON_BUILD_OBJECT(
        'success', true,
        'message', 'Template deactivated successfully',
        'template_id', template_id_param
    );
    
EXCEPTION WHEN OTHERS THEN
    RETURN JSON_BUILD_OBJECT(
        'success', false,
        'error', 'Delete failed: ' || SQLERRM
    );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

COMMENT ON FUNCTION delete_template IS 'Soft delete a template by marking it inactive';

-- =====================================================
-- FUNCTION: Get Template Preview
-- =====================================================

CREATE OR REPLACE FUNCTION get_template_preview(
    template_id_param UUID
) RETURNS JSON AS $$
DECLARE
    template_record RECORD;
    preview_data JSON;
    teams_preview JSON;
    priorities_preview JSON;
    categories_preview JSON;
BEGIN
    -- Get template
    SELECT * INTO template_record
    FROM public.tenant_templates
    WHERE id = template_id_param AND is_active = true;
    
    IF NOT FOUND THEN
        RETURN JSON_BUILD_OBJECT(
            'success', false,
            'error', 'Template not found or inactive'
        );
    END IF;
    
    -- Check if schema exists
    IF NOT check_schema_exists(template_record.schema_name) THEN
        RETURN JSON_BUILD_OBJECT(
            'success', false,
            'error', 'Template schema does not exist'
        );
    END IF;
    
    -- Get teams preview
    EXECUTE format(
        'SELECT COALESCE(JSON_AGG(JSON_BUILD_OBJECT(
            ''id'', id,
            ''name'', name,
            ''description'', description
        ) ORDER BY name), ''[]''::JSON) FROM %I.teams LIMIT 10',
        template_record.schema_name
    ) INTO teams_preview;
    
    -- Get priorities preview
    EXECUTE format(
        'SELECT COALESCE(JSON_AGG(JSON_BUILD_OBJECT(
            ''id'', id,
            ''name'', name,
            ''level'', level,
            ''color'', color,
            ''response_time_hours'', response_time_hours
        ) ORDER BY level), ''[]''::JSON) FROM %I.ticket_priorities',
        template_record.schema_name
    ) INTO priorities_preview;
    
    -- Get categories preview
    EXECUTE format(
        'SELECT COALESCE(JSON_AGG(JSON_BUILD_OBJECT(
            ''id'', id,
            ''name'', name,
            ''description'', description
        ) ORDER BY name), ''[]''::JSON) FROM %I.ticket_categories WHERE parent_id IS NULL LIMIT 10',
        template_record.schema_name
    ) INTO categories_preview;
    
    RETURN JSON_BUILD_OBJECT(
        'success', true,
        'template', JSON_BUILD_OBJECT(
            'id', template_record.id,
            'name', template_record.name,
            'industry', template_record.industry,
            'icon', template_record.icon
        ),
        'preview', JSON_BUILD_OBJECT(
            'teams', teams_preview,
            'priorities', priorities_preview,
            'categories', categories_preview
        )
    );
    
EXCEPTION WHEN OTHERS THEN
    RETURN JSON_BUILD_OBJECT(
        'success', false,
        'error', 'Preview failed: ' || SQLERRM
    );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

COMMENT ON FUNCTION get_template_preview IS 'Get preview of template seed data for UI display';

-- =====================================================
-- GRANT PERMISSIONS
-- =====================================================

GRANT EXECUTE ON FUNCTION list_templates TO authenticated;
GRANT EXECUTE ON FUNCTION list_templates TO service_role;

GRANT EXECUTE ON FUNCTION get_template TO authenticated;
GRANT EXECUTE ON FUNCTION get_template TO service_role;

GRANT EXECUTE ON FUNCTION create_template TO authenticated;
GRANT EXECUTE ON FUNCTION create_template TO service_role;

GRANT EXECUTE ON FUNCTION update_template TO authenticated;
GRANT EXECUTE ON FUNCTION update_template TO service_role;

GRANT EXECUTE ON FUNCTION delete_template TO authenticated;
GRANT EXECUTE ON FUNCTION delete_template TO service_role;

GRANT EXECUTE ON FUNCTION get_template_preview TO authenticated;
GRANT EXECUTE ON FUNCTION get_template_preview TO service_role;

-- =====================================================
-- VERIFICATION
-- =====================================================

DO $$
BEGIN
    RAISE NOTICE '=== Template Functions Created ===';
    
    IF EXISTS (SELECT 1 FROM pg_proc WHERE proname = 'list_templates') THEN
        RAISE NOTICE '✓ list_templates';
    END IF;
    
    IF EXISTS (SELECT 1 FROM pg_proc WHERE proname = 'get_template') THEN
        RAISE NOTICE '✓ get_template';
    END IF;
    
    IF EXISTS (SELECT 1 FROM pg_proc WHERE proname = 'create_template') THEN
        RAISE NOTICE '✓ create_template';
    END IF;
    
    IF EXISTS (SELECT 1 FROM pg_proc WHERE proname = 'update_template') THEN
        RAISE NOTICE '✓ update_template';
    END IF;
    
    IF EXISTS (SELECT 1 FROM pg_proc WHERE proname = 'delete_template') THEN
        RAISE NOTICE '✓ delete_template';
    END IF;
    
    IF EXISTS (SELECT 1 FROM pg_proc WHERE proname = 'get_template_preview') THEN
        RAISE NOTICE '✓ get_template_preview';
    END IF;
END $$;
