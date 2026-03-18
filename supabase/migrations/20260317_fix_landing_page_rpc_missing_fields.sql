-- ═══════════════════════════════════════════════════════════════════════════
-- Fix Landing Page RPC Missing JSONB Fields
-- Date: 2026-03-17
-- Reference: Doc/TENANT_LANDING_PAGE_GAP_ANALYSIS.md §2.1, §2.2, §5.3
-- 
-- Fixes:
--   1. get_landing_page_config - Add theme_settings, header_settings, 
--      footer_settings, banner_settings to output
--   2. get_published_landing_page - Same fix
--   3. initialize_tenant_landing_page - Use rich 8-section template
-- ═══════════════════════════════════════════════════════════════════════════

-- ─────────────────────────────────────────────────────
-- 1. Fix get_landing_page_config to include ALL columns
-- Using to_jsonb() for automatic capture of all columns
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
-- 2. Fix get_published_landing_page to include ALL columns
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
-- 3. Update initialize_tenant_landing_page to use rich template
-- Now creates 8 sections with default settings (same as reset)
-- ─────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.initialize_tenant_landing_page(p_tenant_id UUID)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_config_id UUID;
    v_tenant_name TEXT;
BEGIN
    -- Check if config already exists
    SELECT id INTO v_config_id
    FROM public.landing_page_configs
    WHERE tenant_id = p_tenant_id;
    
    IF FOUND THEN
        -- Config already exists, return existing ID
        RETURN v_config_id;
    END IF;

    -- Get tenant name for personalization
    SELECT name INTO v_tenant_name FROM public.tenants WHERE id = p_tenant_id;
    v_tenant_name := COALESCE(v_tenant_name, 'شركتنا');

    -- Insert config with default values and empty settings objects
    INSERT INTO public.landing_page_configs (
        tenant_id, status,
        color_primary, color_secondary, color_accent, color_background,
        font_family, cta_enabled, cta_text, cta_style, cta_size,
        page_title,
        theme_settings, header_settings, footer_settings, banner_settings
    ) VALUES (
        p_tenant_id, 'draft',
        '#3B82F6', '#1E40AF', '#F59E0B', '#FFFFFF',
        'Cairo', TRUE, 'ابدأ الآن', 'primary', 'default',
        v_tenant_name,
        '{}'::jsonb, '{}'::jsonb, '{}'::jsonb, '{}'::jsonb
    )
    RETURNING id INTO v_config_id;

    -- Insert 8 default sections with rich sample content
    INSERT INTO public.landing_page_sections (config_id, section_type, section_key, is_visible, display_order, content)
    VALUES
        -- Hero Section
        (v_config_id, 'hero', 'hero_main', TRUE, 1,
         jsonb_build_object(
            'heading', 'مرحباً بك في ' || v_tenant_name,
            'subheading', 'نقدم لك أفضل الخدمات والحلول المتكاملة لتلبية احتياجاتك'
         )),
        
        -- Features Section with sample items
        (v_config_id, 'features', 'features_main', TRUE, 2,
         jsonb_build_object(
            'heading', 'مميزاتنا',
            'description', 'نتميز بتقديم خدمات عالية الجودة وحلول مبتكرة',
            'items', jsonb_build_array(
                jsonb_build_object('icon', '⚡', 'title', 'سرعة في التنفيذ', 'description', 'نلتزم بالمواعيد المحددة ونضمن سرعة الإنجاز'),
                jsonb_build_object('icon', '🎯', 'title', 'جودة عالية', 'description', 'نحرص على تقديم أعلى معايير الجودة في جميع خدماتنا'),
                jsonb_build_object('icon', '💬', 'title', 'دعم متواصل', 'description', 'فريق دعم متاح على مدار الساعة للإجابة على استفساراتك'),
                jsonb_build_object('icon', '🔒', 'title', 'أمان وخصوصية', 'description', 'نضمن حماية بياناتك وخصوصيتك بأحدث التقنيات'),
                jsonb_build_object('icon', '💰', 'title', 'أسعار تنافسية', 'description', 'نقدم أفضل الأسعار مع الحفاظ على جودة الخدمة'),
                jsonb_build_object('icon', '🌟', 'title', 'خبرة واسعة', 'description', 'سنوات من الخبرة في خدمة عملائنا الكرام')
            )
         )),
        
        -- Services Section (dynamic from catalog)
        (v_config_id, 'services', 'services_main', TRUE, 3,
         jsonb_build_object(
            'heading', 'خدماتنا',
            'description', 'نقدم مجموعة متنوعة من الخدمات لتلبية احتياجاتكم',
            'data_source', 'catalog',
            'display_style', 'grid',
            'max_items', 6,
            'featured_only', false
         )),
        
        -- About Section
        (v_config_id, 'about', 'about_main', TRUE, 4,
         jsonb_build_object(
            'heading', 'من نحن',
            'description', 'نحن فريق متخصص نسعى لتقديم أفضل الخدمات والحلول لعملائنا الكرام. نؤمن بأهمية الجودة والالتزام، ونعمل بجد لتحقيق رضا عملائنا وتجاوز توقعاتهم.'
         )),
        
        -- Statistics Section with sample data
        (v_config_id, 'statistics', 'stats_main', TRUE, 5,
         jsonb_build_object(
            'heading', 'إنجازاتنا بالأرقام',
            'items', jsonb_build_array(
                jsonb_build_object('icon', '👥', 'value', '+500', 'label', 'عميل سعيد'),
                jsonb_build_object('icon', '📋', 'value', '+1000', 'label', 'مشروع منجز'),
                jsonb_build_object('icon', '⭐', 'value', '4.9', 'label', 'تقييم العملاء'),
                jsonb_build_object('icon', '🕐', 'value', '24/7', 'label', 'دعم متواصل')
            )
         )),
        
        -- Testimonials Section with sample reviews
        (v_config_id, 'testimonials', 'testimonials_main', TRUE, 6,
         jsonb_build_object(
            'heading', 'آراء عملائنا',
            'items', jsonb_build_array(
                jsonb_build_object('name', 'أحمد محمد', 'role', 'مدير شركة', 'content', 'خدمة ممتازة وفريق عمل محترف. أنصح بالتعامل معهم بشدة.', 'rating', 5),
                jsonb_build_object('name', 'سارة أحمد', 'role', 'صاحبة مشروع', 'content', 'تجربة رائعة من البداية للنهاية. شكراً لكم على الاهتمام والمتابعة.', 'rating', 5),
                jsonb_build_object('name', 'محمد علي', 'role', 'رائد أعمال', 'content', 'سرعة في التنفيذ وجودة عالية. سأتعامل معهم مرة أخرى بالتأكيد.', 'rating', 4)
            )
         )),
        
        -- FAQ Section with sample questions
        (v_config_id, 'faq', 'faq_main', TRUE, 7,
         jsonb_build_object(
            'heading', 'الأسئلة الشائعة',
            'items', jsonb_build_array(
                jsonb_build_object('question', 'ما هي ساعات العمل؟', 'answer', 'نعمل من السبت إلى الخميس، من الساعة 9 صباحاً حتى 6 مساءً.'),
                jsonb_build_object('question', 'كيف يمكنني التواصل معكم؟', 'answer', 'يمكنكم التواصل معنا عبر الهاتف أو البريد الإلكتروني أو من خلال نموذج الاتصال.'),
                jsonb_build_object('question', 'ما هي طرق الدفع المتاحة؟', 'answer', 'نقبل الدفع نقداً، بالتحويل البنكي، وبالبطاقات الائتمانية.')
            )
         )),
        
        -- Contact Section
        (v_config_id, 'contact', 'contact_main', TRUE, 8,
         jsonb_build_object(
            'heading', 'تواصل معنا',
            'description', 'نسعد بتواصلكم معنا. لا تترددوا في الاتصال بنا لأي استفسار.',
            'auto_channels', true
         ));

    RETURN v_config_id;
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
