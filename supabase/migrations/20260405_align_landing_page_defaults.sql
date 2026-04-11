-- ═══════════════════════════════════════════════════════════════════════════
-- Align Landing Page Defaults with Platform Design System
-- Date: 2026-04-05
-- Reference: LANDING_PAGE_REVIEW_REPORT.md
--
-- Description:
--   1. Update theme_settings column DEFAULT to match platform tokens
--   2. Update header_settings column DEFAULT (add missing fields)
--   3. Update reset_landing_page_to_default() with platform-aligned defaults:
--      - Colors: #7038BE (purple), #42C4BE (teal), #4F5BD5 (indigo), #FAFAFA
--      - Font: Readex Pro (matches platform branding-types.ts)
--      - Theme: border #E5E5E5, textMuted #737373, borderRadius aligned
--      - Banner: primary-colored default
--
-- NOTE: This does NOT affect existing tenant landing pages.
--       Only new resets / initializations will use the updated defaults.
-- ═══════════════════════════════════════════════════════════════════════════

-- ─────────────────────────────────────────────────────
-- 1. Update theme_settings column DEFAULT
-- ─────────────────────────────────────────────────────
ALTER TABLE public.landing_page_configs
ALTER COLUMN theme_settings SET DEFAULT '{
    "typography": {
        "headingFont": null,
        "bodyFont": null,
        "headingWeight": 700,
        "baseFontSize": 16,
        "lineHeight": "normal"
    },
    "colors": {
        "textPrimary": null,
        "textSecondary": null,
        "textMuted": "#737373",
        "border": "#E5E5E5",
        "cardBackground": "#FFFFFF"
    },
    "spacing": {
        "sectionPadding": "normal",
        "containerWidth": "default"
    },
    "style": {
        "borderRadius": "md",
        "shadowIntensity": "medium",
        "cardStyle": "elevated"
    },
    "animations": {
        "enabled": true,
        "speed": "normal",
        "type": "fade"
    },
    "mode": "light"
}'::jsonb;

-- ─────────────────────────────────────────────────────
-- 2. Update header_settings column DEFAULT
--    (add autoGenerateSectionLinks, showThemeToggle,
--     showLanguageSelector, availableLanguages)
-- ─────────────────────────────────────────────────────
ALTER TABLE public.landing_page_configs
ALTER COLUMN header_settings SET DEFAULT '{
    "style": "solid",
    "sticky": true,
    "showLogo": true,
    "showTenantName": true,
    "showCta": true,
    "navItems": [],
    "autoGenerateSectionLinks": true,
    "showPhone": false,
    "showEmail": false,
    "socialLinks": [],
    "layout": "logo-right",
    "height": "normal",
    "showThemeToggle": false,
    "showLanguageSelector": false,
    "availableLanguages": ["ar"]
}'::jsonb;

