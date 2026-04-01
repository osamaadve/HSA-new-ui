create table template.products (
id uuid not null default gen_random_uuid (),
category_id uuid null,
name_ar character varying(200) not null,
name_en character varying(200) null,
description_ar text null,
description_en text null,
short_description_ar character varying(500) null,
price numeric(10, 2) null,
sale_price numeric(10, 2) null,
currency character varying(3) null default 'SAR'::character varying,
thumbnail_url text null,
images jsonb null default '[]'::jsonb,
video_url text null,
sku character varying(50) null,
stock_quantity integer null default 0,
track_inventory boolean null default false,
low_stock_threshold integer null default 5,
tags jsonb null default '[]'::jsonb,
specifications jsonb null default '[]'::jsonb,
is_featured boolean null default false,
is_active boolean null default true,
display_order integer null default 0,
created_at timestamp with time zone null default now(),
updated_at timestamp with time zone null default now(),
constraint products_pkey primary key (id),
constraint products_category_id_fkey foreign KEY (category_id) references template.product_categories (id) on delete set null
) TABLESPACE pg_default;

create index IF not exists idx_products_category on template.products using btree (category_id) TABLESPACE pg_default;

create index IF not exists idx_products_active on template.products using btree (is_active) TABLESPACE pg_default
where
(is_active = true);

create index IF not exists idx_products_featured on template.products using btree (is_featured) TABLESPACE pg_default
where
(
(is_active = true)
and (is_featured = true)
);

create index IF not exists idx_products_sku on template.products using btree (sku) TABLESPACE pg_default
where
(sku is not null);

create index IF not exists idx_products_name_search on template.products using gin (to_tsvector('arabic'::regconfig, (name_ar)::text)) TABLESPACE pg_default;

create trigger tr_products_updated_at BEFORE
update on template.products for EACH row
execute FUNCTION template.update_products_updated_at ();

create table template.product_categories (
id uuid not null default gen_random_uuid (),
parent_id uuid null,
name_ar character varying(100) not null,
name_en character varying(100) null,
description_ar text null,
description_en text null,
icon character varying(50) null,
color character varying(20) null,
image_url text null,
display_order integer null default 0,
is_featured boolean null default false,
is_active boolean null default true,
metadata jsonb null default '{}'::jsonb,
created_at timestamp with time zone null default now(),
updated_at timestamp with time zone null default now(),
constraint product_categories_pkey primary key (id),
constraint product_categories_parent_id_fkey foreign KEY (parent_id) references template.product_categories (id) on delete set null
) TABLESPACE pg_default;

create index IF not exists idx_product_categories_active on template.product_categories using btree (is_active) TABLESPACE pg_default
where
(is_active = true);

create index IF not exists idx_product_categories_featured on template.product_categories using btree (is_featured) TABLESPACE pg_default
where
(
(is_active = true)
and (is_featured = true)
);

create index IF not exists idx_product_categories_parent on template.product_categories using btree (parent_id) TABLESPACE pg_default;

create trigger tr_product_categories_updated_at BEFORE
update on template.product_categories for EACH row
execute FUNCTION template.update_product_categories_updated_at ();

create table template.service_catalog (
id uuid not null default gen_random_uuid (),
section_code character varying(20) not null,
section_name_ar character varying(100) not null,
agency_name_ar character varying(200) null,
service_name_ar character varying(200) not null,
description_ar text null,
conditions jsonb null default '[]'::jsonb,
required_documents jsonb null default '[]'::jsonb,
fees_text character varying(100) null,
fees_amount integer null,
duration_text character varying(100) null,
duration_hours integer null,
workflow jsonb null default '[]'::jsonb,
category_id uuid null,
knowledge_article_id uuid null,
legal_reference text null,
display_order integer null default 0,
is_active boolean null default true,
created_at timestamp with time zone null default now(),
updated_at timestamp with time zone null default now(),
images jsonb null default '[]'::jsonb,
thumbnail_url text null,
video_url text null,
gallery_enabled boolean null default true,
is_featured boolean null default false,
constraint service_catalog_category_id_fkey foreign KEY (category_id) references template.ticket_categories (id) on delete set null,
constraint service_catalog_knowledge_article_id_fkey foreign KEY (knowledge_article_id) references template.knowledge_articles (id) on delete set null
) TABLESPACE pg_default;

