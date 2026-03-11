-- Migration: Fix get_product_categories to support fetching ALL categories
-- This adds a p_fetch_all parameter to allow fetching all categories regardless of hierarchy
-- Also fixes operator precedence bug in WHERE clause

-- 1. Drop the old function signature first to avoid ambiguity
DROP FUNCTION IF EXISTS public.get_tenant_product_categories(UUID, UUID, BOOLEAN);

-- 2. Create the updated public wrapper function with new parameter
CREATE OR REPLACE FUNCTION public.get_tenant_product_categories(
    p_tenant_id UUID,
    p_parent_id UUID DEFAULT NULL,
    p_include_inactive BOOLEAN DEFAULT FALSE,
    p_fetch_all BOOLEAN DEFAULT FALSE
) RETURNS TABLE (
    id uuid,
    parent_id uuid,
    name_ar varchar,
    name_en varchar,
    description_ar text,
    icon varchar,
    color varchar,
    image_url text,
    display_order integer,
    is_featured boolean,
    is_active boolean,
    product_count bigint,
    children_count bigint
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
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
$$;

GRANT EXECUTE ON FUNCTION public.get_tenant_product_categories TO authenticated;

-- 3. Update tenant schema functions for all active tenants
DO $$
DECLARE
    v_tenant RECORD;
BEGIN
    FOR v_tenant IN 
        SELECT schema_name FROM public.tenants WHERE status = 'active'
    LOOP
        EXECUTE format($func$
            CREATE OR REPLACE FUNCTION %I.get_product_categories(
                p_parent_id uuid DEFAULT NULL,
                p_include_inactive boolean DEFAULT false,
                p_fetch_all boolean DEFAULT false
            ) RETURNS TABLE (
                id uuid,
                parent_id uuid,
                name_ar varchar,
                name_en varchar,
                description_ar text,
                icon varchar,
                color varchar,
                image_url text,
                display_order integer,
                is_featured boolean,
                is_active boolean,
                product_count bigint,
                children_count bigint
            )
            LANGUAGE plpgsql
            SECURITY DEFINER
            AS $inner$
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
                    (SELECT COUNT(*) FROM %I.products p WHERE p.category_id = c.id AND p.is_active = true) AS product_count,
                    (SELECT COUNT(*) FROM %I.product_categories cc WHERE cc.parent_id = c.id) AS children_count
                FROM %I.product_categories c
                WHERE (p_include_inactive OR c.is_active = true)
                AND (
                    p_fetch_all = true
                    OR (p_parent_id IS NULL AND c.parent_id IS NULL)
                    OR (p_parent_id IS NOT NULL AND c.parent_id = p_parent_id)
                )
                ORDER BY c.display_order, c.name_ar;
            END;
            $inner$
        $func$, v_tenant.schema_name, v_tenant.schema_name, v_tenant.schema_name, v_tenant.schema_name);
        
        RAISE NOTICE 'Updated get_product_categories for tenant: %', v_tenant.schema_name;
    END LOOP;
END;
$$;