-- ─────────────────────────────────────────────────────
-- 3. Update reset_landing_page_to_default function
--    with platform-aligned defaults
-- ─────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.reset_landing_page_to_default(p_tenant_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_config_id UUID;
    v_tenant_name TEXT;
BEGIN
    -- Get tenant name for personalization
    SELECT name INTO v_tenant_name FROM public.tenants WHERE id = p_tenant_id;
    v_tenant_name := COALESCE(v_tenant_name, 'شركتنا');

    -- Delete existing config (CASCADE removes sections)
    DELETE FROM public.landing_page_configs
    WHERE tenant_id = p_tenant_id;

    -- Insert with platform-aligned default values
    INSERT INTO public.landing_page_configs (
        tenant_id, status,
        color_primary, color_secondary, color_accent, color_background,
        font_family, cta_enabled, cta_text, cta_style, cta_size,
        page_title,
        theme_settings,
        header_settings,
        footer_settings,
        banner_settings
    ) VALUES (
        p_tenant_id, 'draft',
        -- Platform brand colors (from PLATFORM_BRANDING_DEFAULTS)
        '#7038BE', '#42C4BE', '#4F5BD5', '#FAFAFA',
        -- Platform brand font
        'Readex Pro', TRUE, 'ابدأ الآن', 'primary', 'default',
        v_tenant_name,
        -- Theme settings aligned with platform design system
        jsonb_build_object(
            'typography', jsonb_build_object(
                'headingFont', NULL,
                'bodyFont', NULL,
                'headingWeight', 700,
                'baseFontSize', 16,
                'lineHeight', 'normal'
            ),
            'colors', jsonb_build_object(
                'textPrimary', NULL,
                'textSecondary', NULL,
                'textMuted', '#737373',
                'border', '#E5E5E5',
                'cardBackground', '#FFFFFF'
            ),
            'spacing', jsonb_build_object(
                'sectionPadding', 'normal',
                'containerWidth', 'default'
            ),
            'style', jsonb_build_object(
                'borderRadius', 'md',
                'shadowIntensity', 'medium',
                'cardStyle', 'elevated'
            ),
            'animations', jsonb_build_object(
                'enabled', TRUE,
                'speed', 'normal',
                'type', 'fade'
            ),
            'mode', 'light'
        ),
        -- Header settings with all fields
        jsonb_build_object(
            'style', 'solid',
            'sticky', TRUE,
            'showLogo', TRUE,
            'showTenantName', TRUE,
            'showCta', TRUE,
            'navItems', '[]'::jsonb,
            'autoGenerateSectionLinks', TRUE,
            'showPhone', FALSE,
            'showEmail', FALSE,
            'socialLinks', '[]'::jsonb,
            'layout', 'logo-right',
            'height', 'normal',
            'showThemeToggle', FALSE,
            'showLanguageSelector', FALSE,
            'availableLanguages', '["ar"]'::jsonb
        ),
        -- Footer settings
        jsonb_build_object(
            'style', 'simple',
            'showLogo', TRUE,
            'showCopyright', TRUE,
            'copyrightText', '© ' || EXTRACT(YEAR FROM NOW())::TEXT || ' ' || v_tenant_name || '. جميع الحقوق محفوظة.',
            'columns', '[]'::jsonb,
            'showSocialLinks', TRUE,
            'socialLinks', '[]'::jsonb,
            'showContactInfo', TRUE,
            'backgroundColor', NULL,
            'textColor', NULL
        ),
        -- Banner settings (disabled by default, uses platform primary color)
        jsonb_build_object(
            'enabled', FALSE,
            'text', '',
            'linkText', NULL,
            'linkUrl', NULL,
            'backgroundColor', '#7038BE',
            'textColor', '#FFFFFF',
            'position', 'top',
            'dismissible', TRUE,
            'icon', NULL
        )
    )
    RETURNING id INTO v_config_id;

    -- Insert default sections with rich sample content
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
                jsonb_build_object('icon', '🔒', 'title', 'أمان وخصوصية', 'description', 'نضمن حماية بياناتك وخصوصيتك بأحدث التقنيات')
            )
         )),

        -- Services Section
        (v_config_id, 'services', 'services_main', TRUE, 3,
         jsonb_build_object(
            'heading', 'خدماتنا',
            'description', 'نقدم مجموعة متكاملة من الخدمات المميزة',
            'data_source', 'catalog'
         )),

        -- About Section
        (v_config_id, 'about', 'about_main', TRUE, 4,
         jsonb_build_object(
            'heading', 'من نحن',
            'description', 'نحن فريق متخصص نسعى لتقديم أفضل الخدمات لعملائنا الكرام'
         )),

        -- Statistics Section
        (v_config_id, 'statistics', 'stats_main', TRUE, 5,
         jsonb_build_object(
            'heading', 'إنجازاتنا بالأرقام',
            'items', jsonb_build_array(
                jsonb_build_object('icon', '👥', 'value', '500+', 'label', 'عميل سعيد'),
                jsonb_build_object('icon', '📦', 'value', '1000+', 'label', 'مشروع منجز'),
                jsonb_build_object('icon', '⭐', 'value', '4.9', 'label', 'تقييم العملاء'),
                jsonb_build_object('icon', '🕐', 'value', '24/7', 'label', 'دعم متواصل')
            )
         )),

        -- Testimonials Section
        (v_config_id, 'testimonials', 'testimonials_main', TRUE, 6,
         jsonb_build_object(
            'heading', 'آراء عملائنا',
            'items', jsonb_build_array(
                jsonb_build_object('name', 'أحمد محمد', 'role', 'مدير شركة', 'content', 'تجربة رائعة مع الفريق، خدمة احترافية وسرعة في التنفيذ. أنصح بالتعامل معهم بشدة.', 'rating', 5),
                jsonb_build_object('name', 'سارة أحمد', 'role', 'صاحبة مشروع', 'content', 'جودة عالية وأسعار مناسبة. الفريق متعاون جداً ويستمع لمتطلباتنا بدقة.', 'rating', 5),
                jsonb_build_object('name', 'محمد علي', 'role', 'مدير تسويق', 'content', 'من أفضل الشركات التي تعاملت معها. الالتزام بالمواعيد والجودة العالية سمتهم الأساسية.', 'rating', 4)
            )
         )),

        -- FAQ Section
        (v_config_id, 'faq', 'faq_main', TRUE, 7,
         jsonb_build_object(
            'heading', 'الأسئلة الشائعة',
            'description', 'إجابات على أكثر الأسئلة شيوعاً',
            'items', jsonb_build_array(
                jsonb_build_object('question', 'كيف يمكنني التواصل معكم؟', 'answer', 'يمكنك التواصل معنا عبر نموذج الاتصال أو من خلال أرقام الهاتف المتاحة'),
                jsonb_build_object('question', 'ما هي ساعات العمل؟', 'answer', 'نعمل من الأحد إلى الخميس من الساعة 9 صباحاً حتى 5 مساءً'),
                jsonb_build_object('question', 'ما هي طرق الدفع المتاحة؟', 'answer', 'نقبل الدفع النقدي، التحويل البنكي، وجميع بطاقات الائتمان الرئيسية.'),
                jsonb_build_object('question', 'هل تقدمون ضمان على الخدمات؟', 'answer', 'نعم، نقدم ضمان على جميع خدماتنا. تختلف مدة الضمان حسب نوع الخدمة.')
            )
         )),

        -- Contact Section
        (v_config_id, 'contact', 'contact_main', TRUE, 8,
         jsonb_build_object(
            'heading', 'تواصل معنا',
            'description', 'نسعد بتواصلكم واستفساراتكم',
            'auto_channels', TRUE
         ));

    RETURN jsonb_build_object(
        'success', TRUE,
        'config_id', v_config_id,
        'message', 'تم إعادة تعيين صفحة الهبوط بنجاح'
    );

EXCEPTION WHEN OTHERS THEN
    RETURN jsonb_build_object(
        'success', FALSE,
        'error', SQLERRM
    );
END;
$$;

-- Grant execute permission
GRANT EXECUTE ON FUNCTION public.reset_landing_page_to_default(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.reset_landing_page_to_default(UUID) TO service_role;