create index IF not exists idx_service_catalog_active on template.service_catalog using btree (is_active) TABLESPACE pg_default
where
(is_active = true);

create index IF not exists idx_service_catalog_category on template.service_catalog using btree (category_id) TABLESPACE pg_default;

create index IF not exists idx_service_catalog_name_search on template.service_catalog using gin (
to_tsvector('arabic'::regconfig, (service_name_ar)::text)
) TABLESPACE pg_default;

create index IF not exists idx_service_catalog_section on template.service_catalog using btree (section_code) TABLESPACE pg_default;

create index IF not exists idx_service_catalog_section_active on template.service_catalog using btree (section_code, is_active) TABLESPACE pg_default
where
(is_active = true);

create unique INDEX IF not exists service_catalog_pkey on template.service_catalog using btree (id) TABLESPACE pg_default;

create index IF not exists idx_service_catalog_featured on template.service_catalog using btree (is_featured) TABLESPACE pg_default
where
(
(is_active = true)
and (is_featured = true)
);

create trigger tr_service_catalog_updated_at BEFORE
update on template.service_catalog for EACH row
execute FUNCTION template.update_service_catalog_updated_at ();

| function_name | ddl_to_run  
| admin_create_product | CREATE OR REPLACE FUNCTION public.admin_create_product(p_tenant_id uuid, p_name_ar character varying, p_name_en character varying DEFAULT NULL::character varying, p_description_ar text DEFAULT NULL::text, p_description_en text DEFAULT NULL::text, p_short_description_ar character varying DEFAULT NULL::character varying, p_category_id uuid DEFAULT NULL::uuid, p_price numeric DEFAULT NULL::numeric, p_sale_price numeric DEFAULT NULL::numeric, p_currency character varying DEFAULT 'SAR'::character varying, p_thumbnail_url text DEFAULT NULL::text, p_images jsonb DEFAULT '[]'::jsonb, p_video_url text DEFAULT NULL::text, p_sku character varying DEFAULT NULL::character varying, p_stock_quantity integer DEFAULT 0, p_track_inventory boolean DEFAULT false, p_low_stock_threshold integer DEFAULT 5, p_tags jsonb DEFAULT '[]'::jsonb, p_specifications jsonb DEFAULT '[]'::jsonb, p_is_featured boolean DEFAULT false, p_is_active boolean DEFAULT true, p_display_order integer DEFAULT 0)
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
            thumbnail_url, images, video_url,
            sku, stock_quantity, track_inventory, low_stock_threshold,
            tags, specifications, is_featured, is_active, display_order
        ) VALUES (
            $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21
        )
        RETURNING id
    $q$, v_schema_name)
    INTO v_product_id
    USING p_name_ar, p_name_en, p_description_ar, p_description_en, p_short_description_ar,
          p_category_id, p_price, p_sale_price, p_currency,
          p_thumbnail_url, p_images, p_video_url,
          p_sku, p_stock_quantity, p_track_inventory, p_low_stock_threshold,
          p_tags, p_specifications, p_is_featured, p_is_active, p_display_order;

    RETURN jsonb_build_object('success', true, 'id', v_product_id);

END;
$function$
; |
| admin_create_product_category | CREATE OR REPLACE FUNCTION public.admin_create_product_category(p_tenant_id uuid, p_name_ar character varying, p_name_en character varying DEFAULT NULL::character varying, p_description_ar text DEFAULT NULL::text, p_description_en text DEFAULT NULL::text, p_parent_id uuid DEFAULT NULL::uuid, p_icon character varying DEFAULT NULL::character varying, p_color character varying DEFAULT NULL::character varying, p_image_url text DEFAULT NULL::text, p_display_order integer DEFAULT 0, p_is_featured boolean DEFAULT false, p_is_active boolean DEFAULT true, p_metadata jsonb DEFAULT '{}'::jsonb)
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
            parent_id, icon, color, image_url,
            display_order, is_featured, is_active, metadata
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
        RETURNING id
    $q$, v_schema_name)
    INTO v_category_id
    USING p_name_ar, p_name_en, p_description_ar, p_description_en,
          p_parent_id, p_icon, p_color, p_image_url,
          p_display_order, p_is_featured, p_is_active, p_metadata;

    RETURN jsonb_build_object('success', true, 'id', v_category_id);

