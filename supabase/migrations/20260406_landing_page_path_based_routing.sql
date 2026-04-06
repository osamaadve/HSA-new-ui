-- ═══════════════════════════════════════════════════════════════════════════
-- Path-Based Tenant Landing Page Routing
-- Date: 2026-04-06
-- 
-- Updates get_published_landing_page RPC to include custom_domain
-- in the response so the frontend can generate correct canonical URLs.
--
-- Routing change:
--   OLD: tenantsubdomain.platformdomain.com (subdomain-based)
--   NEW: platformdomain.com/tenantsubdomain (path-based)
--   Custom domain: tenantcustomdomain.com (unchanged)
-- ═══════════════════════════════════════════════════════════════════════════

-- ─────────────────────────────────────────────────────
-- Update get_published_landing_page to include custom_domain
-- ─────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.get_published_landing_page(p_tenant_subdomain TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_tenant RECORD;
    v_config JSONB;
    v_sections JSONB;
    v_config_id UUID;
BEGIN
    -- Step 1: Resolve subdomain → tenant
    SELECT id, name, subdomain, custom_domain INTO v_tenant
    FROM public.tenants
    WHERE subdomain = p_tenant_subdomain
      AND status = 'active';

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Tenant not found or inactive';
    END IF;

    -- Step 2: Get published config ID
    SELECT id INTO v_config_id
    FROM public.landing_page_configs
    WHERE tenant_id = v_tenant.id
      AND status = 'published';

    -- No published config → return NULL
    IF NOT FOUND THEN
        RETURN NULL;
    END IF;

    -- Step 3: Get config with ALL columns via to_jsonb() + tenant info + custom domain
    SELECT to_jsonb(c) || jsonb_build_object(
        'tenant_name', v_tenant.name,
        'tenant_subdomain', v_tenant.subdomain,
        'tenant_custom_domain', v_tenant.custom_domain
    ) INTO v_config
    FROM public.landing_page_configs c
    WHERE c.id = v_config_id;

    -- Step 4: Get visible sections only
    SELECT COALESCE(jsonb_agg(
        to_jsonb(s) ORDER BY s.display_order
    ), '[]'::jsonb) INTO v_sections
    FROM public.landing_page_sections s
    WHERE s.config_id = v_config_id
      AND s.is_visible = TRUE;

    -- Return combined result
    RETURN jsonb_build_object(
        'config', v_config,
        'sections', v_sections
    );
END;
$$;

-- Ensure permissions are granted
GRANT EXECUTE ON FUNCTION public.get_published_landing_page(TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_published_landing_page(TEXT) TO service_role;
GRANT EXECUTE ON FUNCTION public.get_published_landing_page(TEXT) TO anon;
