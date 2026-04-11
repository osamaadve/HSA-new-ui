-- =============================================================================
-- Migration: Update CRUD RPCs for Media Management
-- Date: 2026-03-31
-- Depends on: 20260330_media_management.sql
-- Description: Updates existing product, service, and product category CRUD
--              RPCs to remove references to dropped media columns and use the
--              new media management pattern (junction tables + image_media_id FK).
-- =============================================================================

-- =============================================================================
-- PHASE 0: Safe cleanup — drop all functions being (re)created
-- Required because CREATE OR REPLACE cannot change return types or add/remove
-- parameters. Dropping first makes this migration fully idempotent.
-- =============================================================================

-- Template schema functions (RETURNS TABLE changed)
DROP FUNCTION IF EXISTS template.get_product_categories(uuid, boolean, boolean);
DROP FUNCTION IF EXISTS template.get_product_detail(uuid);
DROP FUNCTION IF EXISTS template.search_products(text, uuid, boolean, numeric, numeric, integer);

-- Public schema — Product Categories
-- admin_create_product_category: old had p_image_url varchar, new has p_image_media_id uuid
DROP FUNCTION IF EXISTS public.admin_create_product_category(uuid, character varying, character varying, text, text, uuid, character varying, character varying, character varying, integer, boolean, boolean, jsonb);
DROP FUNCTION IF EXISTS public.admin_create_product_category(uuid, character varying, character varying, text, text, uuid, character varying, character varying, uuid, integer, boolean, boolean, jsonb);
DROP FUNCTION IF EXISTS public.admin_update_product_category(uuid, uuid, jsonb);
DROP FUNCTION IF EXISTS public.admin_get_product_category_by_id(uuid, uuid);
DROP FUNCTION IF EXISTS public.get_tenant_product_categories(uuid, uuid, boolean, boolean);

-- Public schema — Products (drop any existing overloads)
DO $drop_products$
DECLARE r RECORD;
BEGIN
  FOR r IN SELECT oid::regprocedure::text AS fn FROM pg_proc
           WHERE proname = 'admin_create_product' AND pronamespace = 'public'::regnamespace
  LOOP EXECUTE 'DROP FUNCTION IF EXISTS ' || r.fn; END LOOP;
END $drop_products$;
DROP FUNCTION IF EXISTS public.admin_update_product(uuid, uuid, jsonb);
DROP FUNCTION IF EXISTS public.search_tenant_products(uuid, text, uuid, boolean, numeric, numeric, integer);

-- Public schema — Services (drop any existing overloads)
DO $drop_services$
DECLARE r RECORD;
BEGIN
  FOR r IN SELECT oid::regprocedure::text AS fn FROM pg_proc
           WHERE proname = 'create_service_catalog_entry' AND pronamespace = 'public'::regnamespace
  LOOP EXECUTE 'DROP FUNCTION IF EXISTS ' || r.fn; END LOOP;
END $drop_services$;
DROP FUNCTION IF EXISTS public.admin_update_tenant_service(uuid, uuid, jsonb);
DROP FUNCTION IF EXISTS public.admin_get_tenant_services(uuid, boolean, character varying, text);
DROP FUNCTION IF EXISTS public.admin_get_tenant_service_by_id(uuid, uuid);