END;
$function$
; |
| admin_delete_product | CREATE OR REPLACE FUNCTION public.admin_delete_product(p_tenant_id uuid, p_product_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
v_schema_name TEXT;
v_deleted_count INT;
BEGIN
SELECT schema_name INTO v_schema_name
FROM public.tenants WHERE id = p_tenant_id;

    IF v_schema_name IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Tenant not found');
    END IF;

    EXECUTE format('DELETE FROM %I.products WHERE id = $1', v_schema_name)
    USING p_product_id;

    GET DIAGNOSTICS v_deleted_count = ROW_COUNT;

    IF v_deleted_count = 0 THEN
        RETURN jsonb_build_object('success', false, 'error', 'Product not found');
    END IF;

    RETURN jsonb_build_object('success', true);

END;
$function$
; |
| admin_delete_product_category | CREATE OR REPLACE FUNCTION public.admin_delete_product_category(p_tenant_id uuid, p_category_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
v_schema_name TEXT;
v_deleted_count INT;
BEGIN
SELECT schema_name INTO v_schema_name
FROM public.tenants WHERE id = p_tenant_id;

    IF v_schema_name IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Tenant not found');
    END IF;

    EXECUTE format('DELETE FROM %I.product_categories WHERE id = $1', v_schema_name)
    USING p_category_id;

    GET DIAGNOSTICS v_deleted_count = ROW_COUNT;

    IF v_deleted_count = 0 THEN
        RETURN jsonb_build_object('success', false, 'error', 'Category not found');
    END IF;

    RETURN jsonb_build_object('success', true);

END;
$function$
; |
| admin_delete_tenant_service | CREATE OR REPLACE FUNCTION public.admin_delete_tenant_service(p_tenant_id uuid, p_service_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
v_schema text;
v_in_use boolean;
BEGIN
SELECT schema_name INTO v_schema FROM public.tenants WHERE id = p_tenant_id;
IF v_schema IS NULL THEN
RETURN jsonb_build_object('success', false, 'error', 'Tenant not found');
END IF;

    -- Check if service is in use by tickets
    EXECUTE format('SELECT EXISTS(SELECT 1 FROM %I.tickets WHERE service_catalog_id = $1)', v_schema)
    INTO v_in_use USING p_service_id;

    IF v_in_use THEN
        RETURN jsonb_build_object('success', false, 'error', 'Service is linked to tickets and cannot be deleted');
    END IF;

    EXECUTE format('DELETE FROM %I.service_catalog WHERE id = $1', v_schema)
    USING p_service_id;

    RETURN jsonb_build_object('success', true);

EXCEPTION WHEN OTHERS THEN
RETURN jsonb_build_object('success', false, 'error', SQLERRM);
END;
$function$
; |
| admin_get_product_category_by_id | CREATE OR REPLACE FUNCTION public.admin_get_product_category_by_id(p_tenant_id uuid, p_category_id uuid)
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
                'image_url', c.image_url,
                'display_order', c.display_order,
                'is_featured', c.is_featured,
                'is_active', c.is_active,
                'metadata', c.metadata,
                'created_at', c.created_at,
                'updated_at', c.updated_at
            )
        )
        FROM %I.product_categories c
        WHERE c.id = $1
    $q$, v_schema_name)
    INTO v_result
    USING p_category_id;

    IF v_result->'data' IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Category not found');
    END IF;

    RETURN v_result;

