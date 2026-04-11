-- =====================================================
-- Landing Page RPC Functions
-- Created: 2026-02-18
-- Based on: Doc/Feature_Integration_Guides/08_Landing_Page_Analysis.md §4
-- =====================================================

-- ─────────────────────────────────────────────────────
-- 4.7  update_landing_page_updated_at() — Trigger
-- ─────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.update_landing_page_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Create triggers if they don't already exist
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_trigger WHERE tgname = 'landing_page_configs_updated_at'
    ) THEN
        CREATE TRIGGER landing_page_configs_updated_at
            BEFORE UPDATE ON public.landing_page_configs
            FOR EACH ROW
            EXECUTE FUNCTION public.update_landing_page_updated_at();
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_trigger WHERE tgname = 'landing_page_sections_updated_at'
    ) THEN
        CREATE TRIGGER landing_page_sections_updated_at
            BEFORE UPDATE ON public.landing_page_sections
            FOR EACH ROW
            EXECUTE FUNCTION public.update_landing_page_updated_at();
    END IF;
END $$;


-- ─────────────────────────────────────────────────────
-- 4.1  get_landing_page_config(p_tenant_id UUID) → JSONB
-- Admin: fetch full config with ALL sections (any status)
-- ─────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.get_landing_page_config(p_tenant_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_config JSONB;
    v_sections JSONB;
    v_config_id UUID;
BEGIN
    -- Get the config ID for this tenant
    SELECT id INTO v_config_id
    FROM public.landing_page_configs
    WHERE tenant_id = p_tenant_id;

    -- No config found → return empty structure
    IF NOT FOUND THEN
        RETURN jsonb_build_object(
            'config', NULL,
            'sections', '[]'::jsonb
        );
    END IF;

    -- Use to_jsonb() to automatically capture ALL columns including:
    -- theme_settings, header_settings, footer_settings, banner_settings
    SELECT to_jsonb(c) INTO v_config
    FROM public.landing_page_configs c
    WHERE c.tenant_id = p_tenant_id;

    -- Get all sections ordered by display_order
    SELECT COALESCE(jsonb_agg(
        to_jsonb(s) ORDER BY s.display_order
    ), '[]'::jsonb) INTO v_sections
    FROM public.landing_page_sections s
    WHERE s.config_id = v_config_id;

    -- Return combined result
    RETURN jsonb_build_object(
        'config', v_config,
        'sections', v_sections
    );
END;
$$;


-- ─────────────────────────────────────────────────────
-- 4.2  get_published_landing_page(p_tenant_subdomain TEXT) → JSONB
-- Public: fetch only published config + visible sections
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
    SELECT id, name, subdomain INTO v_tenant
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

    -- Step 3: Get config with ALL columns via to_jsonb() + tenant info
    SELECT to_jsonb(c) || jsonb_build_object(
        'tenant_name', v_tenant.name,
        'tenant_subdomain', v_tenant.subdomain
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


-- ─────────────────────────────────────────────────────
-- 4.3  initialize_tenant_landing_page(p_tenant_id UUID) → UUID
-- Create default draft landing page with 3 Arabic sections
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
    SELECT id, name, subdomain INTO v_tenant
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

    -- Step 3: Get config with ALL columns via to_jsonb() + tenant info
    SELECT to_jsonb(c) || jsonb_build_object(
        'tenant_name', v_tenant.name,
        'tenant_subdomain', v_tenant.subdomain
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


-- ─────────────────────────────────────────────────────
-- 4.4  publish_landing_page(p_tenant_id UUID) → JSONB
-- Transition from draft to published
-- ─────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.publish_landing_page(p_tenant_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_published_at TIMESTAMPTZ;
BEGIN
    v_published_at := NOW();

    UPDATE public.landing_page_configs
    SET status = 'published',
        published_at = v_published_at
    WHERE tenant_id = p_tenant_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Landing page config not found for tenant %', p_tenant_id;
    END IF;

    RETURN jsonb_build_object(
        'success', TRUE,
        'message', 'Landing page published successfully',
        'published_at', v_published_at
    );
END;
$$;


-- ─────────────────────────────────────────────────────
-- 4.5  reset_landing_page_to_default(p_tenant_id UUID) → JSONB
-- Delete existing config (CASCADE) and recreate with explicit defaults
-- ─────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.reset_landing_page_to_default(p_tenant_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_config_id UUID;
BEGIN
    -- Delete existing config (CASCADE removes sections)
    DELETE FROM public.landing_page_configs
    WHERE tenant_id = p_tenant_id;

    -- Insert with explicit default color values
    INSERT INTO public.landing_page_configs (
        tenant_id, status,
        color_primary, color_secondary, color_accent, color_background,
        font_family, cta_enabled, cta_text, cta_style, cta_size
    ) VALUES (
        p_tenant_id, 'draft',
        '#3B82F6', '#1E40AF', '#F59E0B', '#FFFFFF',
        'Inter', TRUE, 'ابدأ الآن', 'primary', 'default'
    )
    RETURNING id INTO v_config_id;

    -- Insert same 3 default sections
    INSERT INTO public.landing_page_sections (config_id, section_type, section_key, is_visible, display_order, content)
    VALUES
        (v_config_id, 'hero', 'hero_main', TRUE, 1,
         '{"heading": "مرحباً بك", "subheading": "نقدم لك أفضل الخدمات"}'::jsonb),
        (v_config_id, 'features', 'features_main', TRUE, 2,
         '{"heading": "مميزاتنا", "items": []}'::jsonb),
        (v_config_id, 'contact', 'contact_main', TRUE, 3,
         '{"heading": "تواصل معنا"}'::jsonb);

    RETURN jsonb_build_object(
        'success', TRUE,
        'message', 'Landing page reset to default successfully',
        'config_id', v_config_id
    );
END;
$$;


-- ─────────────────────────────────────────────────────
-- 4.6  reorder_landing_page_sections(p_sections JSONB) → void
-- Atomically reorder all sections
-- Input: [{"id": "uuid", "display_order": 1}, ...]
-- ─────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.reorder_landing_page_sections(p_sections JSONB)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_section JSONB;
BEGIN
    FOR v_section IN SELECT * FROM jsonb_array_elements(p_sections)
    LOOP
        UPDATE public.landing_page_sections
        SET display_order = (v_section->>'display_order')::INTEGER,
            updated_at = NOW()
        WHERE id = (v_section->>'id')::UUID;
    END LOOP;
END;
$$;


-- ─────────────────────────────────────────────────────
-- Grant execute permissions
-- ─────────────────────────────────────────────────────
GRANT EXECUTE ON FUNCTION public.get_landing_page_config(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_landing_page_config(UUID) TO service_role;

GRANT EXECUTE ON FUNCTION public.get_published_landing_page(TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_published_landing_page(TEXT) TO service_role;
GRANT EXECUTE ON FUNCTION public.get_published_landing_page(TEXT) TO anon;

GRANT EXECUTE ON FUNCTION public.initialize_tenant_landing_page(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.initialize_tenant_landing_page(UUID) TO service_role;
