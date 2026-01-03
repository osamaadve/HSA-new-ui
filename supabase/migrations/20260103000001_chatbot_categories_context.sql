-- =====================================================
-- Migration: 20260103000001_chatbot_categories_context.sql
-- Purpose: Add RPC functions for AI chatbot subcategory context
-- =====================================================
-- This migration adds functions to:
-- 1. Get all categories with subcategories in AI-friendly format
-- 2. Get subcategory details by ID for ticket creation
-- =====================================================

-- =====================================================
-- FUNCTION: get_categories_for_ai_context
-- Returns hierarchical categories with descriptions for AI system prompt
-- =====================================================
CREATE OR REPLACE FUNCTION get_categories_for_ai_context(
    p_tenant_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_schema_name TEXT;
    v_result JSONB;
BEGIN
    -- Get tenant schema
    SELECT schema_name INTO v_schema_name
    FROM tenants 
    WHERE id = p_tenant_id AND status = 'active';
    
    IF v_schema_name IS NULL THEN
        RETURN '[]'::jsonb;
    END IF;

    -- Get hierarchical categories with subcategories
    EXECUTE format('
        WITH parent_categories AS (
            SELECT 
                c.id,
                c.name,
                c.description,
                c.is_active
            FROM %I.ticket_categories c
            WHERE c.parent_id IS NULL AND c.is_active = true
            ORDER BY c.name
        ),
        subcategories AS (
            SELECT 
                c.id,
                c.name,
                c.description,
                c.parent_id,
                c.default_priority_id,
                c.default_team_id,
                p.name as priority_name,
                p.level as priority_level,
                t.name as team_name
            FROM %I.ticket_categories c
            LEFT JOIN %I.ticket_priorities p ON c.default_priority_id = p.id
            LEFT JOIN %I.teams t ON c.default_team_id = t.id
            WHERE c.parent_id IS NOT NULL AND c.is_active = true
            ORDER BY c.name
        )
        SELECT COALESCE(
            jsonb_agg(
                jsonb_build_object(
                    ''id'', pc.id,
                    ''name'', pc.name,
                    ''description'', COALESCE(pc.description, ''''),
                    ''subcategories'', COALESCE(
                        (
                            SELECT jsonb_agg(
                                jsonb_build_object(
                                    ''id'', sc.id,
                                    ''name'', sc.name,
                                    ''description'', COALESCE(sc.description, ''''),
                                    ''default_priority_id'', sc.default_priority_id,
                                    ''default_priority_name'', sc.priority_name,
                                    ''default_priority_level'', sc.priority_level,
                                    ''default_team_id'', sc.default_team_id,
                                    ''default_team_name'', sc.team_name
                                )
                                ORDER BY sc.name
                            )
                            FROM subcategories sc
                            WHERE sc.parent_id = pc.id
                        ),
                        ''[]''::jsonb
                    )
                )
                ORDER BY pc.name
            ),
            ''[]''::jsonb
        )
        FROM parent_categories pc
    ', v_schema_name, v_schema_name, v_schema_name, v_schema_name)
    INTO v_result;
    
    RETURN v_result;
END;
$$;