END;
$function$
; |
| admin_get_tenant_service_by_id | CREATE OR REPLACE FUNCTION public.admin_get_tenant_service_by_id(p_tenant_id uuid, p_service_id uuid)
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
                'thumbnail_url', s.thumbnail_url,
                'images', s.images,
                'video_url', s.video_url,
                'gallery_enabled', s.gallery_enabled,
                'is_featured', s.is_featured,
                'is_active', s.is_active,
                'display_order', s.display_order,
                'created_at', s.created_at,
                'updated_at', s.updated_at
            )
        )
        FROM %I.service_catalog s
        LEFT JOIN %I.ticket_categories tc ON s.category_id = tc.id
        WHERE s.id = $1
    $q$, v_schema_name, v_schema_name)
    INTO v_result
    USING p_service_id;

    IF v_result->'data' IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Service not found');
    END IF;

    RETURN v_result;

END;
$function$
; |
| admin_get_tenant_services | CREATE OR REPLACE FUNCTION public.admin_get_tenant_services(p_tenant_id uuid, p_active_only boolean DEFAULT false, p_section_code character varying DEFAULT NULL::character varying, p_search_term text DEFAULT NULL::text)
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
                    'thumbnail_url', s.thumbnail_url,
                    'images', s.images,
                    'video_url', s.video_url,
                    'gallery_enabled', s.gallery_enabled,
                    'is_featured', s.is_featured,
                    'is_active', s.is_active,
                    'display_order', s.display_order,
                    'created_at', s.created_at
                ) ORDER BY s.section_code, s.display_order, s.service_name_ar
            ), '[]'::jsonb)
        )
        FROM %I.service_catalog s
        LEFT JOIN %I.ticket_categories tc ON s.category_id = tc.id
        WHERE ($1 = false OR s.is_active = true)
        AND ($2 IS NULL OR s.section_code = $2)
        AND ($3 IS NULL OR s.service_name_ar ILIKE '%%' || $3 || '%%' OR s.description_ar ILIKE '%%' || $3 || '%%')
    $q$, v_schema_name, v_schema_name)
    INTO v_result
    USING p_active_only, p_section_code, p_search_term;

    RETURN v_result;

