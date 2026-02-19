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
    v_config RECORD;
    v_sections JSONB;
BEGIN
    -- Get the config for this tenant
    SELECT * INTO v_config
    FROM public.landing_page_configs
    WHERE tenant_id = p_tenant_id;

    -- No config found → return empty structure
    IF NOT FOUND THEN
        RETURN jsonb_build_object(
            'config', NULL,
            'sections', '[]'::jsonb
        );
    END IF;

    -- Get all sections ordered by display_order
    SELECT COALESCE(jsonb_agg(
        jsonb_build_object(
            'id', s.id,
            'config_id', s.config_id,
            'section_type', s.section_type,
            'section_key', s.section_key,
            'is_visible', s.is_visible,
            'display_order', s.display_order,
            'content', s.content,
            'style_overrides', s.style_overrides,
            'created_at', s.created_at,
            'updated_at', s.updated_at
        ) ORDER BY s.display_order
    ), '[]'::jsonb) INTO v_sections
    FROM public.landing_page_sections s
    WHERE s.config_id = v_config.id;

    -- Return combined result
    RETURN jsonb_build_object(
        'config', jsonb_build_object(
            'id', v_config.id,
            'tenant_id', v_config.tenant_id,
            'logo_url', v_config.logo_url,
            'logo_position', v_config.logo_position,
            'color_primary', v_config.color_primary,
            'color_secondary', v_config.color_secondary,
            'color_accent', v_config.color_accent,
            'color_background', v_config.color_background,
            'font_family', v_config.font_family,
            'page_title', v_config.page_title,
            'meta_description', v_config.meta_description,
            'meta_keywords', v_config.meta_keywords,
            'cta_enabled', v_config.cta_enabled,
            'cta_text', v_config.cta_text,
            'cta_url', v_config.cta_url,
            'cta_style', v_config.cta_style,
            'cta_size', v_config.cta_size,
            'status', v_config.status,
            'published_at', v_config.published_at,
            'created_at', v_config.created_at,
            'updated_at', v_config.updated_at
        ),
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
    v_config RECORD;
    v_sections JSONB;
BEGIN
    -- Step 1: Resolve subdomain → tenant
    SELECT id, name, subdomain INTO v_tenant
    FROM public.tenants
    WHERE subdomain = p_tenant_subdomain
      AND status = 'active';

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Tenant not found or inactive';
    END IF;

    -- Step 2: Get published config only
    SELECT * INTO v_config
    FROM public.landing_page_configs
    WHERE tenant_id = v_tenant.id
      AND status = 'published';

    -- No published config → return NULL
    IF NOT FOUND THEN
        RETURN NULL;
    END IF;

    -- Step 3: Get visible sections only
    SELECT COALESCE(jsonb_agg(
        jsonb_build_object(
            'id', s.id,
            'config_id', s.config_id,
            'section_type', s.section_type,
            'section_key', s.section_key,
            'is_visible', s.is_visible,
            'display_order', s.display_order,
            'content', s.content,
            'style_overrides', s.style_overrides,
            'created_at', s.created_at,
            'updated_at', s.updated_at
        ) ORDER BY s.display_order
    ), '[]'::jsonb) INTO v_sections
    FROM public.landing_page_sections s
    WHERE s.config_id = v_config.id
      AND s.is_visible = TRUE;

    -- Return combined result
    RETURN jsonb_build_object(
        'config', jsonb_build_object(
            'id', v_config.id,
            'tenant_id', v_config.tenant_id,
            'tenant_name', v_tenant.name,
            'tenant_subdomain', v_tenant.subdomain,
            'logo_url', v_config.logo_url,
            'logo_position', v_config.logo_position,
            'color_primary', v_config.color_primary,
            'color_secondary', v_config.color_secondary,
            'color_accent', v_config.color_accent,
            'color_background', v_config.color_background,
            'font_family', v_config.font_family,
            'page_title', v_config.page_title,
            'meta_description', v_config.meta_description,
            'meta_keywords', v_config.meta_keywords,
            'cta_enabled', v_config.cta_enabled,
            'cta_text', v_config.cta_text,
            'cta_url', v_config.cta_url,
            'cta_style', v_config.cta_style,
            'cta_size', v_config.cta_size,
            'status', v_config.status,
            'published_at', v_config.published_at,
            'created_at', v_config.created_at,
            'updated_at', v_config.updated_at
        ),
        'sections', v_sections
    );
END;
$$;


-- ─────────────────────────────────────────────────────
-- 4.3  initialize_tenant_landing_page(p_tenant_id UUID) → UUID
-- Create default draft landing page with 3 Arabic sections
-- ─────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.initialize_tenant_landing_page(p_tenant_id UUID)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_config_id UUID;
BEGIN
    -- Insert config using DB column defaults for colors
    INSERT INTO public.landing_page_configs (tenant_id, status)
    VALUES (p_tenant_id, 'draft')
    RETURNING id INTO v_config_id;

    -- Insert 3 default sections
    INSERT INTO public.landing_page_sections (config_id, section_type, section_key, is_visible, display_order, content)
    VALUES
        (v_config_id, 'hero', 'hero_main', TRUE, 1,
         '{"heading": "مرحباً بك", "subheading": "نقدم لك أفضل الخدمات"}'::jsonb),
        (v_config_id, 'features', 'features_main', TRUE, 2,
         '{"heading": "مميزاتنا", "items": []}'::jsonb),
        (v_config_id, 'contact', 'contact_main', TRUE, 3,
         '{"heading": "تواصل معنا"}'::jsonb);

    RETURN v_config_id;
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
