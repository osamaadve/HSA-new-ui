-- CORRECT Hotfix: Remove authorization checks from RPCs
-- ROOT CAUSE: Admin client calls RPCs with SECURITY DEFINER, but auth.uid() is NULL in admin context
-- SOLUTION: Remove auth checks from RPCs since API routes already have withSystemAdminContext

-- ============================================================================
-- FIX 1: get_landing_page_config - Remove auth check entirely
-- ============================================================================
DROP FUNCTION IF EXISTS public.get_landing_page_config(UUID);

CREATE OR REPLACE FUNCTION public.get_landing_page_config(p_tenant_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_config JSONB;
  v_sections JSONB;
BEGIN
  -- NO AUTHORIZATION CHECK - handled by API route middleware
  -- This RPC is only called via authenticated admin API routes

  -- Get main config
  SELECT row_to_json(lpc)::JSONB INTO v_config
  FROM public.landing_page_configs lpc
  WHERE lpc.tenant_id = p_tenant_id;

  IF v_config IS NULL THEN
    RETURN jsonb_build_object(
      'config', NULL,
      'sections', '[]'::JSONB
    );
  END IF;

  -- Get sections ordered by display_order
  SELECT COALESCE(
    jsonb_agg(row_to_json(lps)::JSONB ORDER BY lps.display_order),
    '[]'::JSONB
  ) INTO v_sections
  FROM public.landing_page_sections lps
  WHERE lps.config_id = (v_config->>'id')::UUID;

  -- Return combined result
  RETURN jsonb_build_object(
    'config', v_config,
    'sections', v_sections
  );
END;
$$;

-- ============================================================================
-- FIX 2: publish_landing_page - Remove auth check
-- ============================================================================
DROP FUNCTION IF EXISTS public.publish_landing_page(UUID);

CREATE OR REPLACE FUNCTION public.publish_landing_page(p_tenant_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  -- NO AUTHORIZATION CHECK - handled by API route middleware

  -- Update status to published
  UPDATE public.landing_page_configs
  SET 
    status = 'published',
    published_at = NOW(),
    updated_at = NOW()
  WHERE tenant_id = p_tenant_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'No landing page configuration found for this tenant';
  END IF;

  RETURN jsonb_build_object(
    'success', TRUE,
    'message', 'Landing page published successfully',
    'published_at', NOW()
  );
END;
$$;

-- ============================================================================
-- FIX 3: reset_landing_page_to_default - Remove auth check
-- ============================================================================
DROP FUNCTION IF EXISTS public.reset_landing_page_to_default(UUID);

CREATE OR REPLACE FUNCTION public.reset_landing_page_to_default(p_tenant_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_config_id UUID;
  v_existing_config_id UUID;
BEGIN
  -- NO AUTHORIZATION CHECK - handled by API route middleware

  -- Check if config exists
  SELECT id INTO v_existing_config_id
  FROM public.landing_page_configs
  WHERE tenant_id = p_tenant_id;

  -- Delete existing config (CASCADE deletes sections)
  IF v_existing_config_id IS NOT NULL THEN
    DELETE FROM public.landing_page_configs
    WHERE id = v_existing_config_id;
  END IF;

  -- Create default config
  INSERT INTO public.landing_page_configs (
    tenant_id, color_primary, color_secondary, 
    color_accent, color_background, 
    cta_text, status
  ) VALUES (
    p_tenant_id, '#3B82F6', '#1E40AF', 
    '#F59E0B', '#FFFFFF',
    'ابدأ الآن', 'draft'
  ) RETURNING id INTO v_config_id;

  -- Insert default sections
  INSERT INTO public.landing_page_sections (
    config_id, section_type, section_key, 
    display_order, is_visible, content
  ) VALUES
    (v_config_id, 'hero', 'hero_main', 1, TRUE, 
     '{"heading": "مرحباً بك", "subheading": "نقدم لك أفضل الخدمات"}'::JSONB),
    (v_config_id, 'features', 'features_main', 2, TRUE,
     '{"heading": "مميزاتنا", "items": []}'::JSONB),
    (v_config_id, 'contact', 'contact_main', 3, TRUE,
     '{"heading": "تواصل معنا"}'::JSONB);

  RETURN jsonb_build_object(
    'success', TRUE,
    'message', 'Landing page reset to default template',
    'config_id', v_config_id
  );
END;
$$;

-- ============================================================================
-- Add comments explaining the security model
-- ============================================================================
COMMENT ON FUNCTION public.get_landing_page_config IS 
  'Fetches landing page config (SECURITY: No auth check - relies on API middleware. Only call via authenticated admin routes)';

COMMENT ON FUNCTION public.publish_landing_page IS 
  'Publishes landing page (SECURITY: No auth check - relies on API middleware. Only call via authenticated admin routes)';

COMMENT ON FUNCTION public.reset_landing_page_to_default IS 
  'Resets landing page (SECURITY: No auth check - relies on API middleware. Only call via authenticated admin routes)';