END;
$function$
; |
| admin_update_product | CREATE OR REPLACE FUNCTION public.admin_update_product(p_tenant_id uuid, p_product_id uuid, p_data jsonb)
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
    IF p_data ? 'thumbnail_url' THEN
        v_set_clauses := array_append(v_set_clauses, format('thumbnail_url = %L', p_data->>'thumbnail_url'));
    END IF;
    IF p_data ? 'images' THEN
        v_set_clauses := array_append(v_set_clauses, format('images = %L::jsonb', p_data->'images'));
    END IF;
    IF p_data ? 'video_url' THEN
        v_set_clauses := array_append(v_set_clauses, format('video_url = %L', p_data->>'video_url'));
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
$function$
; |
| admin_update_product_category | CREATE OR REPLACE FUNCTION public.admin_update_product_category(p_tenant_id uuid, p_category_id uuid, p_data jsonb)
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
    IF p_data ? 'image_url' THEN
        v_set_clauses := array_append(v_set_clauses, format('image_url = %L', p_data->>'image_url'));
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
$function$
; |
| admin_update_tenant_service | CREATE OR REPLACE FUNCTION public.admin_update_tenant_service(p_tenant_id uuid, p_service_id uuid, p_data jsonb)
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
    -- FIX: Handle NULL for fees_amount properly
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
    -- FIX: Handle NULL for duration_hours properly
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
    -- FIX: Handle boolean fields with explicit true/false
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

    -- Media columns
    IF p_data ? 'thumbnail_url' THEN
        v_set_clauses := array_append(v_set_clauses, format('thumbnail_url = %L', p_data->>'thumbnail_url'));
    END IF;
    IF p_data ? 'images' THEN
        v_set_clauses := array_append(v_set_clauses, format('images = %L::jsonb', p_data->'images'));
    END IF;
    IF p_data ? 'video_url' THEN
        v_set_clauses := array_append(v_set_clauses, format('video_url = %L', p_data->>'video_url'));
    END IF;
    IF p_data ? 'gallery_enabled' THEN
        v_set_clauses := array_append(v_set_clauses,
            CASE WHEN (p_data->>'gallery_enabled')::BOOLEAN
                 THEN 'gallery_enabled = true'
                 ELSE 'gallery_enabled = false'
            END);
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
$function$
; |
| create_service_catalog_entry | CREATE OR REPLACE FUNCTION public.create_service_catalog_entry(p_tenant_id uuid, p_section_code character varying, p_section_name_ar character varying, p_service_name_ar character varying, p_description_ar text DEFAULT NULL::text, p_conditions jsonb DEFAULT '[]'::jsonb, p_required_documents jsonb DEFAULT '[]'::jsonb, p_fees_text character varying DEFAULT NULL::character varying, p_fees_amount integer DEFAULT NULL::integer, p_duration_text character varying DEFAULT NULL::character varying, p_duration_hours integer DEFAULT NULL::integer, p_workflow jsonb DEFAULT '[]'::jsonb, p_agency_name_ar character varying DEFAULT NULL::character varying, p_legal_reference text DEFAULT NULL::text, p_category_id uuid DEFAULT NULL::uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
v_schema TEXT;
v_service_id UUID;
BEGIN
SELECT schema_name INTO v_schema FROM public.tenants WHERE id = p_tenant_id;

    IF v_schema IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Tenant not found');
    END IF;

    EXECUTE format('
        INSERT INTO %I.service_catalog
        (section_code, section_name_ar, service_name_ar, description_ar, conditions,
         required_documents, fees_text, fees_amount, duration_text,
         duration_hours, workflow, agency_name_ar, legal_reference, category_id)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
        RETURNING id
    ', v_schema)
    INTO v_service_id
    USING p_section_code, p_section_name_ar, p_service_name_ar, p_description_ar,
          p_conditions, p_required_documents, p_fees_text, p_fees_amount,
          p_duration_text, p_duration_hours, p_workflow, p_agency_name_ar,
          p_legal_reference, p_category_id;

    RETURN jsonb_build_object('success', true, 'id', v_service_id);

EXCEPTION WHEN OTHERS THEN
RETURN jsonb_build_object('success', false, 'error', SQLERRM);
END;
$function$
; |
| create_service_catalog_entry | CREATE OR REPLACE FUNCTION public.create_service_catalog_entry(p_tenant_id uuid, p_section_code character varying, p_section_name_ar character varying, p_service_name_ar character varying, p_description_ar text DEFAULT NULL::text, p_conditions jsonb DEFAULT '[]'::jsonb, p_required_documents jsonb DEFAULT '[]'::jsonb, p_fees_text character varying DEFAULT NULL::character varying, p_fees_amount integer DEFAULT NULL::integer, p_duration_text character varying DEFAULT NULL::character varying, p_duration_hours integer DEFAULT NULL::integer, p_workflow jsonb DEFAULT '[]'::jsonb, p_agency_name_ar character varying DEFAULT NULL::character varying, p_legal_reference text DEFAULT NULL::text, p_category_id uuid DEFAULT NULL::uuid, p_thumbnail_url text DEFAULT NULL::text, p_images jsonb DEFAULT '[]'::jsonb, p_video_url text DEFAULT NULL::text, p_gallery_enabled boolean DEFAULT true, p_is_featured boolean DEFAULT false)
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
            legal_reference, category_id,
            thumbnail_url, images, video_url, gallery_enabled, is_featured
        ) VALUES (
            $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14,
            $15, $16, $17, $18, $19
        )
        RETURNING id
    $q$, v_schema_name)
    INTO v_service_id
    USING p_section_code, p_section_name_ar, p_service_name_ar, p_description_ar,
          p_conditions, p_required_documents, p_fees_text, p_fees_amount,
          p_duration_text, p_duration_hours, p_workflow, p_agency_name_ar,
          p_legal_reference, p_category_id,
          p_thumbnail_url, p_images, p_video_url, p_gallery_enabled, p_is_featured;

    RETURN jsonb_build_object('success', true, 'id', v_service_id);