GRANT EXECUTE ON FUNCTION get_categories_for_ai_context(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION get_categories_for_ai_context(UUID) TO service_role;

COMMENT ON FUNCTION get_categories_for_ai_context IS 
'Returns all active categories with their subcategories in a hierarchical JSONB format optimized for AI chatbot context. 
Includes default priority and team information for each subcategory.';

-- =====================================================
-- FUNCTION: get_subcategory_details
-- Returns detailed subcategory information for ticket creation
-- =====================================================
CREATE OR REPLACE FUNCTION get_subcategory_details(
    p_tenant_id UUID,
    p_subcategory_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_schema_name TEXT;
    v_result JSONB;
BEGIN
    -- Get tenant schema
    SELECT schema_name INTO v_schema_name
    FROM tenants 
    WHERE id = p_tenant_id AND status = 'active';
    
    IF v_schema_name IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Tenant not found');
    END IF;

    -- Get subcategory with parent and defaults
    EXECUTE format('
        SELECT jsonb_build_object(
            ''success'', true,
            ''subcategory'', jsonb_build_object(
                ''id'', c.id,
                ''name'', c.name,
                ''description'', COALESCE(c.description, ''''),
                ''parent_id'', c.parent_id,
                ''parent_name'', pc.name,
                ''default_priority_id'', c.default_priority_id,
                ''default_priority_name'', p.name,
                ''default_priority_level'', p.level,
                ''response_time_hours'', p.response_time_hours,
                ''resolution_time_hours'', p.resolution_time_hours,
                ''default_team_id'', c.default_team_id,
                ''default_team_name'', t.name
            )
        )
        FROM %I.ticket_categories c
        LEFT JOIN %I.ticket_categories pc ON c.parent_id = pc.id
        LEFT JOIN %I.ticket_priorities p ON c.default_priority_id = p.id
        LEFT JOIN %I.teams t ON c.default_team_id = t.id
        WHERE c.id = $1 AND c.is_active = true
    ', v_schema_name, v_schema_name, v_schema_name, v_schema_name)
    INTO v_result
    USING p_subcategory_id;
    
    IF v_result IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Subcategory not found or inactive');
    END IF;
    
    RETURN v_result;
END;
$$;

GRANT EXECUTE ON FUNCTION get_subcategory_details(UUID, UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION get_subcategory_details(UUID, UUID) TO service_role;

COMMENT ON FUNCTION get_subcategory_details IS 
'Returns detailed information about a specific subcategory including its parent category, 
default priority with SLA times, and default team assignment.';

-- =====================================================
-- FUNCTION: format_categories_for_ai_prompt
-- Returns a text-formatted category list for AI system prompts
-- =====================================================
CREATE OR REPLACE FUNCTION format_categories_for_ai_prompt(
    p_tenant_id UUID
)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_schema_name TEXT;
    v_result TEXT := '';
    v_category RECORD;
    v_subcategory RECORD;
BEGIN
    -- Get tenant schema
    SELECT schema_name INTO v_schema_name
    FROM tenants 
    WHERE id = p_tenant_id AND status = 'active';
    
    IF v_schema_name IS NULL THEN
        RETURN 'No categories available.';
    END IF;

    -- Build formatted text
    FOR v_category IN EXECUTE format('
        SELECT id, name, description
        FROM %I.ticket_categories
        WHERE parent_id IS NULL AND is_active = true
        ORDER BY name
    ', v_schema_name)
    LOOP
        v_result := v_result || E'\n## ' || v_category.name;
        IF v_category.description IS NOT NULL AND v_category.description != '' THEN
            v_result := v_result || E'\n' || v_category.description;
        END IF;
        v_result := v_result || E'\nSubcategories:';
        
        FOR v_subcategory IN EXECUTE format('
            SELECT 
                c.id, 
                c.name, 
                c.description,
                p.name as priority_name
            FROM %I.ticket_categories c
            LEFT JOIN %I.ticket_priorities p ON c.default_priority_id = p.id
            WHERE c.parent_id = $1 AND c.is_active = true
            ORDER BY c.name
        ', v_schema_name, v_schema_name)
        USING v_category.id
        LOOP
            v_result := v_result || E'\n  - **' || v_subcategory.name || '**';
            IF v_subcategory.description IS NOT NULL AND v_subcategory.description != '' THEN
                v_result := v_result || ': ' || v_subcategory.description;
            END IF;
            IF v_subcategory.priority_name IS NOT NULL THEN
                v_result := v_result || ' (Priority: ' || v_subcategory.priority_name || ')';
            END IF;
        END LOOP;
        
        v_result := v_result || E'\n';
    END LOOP;
    
    IF v_result = '' THEN
        RETURN 'No categories available.';
    END IF;
    
    RETURN v_result;
END;
$$;

GRANT EXECUTE ON FUNCTION format_categories_for_ai_prompt(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION format_categories_for_ai_prompt(UUID) TO service_role;

COMMENT ON FUNCTION format_categories_for_ai_prompt IS 
'Returns a human-readable text format of all categories and subcategories, 
suitable for inclusion in AI system prompts.';

-- =====================================================
-- COMPLETION NOTICE
-- =====================================================
DO $$
BEGIN
    RAISE NOTICE '=====================================================';
    RAISE NOTICE 'CHATBOT CATEGORIES CONTEXT FUNCTIONS CREATED';
    RAISE NOTICE '=====================================================';
    RAISE NOTICE 'New functions:';
    RAISE NOTICE '  - get_categories_for_ai_context(tenant_id)';
    RAISE NOTICE '  - get_subcategory_details(tenant_id, subcategory_id)';
    RAISE NOTICE '  - format_categories_for_ai_prompt(tenant_id)';
    RAISE NOTICE '=====================================================';
END $$;