-- =============================================================================
-- PHASE 1: Template Schema Functions
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1.1 template.get_product_categories
--     Change: image_url → image_media_id, optionally resolve URL via join
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION template.get_product_categories(
    p_parent_id uuid DEFAULT NULL::uuid,
    p_include_inactive boolean DEFAULT false,
    p_fetch_all boolean DEFAULT false
)
RETURNS TABLE(
    id uuid,
    parent_id uuid,
    name_ar character varying,
    name_en character varying,
    description_ar text,
    icon character varying,
    color character varying,
    image_media_id uuid,
    image_url text,
    display_order integer,
    is_featured boolean,
    is_active boolean,
    product_count bigint,
    children_count bigint
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
BEGIN
    RETURN QUERY
    SELECT 
        c.id,
        c.parent_id,
        c.name_ar,
        c.name_en,
        c.description_ar,
        c.icon,
        c.color,
        c.image_media_id,
        CASE WHEN mf.source_type = 'external_url' THEN mf.external_url ELSE mf.file_path END AS image_url,
        c.display_order,
        c.is_featured,
        c.is_active,
        (SELECT COUNT(*) FROM template.products p WHERE p.category_id = c.id AND p.is_active = true) AS product_count,
        (SELECT COUNT(*) FROM template.product_categories cc WHERE cc.parent_id = c.id) AS children_count
    FROM template.product_categories c
    LEFT JOIN template.media_files mf ON c.image_media_id = mf.id AND mf.is_active = true
    WHERE (p_include_inactive OR c.is_active = true)
    AND (
        p_fetch_all = true
        OR (p_parent_id IS NULL AND c.parent_id IS NULL)
        OR (p_parent_id IS NOT NULL AND c.parent_id = p_parent_id)
    )
    ORDER BY c.display_order, c.name_ar;
END;
$function$;

-- -----------------------------------------------------------------------------
-- 1.2 template.get_product_detail
--     Change: Remove thumbnail_url, images, video_url; add media subquery
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION template.get_product_detail(p_product_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
    v_result JSONB;
BEGIN
    SELECT jsonb_build_object(
        'id', p.id,
        'category_id', p.category_id,
        'category', CASE WHEN pc.id IS NOT NULL THEN jsonb_build_object(
            'id', pc.id, 
            'name_ar', pc.name_ar,
            'name_en', pc.name_en
        ) ELSE NULL END,
        'name_ar', p.name_ar,
        'name_en', p.name_en,
        'description_ar', p.description_ar,
        'description_en', p.description_en,
        'short_description_ar', p.short_description_ar,
        'price', p.price,
        'sale_price', p.sale_price,
        'currency', p.currency,
        'sku', p.sku,
        'stock_quantity', p.stock_quantity,
        'track_inventory', p.track_inventory,
        'low_stock_threshold', p.low_stock_threshold,
        'tags', p.tags,
        'specifications', p.specifications,
        'is_featured', p.is_featured,
        'is_active', p.is_active,
        'display_order', p.display_order,
        'created_at', p.created_at,
        'updated_at', p.updated_at,
        'media', (
            SELECT COALESCE(jsonb_agg(jsonb_build_object(
                'id', mf.id,
                'file_path', mf.file_path,
                'external_url', mf.external_url,
                'source_type', mf.source_type,
                'file_name', mf.file_name,
                'mime_type', mf.mime_type,
                'usage_type', pm.usage_type,
                'is_primary', pm.is_primary,
                'display_order', pm.display_order
            ) ORDER BY pm.is_primary DESC, pm.display_order), '[]'::jsonb)
            FROM template.product_media pm
            JOIN template.media_files mf ON pm.media_file_id = mf.id AND mf.is_active = true
            WHERE pm.product_id = p.id
        )
    ) INTO v_result
    FROM template.products p
    LEFT JOIN template.product_categories pc ON p.category_id = pc.id
    WHERE p.id = p_product_id;
    
    IF v_result IS NULL THEN
        RETURN jsonb_build_object('error', 'Product not found');
    END IF;
    
    RETURN v_result;
END;
$function$;

-- -----------------------------------------------------------------------------
-- 1.3 template.search_products
--     Change: Remove thumbnail_url; add primary_image_url via subquery
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION template.search_products(
    p_query text DEFAULT NULL::text,
    p_category_id uuid DEFAULT NULL::uuid,
    p_featured_only boolean DEFAULT false,
    p_min_price numeric DEFAULT NULL::numeric,
    p_max_price numeric DEFAULT NULL::numeric,
    p_max_results integer DEFAULT 10
)
RETURNS TABLE(
    id uuid,
    name_ar character varying,
    name_en character varying,
    category_id uuid,
    category_name_ar character varying,
    price numeric,
    sale_price numeric,
    currency character varying,
    primary_image_url text,
    is_featured boolean,
    stock_quantity integer,
    relevance_score double precision
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
BEGIN
    RETURN QUERY
    SELECT 
        p.id,
        p.name_ar,
        p.name_en,
        p.category_id,
        pc.name_ar AS category_name_ar,
        p.price,
        p.sale_price,
        p.currency,
        (
            SELECT CASE WHEN mf.source_type = 'external_url' THEN mf.external_url ELSE mf.file_path END
            FROM template.product_media pm
            JOIN template.media_files mf ON pm.media_file_id = mf.id AND mf.is_active = true
            WHERE pm.product_id = p.id AND mf.file_type = 'image'
            ORDER BY pm.is_primary DESC, pm.display_order
            LIMIT 1
        ) AS primary_image_url,
        p.is_featured,
        p.stock_quantity,
        CASE 
            WHEN p_query IS NULL THEN 1.0
            WHEN p.name_ar ILIKE '%' || p_query || '%' THEN 
                CASE WHEN p.name_ar ILIKE p_query THEN 1.0 ELSE 0.8 END
            WHEN p.description_ar ILIKE '%' || p_query || '%' THEN 0.6
            ELSE 0.4
        END::float AS relevance_score
    FROM template.products p
    LEFT JOIN template.product_categories pc ON p.category_id = pc.id
    WHERE p.is_active = true
        AND (p_category_id IS NULL OR p.category_id = p_category_id)
        AND (NOT p_featured_only OR p.is_featured = true)
        AND (p_min_price IS NULL OR COALESCE(p.sale_price, p.price) >= p_min_price)
        AND (p_max_price IS NULL OR COALESCE(p.sale_price, p.price) <= p_max_price)
        AND (
            p_query IS NULL 
            OR p.name_ar ILIKE '%' || p_query || '%'
            OR p.name_en ILIKE '%' || p_query || '%'
            OR p.description_ar ILIKE '%' || p_query || '%'
        )
    ORDER BY 
        p.is_featured DESC,
        relevance_score DESC,
        p.display_order,
        p.name_ar
    LIMIT p_max_results;
END;
$function$;

-- =============================================================================
-- PHASE 2: Public Schema RPCs — Product Categories
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 2.1 admin_create_product_category
--     Change: p_image_url → p_image_media_id; INSERT image_url → image_media_id
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_create_product_category(
    p_tenant_id uuid,
    p_name_ar character varying,
    p_name_en character varying DEFAULT NULL::character varying,
    p_description_ar text DEFAULT NULL::text,
    p_description_en text DEFAULT NULL::text,
    p_parent_id uuid DEFAULT NULL::uuid,
    p_icon character varying DEFAULT NULL::character varying,
    p_color character varying DEFAULT NULL::character varying,
    p_image_media_id uuid DEFAULT NULL::uuid,
    p_display_order integer DEFAULT 0,
    p_is_featured boolean DEFAULT false,
    p_is_active boolean DEFAULT true,
    p_metadata jsonb DEFAULT '{}'::jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
    v_schema_name TEXT;
    v_category_id UUID;
BEGIN
    SELECT schema_name INTO v_schema_name
    FROM public.tenants WHERE id = p_tenant_id;

    IF v_schema_name IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Tenant not found');
    END IF;

    EXECUTE format($q$
        INSERT INTO %I.product_categories (
            name_ar, name_en, description_ar, description_en,
            parent_id, icon, color, image_media_id,
            display_order, is_featured, is_active, metadata
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
        RETURNING id
    $q$, v_schema_name)
    INTO v_category_id
    USING p_name_ar, p_name_en, p_description_ar, p_description_en,
          p_parent_id, p_icon, p_color, p_image_media_id,
          p_display_order, p_is_featured, p_is_active, p_metadata;

    RETURN jsonb_build_object('success', true, 'id', v_category_id);
END;
$function$;

-- -----------------------------------------------------------------------------
-- 2.2 admin_update_product_category
--     Change: image_url SET clause → image_media_id SET clause
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_update_product_category(
    p_tenant_id uuid,
    p_category_id uuid,
    p_data jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
    v_schema_name TEXT;
    v_set_clauses TEXT[] := ARRAY[]::TEXT[];
    v_sql TEXT;
    v_updated_count INT;
BEGIN
    SELECT schema_name INTO v_schema_name
    FROM public.tenants WHERE tenants.id = p_tenant_id;

    IF v_schema_name IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Tenant not found');
    END IF;

    IF p_data ? 'name_ar' THEN
        v_set_clauses := array_append(v_set_clauses, format('name_ar = %L', p_data->>'name_ar'));
    END IF;
    IF p_data ? 'name_en' THEN
        v_set_clauses := array_append(v_set_clauses, format('name_en = %L', p_data->>'name_en'));
    END IF;
    IF p_data ? 'description_ar' THEN
        v_set_clauses := array_append(v_set_clauses, format('description_ar = %L', p_data->>'description_ar'));
    END IF;
    IF p_data ? 'description_en' THEN
        v_set_clauses := array_append(v_set_clauses, format('description_en = %L', p_data->>'description_en'));
    END IF;
    IF p_data ? 'parent_id' THEN
        IF p_data->>'parent_id' IS NULL OR p_data->>'parent_id' = 'null' THEN
            v_set_clauses := array_append(v_set_clauses, 'parent_id = NULL');
        ELSE
            v_set_clauses := array_append(v_set_clauses, format('parent_id = %L::uuid', p_data->>'parent_id'));
        END IF;
    END IF;
    IF p_data ? 'icon' THEN
        v_set_clauses := array_append(v_set_clauses, format('icon = %L', p_data->>'icon'));
    END IF;
    IF p_data ? 'color' THEN
        v_set_clauses := array_append(v_set_clauses, format('color = %L', p_data->>'color'));
    END IF;
    IF p_data ? 'image_media_id' THEN
        IF p_data->>'image_media_id' IS NULL OR p_data->>'image_media_id' = 'null' THEN
            v_set_clauses := array_append(v_set_clauses, 'image_media_id = NULL');
        ELSE
            v_set_clauses := array_append(v_set_clauses, format('image_media_id = %L::uuid', p_data->>'image_media_id'));
        END IF;
    END IF;
    IF p_data ? 'display_order' THEN
        v_set_clauses := array_append(v_set_clauses, format('display_order = %s', (p_data->>'display_order')::INT));
    END IF;
    IF p_data ? 'is_featured' THEN
        IF (p_data->>'is_featured')::BOOLEAN THEN
            v_set_clauses := array_append(v_set_clauses, 'is_featured = TRUE');
        ELSE
            v_set_clauses := array_append(v_set_clauses, 'is_featured = FALSE');
        END IF;
    END IF;
    IF p_data ? 'is_active' THEN
        IF (p_data->>'is_active')::BOOLEAN THEN
            v_set_clauses := array_append(v_set_clauses, 'is_active = TRUE');
        ELSE
            v_set_clauses := array_append(v_set_clauses, 'is_active = FALSE');
        END IF;
    END IF;
    IF p_data ? 'metadata' THEN
        v_set_clauses := array_append(v_set_clauses, format('metadata = %L::jsonb', p_data->'metadata'));
    END IF;

    v_set_clauses := array_append(v_set_clauses, 'updated_at = now()');

    IF array_length(v_set_clauses, 1) = 1 THEN
        RETURN jsonb_build_object('success', false, 'error', 'No fields to update');
    END IF;

    v_sql := format(
        'UPDATE %I.product_categories SET %s WHERE id = %L',
        v_schema_name,
        array_to_string(v_set_clauses, ', '),
        p_category_id
    );

    EXECUTE v_sql;
    GET DIAGNOSTICS v_updated_count = ROW_COUNT;

    IF v_updated_count = 0 THEN
        RETURN jsonb_build_object('success', false, 'error', 'Category not found');
    END IF;

    RETURN jsonb_build_object('success', true, 'category_id', p_category_id);
END;
$function$;

-- -----------------------------------------------------------------------------
-- 2.3 admin_get_product_category_by_id
--     Change: image_url → image_media_id + resolved image_url via join
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_get_product_category_by_id(
    p_tenant_id uuid,
    p_category_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
    v_schema_name TEXT;
    v_result JSONB;
BEGIN
    SELECT schema_name INTO v_schema_name
    FROM public.tenants WHERE id = p_tenant_id;

    IF v_schema_name IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Tenant not found');
    END IF;

    EXECUTE format($q$
        SELECT jsonb_build_object(
            'success', true,
            'data', jsonb_build_object(
                'id', c.id,
                'parent_id', c.parent_id,
                'name_ar', c.name_ar,
                'name_en', c.name_en,
                'description_ar', c.description_ar,
                'description_en', c.description_en,
                'icon', c.icon,
                'color', c.color,
                'image_media_id', c.image_media_id,
                'image_url', CASE WHEN mf.source_type = 'external_url' THEN mf.external_url ELSE mf.file_path END,
                'display_order', c.display_order,
                'is_featured', c.is_featured,
                'is_active', c.is_active,
                'metadata', c.metadata,
                'created_at', c.created_at,
                'updated_at', c.updated_at
            )
        )
        FROM %I.product_categories c
        LEFT JOIN %I.media_files mf ON c.image_media_id = mf.id AND mf.is_active = true
        WHERE c.id = $1
    $q$, v_schema_name, v_schema_name)
    INTO v_result
    USING p_category_id;

    IF v_result->'data' IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Category not found');
    END IF;

    RETURN v_result;
END;
$function$;

-- -----------------------------------------------------------------------------
-- 2.4 get_tenant_product_categories
--     Change: RETURNS TABLE image_url → image_media_id + image_url (resolved)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_tenant_product_categories(
    p_tenant_id uuid,
    p_parent_id uuid DEFAULT NULL::uuid,
    p_include_inactive boolean DEFAULT false,
    p_fetch_all boolean DEFAULT false
)
RETURNS TABLE(
    id uuid,
    parent_id uuid,
    name_ar character varying,
    name_en character varying,
    description_ar text,
    icon character varying,
    color character varying,
    image_media_id uuid,
    image_url text,
    display_order integer,
    is_featured boolean,
    is_active boolean,
    product_count bigint,
    children_count bigint
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
    v_schema_name TEXT;
BEGIN
    SELECT schema_name INTO v_schema_name
    FROM public.tenants WHERE tenants.id = p_tenant_id AND status = 'active';

    IF v_schema_name IS NULL THEN
        RAISE EXCEPTION 'Tenant not found or inactive: %', p_tenant_id;
    END IF;

    RETURN QUERY EXECUTE format(
        'SELECT * FROM %I.get_product_categories($1, $2, $3)',
        v_schema_name
    ) USING p_parent_id, p_include_inactive, p_fetch_all;
END;
$function$;

-- =============================================================================
-- PHASE 3: Public Schema RPCs — Products
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 3.1 admin_create_product
--     Change: Remove p_thumbnail_url, p_images, p_video_url params + INSERT cols
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_create_product(
    p_tenant_id uuid,
    p_name_ar character varying,
    p_name_en character varying DEFAULT NULL::character varying,
    p_description_ar text DEFAULT NULL::text,
    p_description_en text DEFAULT NULL::text,
    p_short_description_ar character varying DEFAULT NULL::character varying,
    p_category_id uuid DEFAULT NULL::uuid,
    p_price numeric DEFAULT NULL::numeric,
    p_sale_price numeric DEFAULT NULL::numeric,
    p_currency character varying DEFAULT 'SAR'::character varying,
    p_sku character varying DEFAULT NULL::character varying,
    p_stock_quantity integer DEFAULT 0,
    p_track_inventory boolean DEFAULT false,
    p_low_stock_threshold integer DEFAULT 5,
    p_tags jsonb DEFAULT '[]'::jsonb,
    p_specifications jsonb DEFAULT '[]'::jsonb,
    p_is_featured boolean DEFAULT false,
    p_is_active boolean DEFAULT true,
    p_display_order integer DEFAULT 0
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
    v_schema_name TEXT;
    v_product_id UUID;
BEGIN
    SELECT schema_name INTO v_schema_name
    FROM public.tenants WHERE id = p_tenant_id;

    IF v_schema_name IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Tenant not found');
    END IF;

    EXECUTE format($q$
        INSERT INTO %I.products (
            name_ar, name_en, description_ar, description_en, short_description_ar,
            category_id, price, sale_price, currency,
            sku, stock_quantity, track_inventory, low_stock_threshold,
            tags, specifications, is_featured, is_active, display_order
        ) VALUES (
            $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18
        )
        RETURNING id
    $q$, v_schema_name)
    INTO v_product_id
    USING p_name_ar, p_name_en, p_description_ar, p_description_en, p_short_description_ar,
          p_category_id, p_price, p_sale_price, p_currency,
          p_sku, p_stock_quantity, p_track_inventory, p_low_stock_threshold,
          p_tags, p_specifications, p_is_featured, p_is_active, p_display_order;

    RETURN jsonb_build_object('success', true, 'id', v_product_id);
END;
$function$;

-- -----------------------------------------------------------------------------
-- 3.2 admin_update_product
--     Change: Remove SET clauses for thumbnail_url, images, video_url
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_update_product(
    p_tenant_id uuid,
    p_product_id uuid,
    p_data jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
    v_schema_name TEXT;
    v_set_clauses TEXT[] := ARRAY[]::TEXT[];
    v_sql TEXT;
    v_updated_count INT;
BEGIN
    SELECT schema_name INTO v_schema_name
    FROM public.tenants WHERE tenants.id = p_tenant_id;

    IF v_schema_name IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Tenant not found');
    END IF;

    -- Build SET clauses dynamically
    IF p_data ? 'name_ar' THEN
        v_set_clauses := array_append(v_set_clauses, format('name_ar = %L', p_data->>'name_ar'));
    END IF;
    IF p_data ? 'name_en' THEN
        v_set_clauses := array_append(v_set_clauses, format('name_en = %L', p_data->>'name_en'));
    END IF;
    IF p_data ? 'description_ar' THEN
        v_set_clauses := array_append(v_set_clauses, format('description_ar = %L', p_data->>'description_ar'));
    END IF;
    IF p_data ? 'description_en' THEN
        v_set_clauses := array_append(v_set_clauses, format('description_en = %L', p_data->>'description_en'));
    END IF;
    IF p_data ? 'short_description_ar' THEN
        v_set_clauses := array_append(v_set_clauses, format('short_description_ar = %L', p_data->>'short_description_ar'));
    END IF;
    IF p_data ? 'category_id' THEN
        IF p_data->>'category_id' IS NULL OR p_data->>'category_id' = 'null' THEN
            v_set_clauses := array_append(v_set_clauses, 'category_id = NULL');
        ELSE
            v_set_clauses := array_append(v_set_clauses, format('category_id = %L::uuid', p_data->>'category_id'));
        END IF;
    END IF;
    IF p_data ? 'price' THEN
        IF p_data->>'price' IS NULL OR p_data->>'price' = 'null' THEN
            v_set_clauses := array_append(v_set_clauses, 'price = NULL');
        ELSE
            v_set_clauses := array_append(v_set_clauses, format('price = %s', (p_data->>'price')::DECIMAL));
        END IF;
    END IF;
    IF p_data ? 'sale_price' THEN
        IF p_data->>'sale_price' IS NULL OR p_data->>'sale_price' = 'null' THEN
            v_set_clauses := array_append(v_set_clauses, 'sale_price = NULL');
        ELSE
            v_set_clauses := array_append(v_set_clauses, format('sale_price = %s', (p_data->>'sale_price')::DECIMAL));
        END IF;
    END IF;
    IF p_data ? 'currency' THEN
        v_set_clauses := array_append(v_set_clauses, format('currency = %L', p_data->>'currency'));
    END IF;
    IF p_data ? 'sku' THEN
        v_set_clauses := array_append(v_set_clauses, format('sku = %L', p_data->>'sku'));
    END IF;
    IF p_data ? 'stock_quantity' THEN
        v_set_clauses := array_append(v_set_clauses, format('stock_quantity = %s', (p_data->>'stock_quantity')::INT));
    END IF;
    IF p_data ? 'track_inventory' THEN
        IF (p_data->>'track_inventory')::BOOLEAN THEN
            v_set_clauses := array_append(v_set_clauses, 'track_inventory = TRUE');
        ELSE
            v_set_clauses := array_append(v_set_clauses, 'track_inventory = FALSE');
        END IF;
    END IF;
    IF p_data ? 'low_stock_threshold' THEN
        v_set_clauses := array_append(v_set_clauses, format('low_stock_threshold = %s', (p_data->>'low_stock_threshold')::INT));
    END IF;
    IF p_data ? 'tags' THEN
        v_set_clauses := array_append(v_set_clauses, format('tags = %L::jsonb', p_data->'tags'));
    END IF;
    IF p_data ? 'specifications' THEN
        v_set_clauses := array_append(v_set_clauses, format('specifications = %L::jsonb', p_data->'specifications'));
    END IF;
    IF p_data ? 'is_featured' THEN
        IF (p_data->>'is_featured')::BOOLEAN THEN
            v_set_clauses := array_append(v_set_clauses, 'is_featured = TRUE');
        ELSE
            v_set_clauses := array_append(v_set_clauses, 'is_featured = FALSE');
        END IF;
    END IF;
    IF p_data ? 'is_active' THEN
        IF (p_data->>'is_active')::BOOLEAN THEN
            v_set_clauses := array_append(v_set_clauses, 'is_active = TRUE');
        ELSE
            v_set_clauses := array_append(v_set_clauses, 'is_active = FALSE');
        END IF;
    END IF;
    IF p_data ? 'display_order' THEN
        v_set_clauses := array_append(v_set_clauses, format('display_order = %s', (p_data->>'display_order')::INT));
    END IF;

    v_set_clauses := array_append(v_set_clauses, 'updated_at = now()');

    IF array_length(v_set_clauses, 1) = 1 THEN
        RETURN jsonb_build_object('success', false, 'error', 'No fields to update');
    END IF;

    v_sql := format(
        'UPDATE %I.products SET %s WHERE id = %L',
        v_schema_name,
        array_to_string(v_set_clauses, ', '),
        p_product_id
    );

    EXECUTE v_sql;
    GET DIAGNOSTICS v_updated_count = ROW_COUNT;

    IF v_updated_count = 0 THEN
        RETURN jsonb_build_object('success', false, 'error', 'Product not found');
    END IF;

    RETURN jsonb_build_object('success', true, 'product_id', p_product_id);
END;
$function$;

-- -----------------------------------------------------------------------------
-- 3.3 search_tenant_products
--     Change: RETURNS TABLE thumbnail_url → primary_image_url
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.search_tenant_products(
    p_tenant_id uuid,
    p_query text DEFAULT NULL::text,
    p_category_id uuid DEFAULT NULL::uuid,
    p_featured_only boolean DEFAULT false,
    p_min_price numeric DEFAULT NULL::numeric,
    p_max_price numeric DEFAULT NULL::numeric,
    p_max_results integer DEFAULT 10
)
RETURNS TABLE(
    id uuid,
    name_ar character varying,
    name_en character varying,
    category_id uuid,
    category_name_ar character varying,
    price numeric,
    sale_price numeric,
    currency character varying,
    primary_image_url text,
    is_featured boolean,
    stock_quantity integer,
    relevance_score double precision
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
    v_schema_name TEXT;
BEGIN
    SELECT schema_name INTO v_schema_name
    FROM public.tenants WHERE tenants.id = p_tenant_id AND status = 'active';

    IF v_schema_name IS NULL THEN
        RAISE EXCEPTION 'Tenant not found or inactive: %', p_tenant_id;
    END IF;

    RETURN QUERY EXECUTE format(
        'SELECT * FROM %I.search_products($1, $2, $3, $4, $5, $6)',
        v_schema_name
    ) USING p_query, p_category_id, p_featured_only, p_min_price, p_max_price, p_max_results;
END;
$function$;

-- =============================================================================
-- PHASE 4: Public Schema RPCs — Services
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 4.1 create_service_catalog_entry
--     Change: Remove media params (thumbnail_url, images, video_url, gallery_enabled)
--     Note: Drop the old overload with 20 params, keep consolidated version
-- -----------------------------------------------------------------------------

-- (old overloads already dropped in PHASE 0)

CREATE OR REPLACE FUNCTION public.create_service_catalog_entry(
    p_tenant_id uuid,
    p_section_code character varying,
    p_section_name_ar character varying,
    p_service_name_ar character varying,
    p_description_ar text DEFAULT NULL::text,
    p_conditions jsonb DEFAULT '[]'::jsonb,
    p_required_documents jsonb DEFAULT '[]'::jsonb,
    p_fees_text character varying DEFAULT NULL::character varying,
    p_fees_amount integer DEFAULT NULL::integer,
    p_duration_text character varying DEFAULT NULL::character varying,
    p_duration_hours integer DEFAULT NULL::integer,
    p_workflow jsonb DEFAULT '[]'::jsonb,
    p_agency_name_ar character varying DEFAULT NULL::character varying,
    p_legal_reference text DEFAULT NULL::text,
    p_category_id uuid DEFAULT NULL::uuid,
    p_is_featured boolean DEFAULT false,
    p_display_order integer DEFAULT NULL::integer,
    p_is_active boolean DEFAULT true
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
    v_schema_name TEXT;
    v_service_id UUID;
BEGIN
    SELECT schema_name INTO v_schema_name
    FROM public.tenants WHERE id = p_tenant_id;

    IF v_schema_name IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Tenant not found');
    END IF;

    EXECUTE format($q$
        INSERT INTO %I.service_catalog (
            section_code, section_name_ar, service_name_ar, description_ar,
            conditions, required_documents, fees_text, fees_amount,
            duration_text, duration_hours, workflow, agency_name_ar,
            legal_reference, category_id, is_featured, display_order, is_active
        ) VALUES (
            $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17
        )
        RETURNING id
    $q$, v_schema_name)
    INTO v_service_id
    USING p_section_code, p_section_name_ar, p_service_name_ar, p_description_ar,
          p_conditions, p_required_documents, p_fees_text, p_fees_amount,
          p_duration_text, p_duration_hours, p_workflow, p_agency_name_ar,
          p_legal_reference, p_category_id, p_is_featured, p_display_order, p_is_active;

    RETURN jsonb_build_object('success', true, 'id', v_service_id);

EXCEPTION WHEN OTHERS THEN
    RETURN jsonb_build_object('success', false, 'error', SQLERRM);
END;
$function$;

-- -----------------------------------------------------------------------------
-- 4.2 admin_update_tenant_service
--     Change: Remove SET clauses for thumbnail_url, images, video_url, gallery_enabled
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_update_tenant_service(
    p_tenant_id uuid,
    p_service_id uuid,
    p_data jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
    v_schema_name TEXT;
    v_set_clauses TEXT[] := ARRAY[]::TEXT[];
    v_sql TEXT;
    v_updated_count INT;
BEGIN
    SELECT schema_name INTO v_schema_name
    FROM public.tenants WHERE id = p_tenant_id;

    IF v_schema_name IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Tenant not found');
    END IF;

    -- Build SET clauses dynamically based on provided fields
    IF p_data ? 'section_code' THEN
        v_set_clauses := array_append(v_set_clauses, format('section_code = %L', p_data->>'section_code'));
    END IF;
    IF p_data ? 'section_name_ar' THEN
        v_set_clauses := array_append(v_set_clauses, format('section_name_ar = %L', p_data->>'section_name_ar'));
    END IF;
    IF p_data ? 'agency_name_ar' THEN
        v_set_clauses := array_append(v_set_clauses, format('agency_name_ar = %L', p_data->>'agency_name_ar'));
    END IF;
    IF p_data ? 'service_name_ar' THEN
        v_set_clauses := array_append(v_set_clauses, format('service_name_ar = %L', p_data->>'service_name_ar'));
    END IF;
    IF p_data ? 'description_ar' THEN
        v_set_clauses := array_append(v_set_clauses, format('description_ar = %L', p_data->>'description_ar'));
    END IF;
    IF p_data ? 'conditions' THEN
        v_set_clauses := array_append(v_set_clauses, format('conditions = %L::jsonb', p_data->'conditions'));
    END IF;
    IF p_data ? 'required_documents' THEN
        v_set_clauses := array_append(v_set_clauses, format('required_documents = %L::jsonb', p_data->'required_documents'));
    END IF;
    IF p_data ? 'fees_text' THEN
        v_set_clauses := array_append(v_set_clauses, format('fees_text = %L', p_data->>'fees_text'));
    END IF;
    IF p_data ? 'fees_amount' THEN
        IF p_data->>'fees_amount' IS NULL THEN
            v_set_clauses := array_append(v_set_clauses, 'fees_amount = NULL');
        ELSE
            v_set_clauses := array_append(v_set_clauses, format('fees_amount = %s', (p_data->>'fees_amount')::INT));
        END IF;
    END IF;
    IF p_data ? 'duration_text' THEN
        v_set_clauses := array_append(v_set_clauses, format('duration_text = %L', p_data->>'duration_text'));
    END IF;
    IF p_data ? 'duration_hours' THEN
        IF p_data->>'duration_hours' IS NULL THEN
            v_set_clauses := array_append(v_set_clauses, 'duration_hours = NULL');
        ELSE
            v_set_clauses := array_append(v_set_clauses, format('duration_hours = %s', (p_data->>'duration_hours')::INT));
        END IF;
    END IF;
    IF p_data ? 'workflow' THEN
        v_set_clauses := array_append(v_set_clauses, format('workflow = %L::jsonb', p_data->'workflow'));
    END IF;
    IF p_data ? 'legal_reference' THEN
        v_set_clauses := array_append(v_set_clauses, format('legal_reference = %L', p_data->>'legal_reference'));
    END IF;
    IF p_data ? 'category_id' THEN
        IF p_data->>'category_id' IS NULL OR p_data->>'category_id' = 'null' THEN
            v_set_clauses := array_append(v_set_clauses, 'category_id = NULL');
        ELSE
            v_set_clauses := array_append(v_set_clauses, format('category_id = %L::uuid', p_data->>'category_id'));
        END IF;
    END IF;
    IF p_data ? 'is_active' THEN
        v_set_clauses := array_append(v_set_clauses,
            CASE WHEN (p_data->>'is_active')::BOOLEAN
                 THEN 'is_active = true'
                 ELSE 'is_active = false'
            END);
    END IF;
    IF p_data ? 'display_order' THEN
        IF p_data->>'display_order' IS NULL THEN
            v_set_clauses := array_append(v_set_clauses, 'display_order = NULL');
        ELSE
            v_set_clauses := array_append(v_set_clauses, format('display_order = %s', (p_data->>'display_order')::INT));
        END IF;
    END IF;
    IF p_data ? 'is_featured' THEN
        v_set_clauses := array_append(v_set_clauses,
            CASE WHEN (p_data->>'is_featured')::BOOLEAN
                 THEN 'is_featured = true'
                 ELSE 'is_featured = false'
            END);
    END IF;

    -- Always update updated_at
    v_set_clauses := array_append(v_set_clauses, 'updated_at = now()');

    IF array_length(v_set_clauses, 1) = 1 THEN
        RETURN jsonb_build_object('success', false, 'error', 'No fields to update');
    END IF;

    v_sql := format(
        'UPDATE %I.service_catalog SET %s WHERE id = %L',
        v_schema_name,
        array_to_string(v_set_clauses, ', '),
        p_service_id
    );

    EXECUTE v_sql;
    GET DIAGNOSTICS v_updated_count = ROW_COUNT;

    IF v_updated_count = 0 THEN
        RETURN jsonb_build_object('success', false, 'error', 'Service not found');
    END IF;

    RETURN jsonb_build_object('success', true, 'id', p_service_id);
END;
$function$;

-- -----------------------------------------------------------------------------
-- 4.3 admin_get_tenant_services
--     Change: Remove thumbnail_url, images, video_url, gallery_enabled from SELECT;
--             add media subquery
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_get_tenant_services(
    p_tenant_id uuid,
    p_active_only boolean DEFAULT false,
    p_section_code character varying DEFAULT NULL::character varying,
    p_search_term text DEFAULT NULL::text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
    v_schema_name TEXT;
    v_result JSONB;
BEGIN
    SELECT schema_name INTO v_schema_name
    FROM public.tenants WHERE id = p_tenant_id;

    IF v_schema_name IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Tenant not found');
    END IF;

    EXECUTE format($q$
        SELECT jsonb_build_object(
            'success', true,
            'data', COALESCE(jsonb_agg(
                jsonb_build_object(
                    'id', s.id,
                    'section_code', s.section_code,
                    'section_name_ar', s.section_name_ar,
                    'agency_name_ar', s.agency_name_ar,
                    'service_name_ar', s.service_name_ar,
                    'description_ar', s.description_ar,
                    'conditions', s.conditions,
                    'required_documents', s.required_documents,
                    'fees_text', s.fees_text,
                    'fees_amount', s.fees_amount,
                    'duration_text', s.duration_text,
                    'duration_hours', s.duration_hours,
                    'workflow', s.workflow,
                    'legal_reference', s.legal_reference,
                    'category_id', s.category_id,
                    'category_name', tc.name,
                    'is_featured', s.is_featured,
                    'is_active', s.is_active,
                    'display_order', s.display_order,
                    'created_at', s.created_at,
                    'primary_image_url', (
                        SELECT CASE WHEN mf2.source_type = 'external_url' THEN mf2.external_url ELSE mf2.file_path END
                        FROM %I.service_media sm2
                        JOIN %I.media_files mf2 ON sm2.media_file_id = mf2.id AND mf2.is_active = true
                        WHERE sm2.service_catalog_id = s.id AND mf2.file_type = 'image'
                        ORDER BY sm2.is_primary DESC, sm2.display_order
                        LIMIT 1
                    ),
                    'media', (
                        SELECT COALESCE(jsonb_agg(jsonb_build_object(
                            'id', mf.id,
                            'file_path', mf.file_path,
                            'external_url', mf.external_url,
                            'source_type', mf.source_type,
                            'file_name', mf.file_name,
                            'mime_type', mf.mime_type,
                            'usage_type', sm.usage_type,
                            'is_primary', sm.is_primary,
                            'display_order', sm.display_order
                        ) ORDER BY sm.is_primary DESC, sm.display_order), '[]'::jsonb)
                        FROM %I.service_media sm
                        JOIN %I.media_files mf ON sm.media_file_id = mf.id AND mf.is_active = true
                        WHERE sm.service_catalog_id = s.id
                    )
                ) ORDER BY s.section_code, s.display_order, s.service_name_ar
            ), '[]'::jsonb)
        )
        FROM %I.service_catalog s
        LEFT JOIN %I.ticket_categories tc ON s.category_id = tc.id
        WHERE ($1 = false OR s.is_active = true)
        AND ($2 IS NULL OR s.section_code = $2)
        AND ($3 IS NULL OR s.service_name_ar ILIKE '%%' || $3 || '%%' OR s.description_ar ILIKE '%%' || $3 || '%%')
    $q$, v_schema_name, v_schema_name, v_schema_name, v_schema_name, v_schema_name, v_schema_name)
    INTO v_result
    USING p_active_only, p_section_code, p_search_term;

    RETURN v_result;
END;
$function$;

-- -----------------------------------------------------------------------------
-- 4.4 admin_get_tenant_service_by_id
--     Change: Remove thumbnail_url, images, video_url, gallery_enabled from SELECT;
--             add media subquery
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_get_tenant_service_by_id(
    p_tenant_id uuid,
    p_service_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
    v_schema_name TEXT;
    v_result JSONB;
BEGIN
    SELECT schema_name INTO v_schema_name
    FROM public.tenants WHERE id = p_tenant_id;

    IF v_schema_name IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Tenant not found');
    END IF;

    EXECUTE format($q$
        SELECT jsonb_build_object(
            'success', true,
            'data', jsonb_build_object(
                'id', s.id,
                'section_code', s.section_code,
                'section_name_ar', s.section_name_ar,
                'agency_name_ar', s.agency_name_ar,
                'service_name_ar', s.service_name_ar,
                'description_ar', s.description_ar,
                'conditions', s.conditions,
                'required_documents', s.required_documents,
                'fees_text', s.fees_text,
                'fees_amount', s.fees_amount,
                'duration_text', s.duration_text,
                'duration_hours', s.duration_hours,
                'workflow', s.workflow,
                'legal_reference', s.legal_reference,
                'category_id', s.category_id,
                'category_name', tc.name,
                'is_featured', s.is_featured,
                'is_active', s.is_active,
                'display_order', s.display_order,
                'created_at', s.created_at,
                'updated_at', s.updated_at,
                'primary_image_url', (
                    SELECT CASE WHEN mf2.source_type = 'external_url' THEN mf2.external_url ELSE mf2.file_path END
                    FROM %I.service_media sm2
                    JOIN %I.media_files mf2 ON sm2.media_file_id = mf2.id AND mf2.is_active = true
                    WHERE sm2.service_catalog_id = s.id AND mf2.file_type = 'image'
                    ORDER BY sm2.is_primary DESC, sm2.display_order
                    LIMIT 1
                ),
                'media', (
                    SELECT COALESCE(jsonb_agg(jsonb_build_object(
                        'id', mf.id,
                        'file_path', mf.file_path,
                        'external_url', mf.external_url,
                        'source_type', mf.source_type,
                        'file_name', mf.file_name,
                        'mime_type', mf.mime_type,
                        'usage_type', sm.usage_type,
                        'is_primary', sm.is_primary,
                        'display_order', sm.display_order
                    ) ORDER BY sm.is_primary DESC, sm.display_order), '[]'::jsonb)
                    FROM %I.service_media sm
                    JOIN %I.media_files mf ON sm.media_file_id = mf.id AND mf.is_active = true
                    WHERE sm.service_catalog_id = s.id
                )
            )
        )
        FROM %I.service_catalog s
        LEFT JOIN %I.ticket_categories tc ON s.category_id = tc.id
        WHERE s.id = $1
    $q$, v_schema_name, v_schema_name, v_schema_name, v_schema_name, v_schema_name, v_schema_name)
    INTO v_result
    USING p_service_id;

    IF v_result->'data' IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Service not found');
    END IF;

    RETURN v_result;
END;
$function$;