END;
$function$
; |
| get_tenant_product_categories | CREATE OR REPLACE FUNCTION public.get_tenant_product_categories(p_tenant_id uuid, p_parent_id uuid DEFAULT NULL::uuid, p_include_inactive boolean DEFAULT false, p_fetch_all boolean DEFAULT false)
RETURNS TABLE(id uuid, parent_id uuid, name_ar character varying, name_en character varying, description_ar text, icon character varying, color character varying, image_url text, display_order integer, is_featured boolean, is_active boolean, product_count bigint, children_count bigint)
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
$function$
; |
| get_tenant_product_detail | CREATE OR REPLACE FUNCTION public.get_tenant_product_detail(p_tenant_id uuid, p_product_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
v_schema_name TEXT;
v_result JSONB;
BEGIN
SELECT schema_name INTO v_schema_name
FROM public.tenants WHERE id = p_tenant_id AND status = 'active';

    IF v_schema_name IS NULL THEN
        RETURN jsonb_build_object('error', 'Tenant not found or inactive');
    END IF;

    EXECUTE format(
        'SELECT %I.get_product_detail($1)',
        v_schema_name
    ) INTO v_result
    USING p_product_id;

    RETURN v_result;

END;
$function$
; |
| search_tenant_products | CREATE OR REPLACE FUNCTION public.search_tenant_products(p_tenant_id uuid, p_query text DEFAULT NULL::text, p_category_id uuid DEFAULT NULL::uuid, p_featured_only boolean DEFAULT false, p_min_price numeric DEFAULT NULL::numeric, p_max_price numeric DEFAULT NULL::numeric, p_max_results integer DEFAULT 10)
RETURNS TABLE(id uuid, name_ar character varying, name_en character varying, category_id uuid, category_name_ar character varying, price numeric, sale_price numeric, currency character varying, thumbnail_url text, is_featured boolean, stock_quantity integer, relevance_score double precision)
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
$function$
; |

| function_name          | ddl_to_run                                                                                                                                                                   |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| get_product_categories | CREATE OR REPLACE FUNCTION template.get_product_categories(p_parent_id uuid DEFAULT NULL::uuid, p_include_inactive boolean DEFAULT false, p_fetch_all boolean DEFAULT false) |

RETURNS TABLE(id uuid, parent_id uuid, name_ar character varying, name_en character varying, description_ar text, icon character varying, color character varying, image_url text, display_order integer, is_featured boolean, is_active boolean, product_count bigint, children_count bigint)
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
c.image_url,
c.display_order,
c.is_featured,
c.is_active,
(SELECT COUNT(_) FROM template.products p WHERE p.category_id = c.id AND p.is_active = true) AS product_count,
(SELECT COUNT(_) FROM template.product_categories cc WHERE cc.parent_id = c.id) AS children_count
FROM template.product_categories c
WHERE (p_include_inactive OR c.is_active = true)
AND (
p_fetch_all = true
OR (p_parent_id IS NULL AND c.parent_id IS NULL)
OR (p_parent_id IS NOT NULL AND c.parent_id = p_parent_id)
)
ORDER BY c.display_order, c.name_ar;
END;
$function$
; |
| get_product_detail | CREATE OR REPLACE FUNCTION template.get_product_detail(p_product_id uuid)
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
'thumbnail_url', p.thumbnail_url,
'images', p.images,
'video_url', p.video_url,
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
'updated_at', p.updated_at
) INTO v_result
FROM template.products p
LEFT JOIN template.product_categories pc ON p.category_id = pc.id
WHERE p.id = p_product_id;

            IF v_result IS NULL THEN
                RETURN jsonb_build_object('error', 'Product not found');
            END IF;

            RETURN v_result;
        END;
        $function$

; |
| search_products | CREATE OR REPLACE FUNCTION template.search_products(p_query text DEFAULT NULL::text, p_category_id uuid DEFAULT NULL::uuid, p_featured_only boolean DEFAULT false, p_min_price numeric DEFAULT NULL::numeric, p_max_price numeric DEFAULT NULL::numeric, p_max_results integer DEFAULT 10)
RETURNS TABLE(id uuid, name_ar character varying, name_en character varying, category_id uuid, category_name_ar character varying, price numeric, sale_price numeric, currency character varying, thumbnail_url text, is_featured boolean, stock_quantity integer, relevance_score double precision)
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
p.thumbnail_url,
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
$function$
; |
