-- ============================================================
-- AI Context RPC Functions for Services and Products
-- Created: 2025-03-15
-- Purpose: Provide optimized data fetching for AI chat context
-- ============================================================

-- ============================================================
-- 1. get_services_for_ai_context
-- Fetches service catalog entries optimized for AI processing
-- ============================================================
CREATE OR REPLACE FUNCTION public.get_services_for_ai_context(
    p_tenant_id UUID,
    p_limit INTEGER DEFAULT 100,
    p_featured_only BOOLEAN DEFAULT FALSE
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_schema_name TEXT;
    v_query TEXT;
    v_result JSONB;
    v_services JSONB;
    v_count INTEGER;
BEGIN
    -- Get tenant schema name
    SELECT schema_name INTO v_schema_name
    FROM tenants
    WHERE id = p_tenant_id;

    IF v_schema_name IS NULL THEN
        RETURN jsonb_build_object(
            'success', false,
            'error', 'Tenant not found',
            'services', '[]'::jsonb
        );
    END IF;

    -- Build dynamic query for service catalog
    -- Optimized for AI: includes all relevant details pre-joined
    v_query := format('
        SELECT COALESCE(jsonb_agg(
            jsonb_build_object(
                ''id'', sc.id,
                ''name_ar'', sc.service_name_ar,
                ''name_en'', COALESCE(sc.service_name_ar, ''''),
                ''description_ar'', COALESCE(sc.description_ar, ''''),
                ''section_code'', sc.section_code,
                ''section_name'', sc.section_name_ar,
                ''agency_name'', COALESCE(sc.agency_name_ar, ''''),
                ''fee'', sc.fees_amount,
                ''fee_text'', COALESCE(sc.fees_text, ''''),
                ''duration_hours'', sc.duration_hours,
                ''duration_text'', COALESCE(sc.duration_text, ''''),
                ''conditions'', COALESCE(sc.conditions, ''[]''::jsonb),
                ''required_documents'', COALESCE(sc.required_documents, ''[]''::jsonb),
                ''workflow'', COALESCE(sc.workflow, ''[]''::jsonb),
                ''legal_reference'', COALESCE(sc.legal_reference, ''''),
                ''is_featured'', COALESCE(sc.is_featured, false),
                ''category_id'', sc.category_id,
                ''category_name'', COALESCE(tc.name_ar, '''')
            ) ORDER BY 
                CASE WHEN sc.is_featured THEN 0 ELSE 1 END,
                sc.display_order NULLS LAST,
                sc.section_code,
                sc.service_name_ar
        ), ''[]''::jsonb) as services,
        COUNT(*) as total_count
        FROM %I.service_catalog sc
        LEFT JOIN %I.ticket_categories tc ON sc.category_id = tc.id
        WHERE sc.is_active = true
        %s
        LIMIT %s
    ', 
        v_schema_name, 
        v_schema_name,
        CASE WHEN p_featured_only THEN 'AND sc.is_featured = true' ELSE '' END,
        p_limit
    );

    -- Execute with error handling
    BEGIN
        EXECUTE v_query INTO v_services, v_count;
    EXCEPTION WHEN undefined_table THEN
        -- Table doesn't exist - tenant doesn't have service catalog
        RETURN jsonb_build_object(
            'success', false,
            'error', 'Service catalog not available',
            'services', '[]'::jsonb
        );
    WHEN OTHERS THEN
        RETURN jsonb_build_object(
            'success', false,
            'error', SQLERRM,
            'services', '[]'::jsonb
        );
    END;

    RETURN jsonb_build_object(
        'success', true,
        'services', COALESCE(v_services, '[]'::jsonb),
        'total_count', COALESCE(v_count, 0),
        'limit_applied', p_limit,
        'featured_only', p_featured_only
    );
END;
$$;

-- Grant execute permission
GRANT EXECUTE ON FUNCTION public.get_services_for_ai_context(UUID, INTEGER, BOOLEAN) TO service_role;
GRANT EXECUTE ON FUNCTION public.get_services_for_ai_context(UUID, INTEGER, BOOLEAN) TO authenticated;

COMMENT ON FUNCTION public.get_services_for_ai_context IS 
'Fetches service catalog entries for AI chat context. Returns pre-joined data optimized for LLM processing with sections, fees, and requirements.';


-- ============================================================
-- 2. get_products_for_ai_context
-- Fetches products with categories optimized for AI processing
-- ============================================================
CREATE OR REPLACE FUNCTION public.get_products_for_ai_context(
    p_tenant_id UUID,
    p_limit INTEGER DEFAULT 100,
    p_featured_only BOOLEAN DEFAULT FALSE,
    p_category_id UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_schema_name TEXT;
    v_query TEXT;
    v_result JSONB;
    v_products JSONB;
    v_categories JSONB;
    v_count INTEGER;
BEGIN
    -- Get tenant schema name
    SELECT schema_name INTO v_schema_name
    FROM tenants
    WHERE id = p_tenant_id;

    IF v_schema_name IS NULL THEN
        RETURN jsonb_build_object(
            'success', false,
            'error', 'Tenant not found',
            'products', '[]'::jsonb,
            'categories', '[]'::jsonb
        );
    END IF;

    -- Fetch product categories first (for hierarchical context)
    BEGIN
        EXECUTE format('
            SELECT COALESCE(jsonb_agg(
                jsonb_build_object(
                    ''id'', pc.id,
                    ''name_ar'', pc.name_ar,
                    ''name_en'', COALESCE(pc.name_en, ''''),
                    ''description_ar'', COALESCE(pc.description_ar, ''''),
                    ''description_en'', COALESCE(pc.description_en, ''''),
                    ''parent_id'', pc.parent_id,
                    ''parent_name'', COALESCE(parent.name_ar, ''''),
                    ''is_featured'', COALESCE(pc.is_featured, false),
                    ''icon'', COALESCE(pc.icon, ''''),
                    ''product_count'', (
                        SELECT COUNT(*) 
                        FROM %I.products p 
                        WHERE p.category_id = pc.id AND p.is_active = true
                    )
                ) ORDER BY 
                    CASE WHEN pc.is_featured THEN 0 ELSE 1 END,
                    pc.display_order NULLS LAST,
                    pc.name_ar
            ), ''[]''::jsonb)
            FROM %I.product_categories pc
            LEFT JOIN %I.product_categories parent ON pc.parent_id = parent.id
            WHERE pc.is_active = true
        ', v_schema_name, v_schema_name, v_schema_name) INTO v_categories;
    EXCEPTION WHEN undefined_table THEN
        v_categories := '[]'::jsonb;
    END;

    -- Build dynamic query for products with category info
    v_query := format('
        SELECT COALESCE(jsonb_agg(
            jsonb_build_object(
                ''id'', p.id,
                ''name_ar'', p.name_ar,
                ''name_en'', COALESCE(p.name_en, ''''),
                ''description_ar'', COALESCE(p.description_ar, ''''),
                ''description_en'', COALESCE(p.description_en, ''''),
                ''short_description_ar'', COALESCE(p.short_description_ar, ''''),
                ''price'', p.price,
                ''sale_price'', p.sale_price,
                ''currency'', COALESCE(p.currency, ''SAR''),
                ''has_discount'', (p.sale_price IS NOT NULL AND p.sale_price < p.price),
                ''discount_percentage'', CASE 
                    WHEN p.sale_price IS NOT NULL AND p.price > 0 
                    THEN ROUND(((p.price - p.sale_price) / p.price * 100)::numeric, 0)
                    ELSE NULL 
                END,
                ''sku'', COALESCE(p.sku, ''''),
                ''in_stock'', (p.stock_quantity > 0 OR NOT COALESCE(p.track_inventory, false)),
                ''stock_quantity'', p.stock_quantity,
                ''is_featured'', COALESCE(p.is_featured, false),
                ''category_id'', p.category_id,
                ''category_name_ar'', COALESCE(pc.name_ar, ''''),
                ''category_name_en'', COALESCE(pc.name_en, ''''),
                ''parent_category_name'', COALESCE(parent_cat.name_ar, ''''),
                ''tags'', COALESCE(p.tags, ''[]''::jsonb),
                ''specifications'', COALESCE(p.specifications, ''[]''::jsonb),
                ''thumbnail_url'', COALESCE(p.thumbnail_url, '''')
            ) ORDER BY 
                CASE WHEN p.is_featured THEN 0 ELSE 1 END,
                p.display_order NULLS LAST,
                p.name_ar
        ), ''[]''::jsonb) as products,
        COUNT(*) as total_count
        FROM %I.products p
        LEFT JOIN %I.product_categories pc ON p.category_id = pc.id
        LEFT JOIN %I.product_categories parent_cat ON pc.parent_id = parent_cat.id
        WHERE p.is_active = true
        %s
        %s
        LIMIT %s
    ', 
        v_schema_name, 
        v_schema_name,
        v_schema_name,
        CASE WHEN p_featured_only THEN 'AND p.is_featured = true' ELSE '' END,
        CASE WHEN p_category_id IS NOT NULL THEN format('AND p.category_id = %L', p_category_id) ELSE '' END,
        p_limit
    );

    -- Execute with error handling
    BEGIN
        EXECUTE v_query INTO v_products, v_count;
    EXCEPTION WHEN undefined_table THEN
        -- Table doesn't exist - tenant doesn't have products
        RETURN jsonb_build_object(
            'success', false,
            'error', 'Products not available',
            'products', '[]'::jsonb,
            'categories', '[]'::jsonb
        );
    WHEN OTHERS THEN
        RETURN jsonb_build_object(
            'success', false,
            'error', SQLERRM,
            'products', '[]'::jsonb,
            'categories', v_categories
        );
    END;

    RETURN jsonb_build_object(
        'success', true,
        'products', COALESCE(v_products, '[]'::jsonb),
        'categories', COALESCE(v_categories, '[]'::jsonb),
        'total_count', COALESCE(v_count, 0),
        'limit_applied', p_limit,
        'featured_only', p_featured_only,
        'category_filter', p_category_id
    );
END;
$$;

-- Grant execute permission
GRANT EXECUTE ON FUNCTION public.get_products_for_ai_context(UUID, INTEGER, BOOLEAN, UUID) TO service_role;
GRANT EXECUTE ON FUNCTION public.get_products_for_ai_context(UUID, INTEGER, BOOLEAN, UUID) TO authenticated;

COMMENT ON FUNCTION public.get_products_for_ai_context IS 
'Fetches products and categories for AI chat context. Returns pre-joined data with pricing, stock status, and category hierarchy optimized for LLM processing.';


-- ============================================================
-- 3. get_catalog_summary_for_ai
-- Lightweight function for getting catalog overview (services + products)
-- Useful for initial context without full details
-- ============================================================
CREATE OR REPLACE FUNCTION public.get_catalog_summary_for_ai(
    p_tenant_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_schema_name TEXT;
    v_services_count INTEGER := 0;
    v_products_count INTEGER := 0;
    v_categories_count INTEGER := 0;
    v_has_services BOOLEAN := false;
    v_has_products BOOLEAN := false;
    v_featured_services JSONB := '[]'::jsonb;
    v_featured_products JSONB := '[]'::jsonb;
    v_top_categories JSONB := '[]'::jsonb;
BEGIN
    -- Get tenant schema name
    SELECT schema_name INTO v_schema_name
    FROM tenants
    WHERE id = p_tenant_id;

    IF v_schema_name IS NULL THEN
        RETURN jsonb_build_object(
            'success', false,
            'error', 'Tenant not found'
        );
    END IF;

    -- Check services
    BEGIN
        EXECUTE format('
            SELECT 
                COUNT(*),
                COALESCE(jsonb_agg(
                    jsonb_build_object(
                        ''name'', service_name_ar,
                        ''section'', section_name_ar,
                        ''fee'', fees_amount
                    )
                ) FILTER (WHERE is_featured = true), ''[]''::jsonb)
            FROM %I.service_catalog
            WHERE is_active = true
        ', v_schema_name) INTO v_services_count, v_featured_services;
        v_has_services := v_services_count > 0;
    EXCEPTION WHEN undefined_table THEN
        v_has_services := false;
    END;

    -- Check products
    BEGIN
        EXECUTE format('
            SELECT 
                COUNT(*),
                COALESCE(jsonb_agg(
                    jsonb_build_object(
                        ''name'', name_ar,
                        ''price'', price,
                        ''sale_price'', sale_price
                    )
                ) FILTER (WHERE is_featured = true), ''[]''::jsonb)
            FROM %I.products
            WHERE is_active = true
        ', v_schema_name) INTO v_products_count, v_featured_products;
        v_has_products := v_products_count > 0;
    EXCEPTION WHEN undefined_table THEN
        v_has_products := false;
    END;

    -- Get product categories summary
    IF v_has_products THEN
        BEGIN
            EXECUTE format('
                SELECT COALESCE(jsonb_agg(
                    jsonb_build_object(
                        ''name'', name_ar,
                        ''product_count'', (
                            SELECT COUNT(*) FROM %I.products 
                            WHERE category_id = pc.id AND is_active = true
                        )
                    ) ORDER BY display_order NULLS LAST
                ) FILTER (WHERE parent_id IS NULL), ''[]''::jsonb)
                FROM %I.product_categories pc
                WHERE is_active = true
                LIMIT 10
            ', v_schema_name, v_schema_name) INTO v_top_categories;
        EXCEPTION WHEN undefined_table THEN
            v_top_categories := '[]'::jsonb;
        END;
    END IF;

    RETURN jsonb_build_object(
        'success', true,
        'has_services', v_has_services,
        'has_products', v_has_products,
        'services_count', v_services_count,
        'products_count', v_products_count,
        'featured_services', v_featured_services,
        'featured_products', v_featured_products,
        'top_categories', v_top_categories
    );
END;
$$;

-- Grant execute permission
GRANT EXECUTE ON FUNCTION public.get_catalog_summary_for_ai(UUID) TO service_role;
GRANT EXECUTE ON FUNCTION public.get_catalog_summary_for_ai(UUID) TO authenticated;

COMMENT ON FUNCTION public.get_catalog_summary_for_ai IS 
'Lightweight catalog summary for AI context. Returns counts and featured items without full details. Use for initial context assessment.';


-- ============================================================
-- 4. search_catalog_for_ai
-- Semantic/keyword search across services and products
-- Useful for targeted AI context when user mentions specific items
-- ============================================================
CREATE OR REPLACE FUNCTION public.search_catalog_for_ai(
    p_tenant_id UUID,
    p_search_query TEXT,
    p_limit INTEGER DEFAULT 10
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_schema_name TEXT;
    v_services JSONB := '[]'::jsonb;
    v_products JSONB := '[]'::jsonb;
    v_search_pattern TEXT;
BEGIN
    -- Get tenant schema name
    SELECT schema_name INTO v_schema_name
    FROM tenants
    WHERE id = p_tenant_id;

    IF v_schema_name IS NULL THEN
        RETURN jsonb_build_object(
            'success', false,
            'error', 'Tenant not found'
        );
    END IF;

    -- Prepare search pattern for ILIKE
    v_search_pattern := '%' || LOWER(p_search_query) || '%';

    -- Search services
    BEGIN
        EXECUTE format('
            SELECT COALESCE(jsonb_agg(
                jsonb_build_object(
                    ''type'', ''service'',
                    ''id'', id,
                    ''name_ar'', service_name_ar,
                    ''description'', COALESCE(description_ar, ''''),
                    ''section'', section_name_ar,
                    ''fee'', fees_amount,
                    ''fee_text'', COALESCE(fees_text, ''''),
                    ''duration_text'', COALESCE(duration_text, ''''),
                    ''required_documents'', COALESCE(required_documents, ''[]''::jsonb)
                )
            ), ''[]''::jsonb)
            FROM %I.service_catalog
            WHERE is_active = true
            AND (
                LOWER(service_name_ar) LIKE $1
                OR LOWER(COALESCE(description_ar, '''')) LIKE $1
                OR LOWER(section_name_ar) LIKE $1
                OR LOWER(COALESCE(agency_name_ar, '''')) LIKE $1
            )
            LIMIT $2
        ', v_schema_name) INTO v_services USING v_search_pattern, p_limit;
    EXCEPTION WHEN undefined_table THEN
        v_services := '[]'::jsonb;
    END;

    -- Search products
    BEGIN
        EXECUTE format('
            SELECT COALESCE(jsonb_agg(
                jsonb_build_object(
                    ''type'', ''product'',
                    ''id'', p.id,
                    ''name_ar'', p.name_ar,
                    ''name_en'', COALESCE(p.name_en, ''''),
                    ''description'', COALESCE(p.short_description_ar, p.description_ar, ''''),
                    ''price'', p.price,
                    ''sale_price'', p.sale_price,
                    ''currency'', COALESCE(p.currency, ''SAR''),
                    ''in_stock'', (p.stock_quantity > 0 OR NOT COALESCE(p.track_inventory, false)),
                    ''category'', COALESCE(pc.name_ar, ''''),
                    ''tags'', COALESCE(p.tags, ''[]''::jsonb)
                )
            ), ''[]''::jsonb)
            FROM %I.products p
            LEFT JOIN %I.product_categories pc ON p.category_id = pc.id
            WHERE p.is_active = true
            AND (
                LOWER(p.name_ar) LIKE $1
                OR LOWER(COALESCE(p.name_en, '''')) LIKE $1
                OR LOWER(COALESCE(p.description_ar, '''')) LIKE $1
                OR LOWER(COALESCE(p.short_description_ar, '''')) LIKE $1
                OR LOWER(COALESCE(pc.name_ar, '''')) LIKE $1
            )
            LIMIT $2
        ', v_schema_name, v_schema_name) INTO v_products USING v_search_pattern, p_limit;
    EXCEPTION WHEN undefined_table THEN
        v_products := '[]'::jsonb;
    END;

    RETURN jsonb_build_object(
        'success', true,
        'query', p_search_query,
        'services', v_services,
        'products', v_products,
        'services_found', jsonb_array_length(v_services),
        'products_found', jsonb_array_length(v_products)
    );
END;
$$;

-- Grant execute permission
GRANT EXECUTE ON FUNCTION public.search_catalog_for_ai(UUID, TEXT, INTEGER) TO service_role;
GRANT EXECUTE ON FUNCTION public.search_catalog_for_ai(UUID, TEXT, INTEGER) TO authenticated;

COMMENT ON FUNCTION public.search_catalog_for_ai IS 
'Search services and products by keyword for AI context. Use when user mentions specific items to provide targeted context.';
