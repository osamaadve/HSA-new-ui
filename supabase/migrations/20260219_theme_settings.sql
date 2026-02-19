-- ═══════════════════════════════════════════════════════════════════════════
-- Landing Page Theme Settings Migration
-- Date: 2026-02-19
-- Description: Add theme_settings JSONB column for advanced UI customization
-- ═══════════════════════════════════════════════════════════════════════════

-- ─────────────────────────────────────────────────────
-- 1. Add theme_settings column to landing_page_configs
-- ─────────────────────────────────────────────────────
ALTER TABLE public.landing_page_configs 
ADD COLUMN IF NOT EXISTS theme_settings JSONB DEFAULT '{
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
        "textMuted": "#6B7280",
        "border": "#E5E7EB",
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
-- 2. Add header_settings column
-- ─────────────────────────────────────────────────────
ALTER TABLE public.landing_page_configs 
ADD COLUMN IF NOT EXISTS header_settings JSONB DEFAULT '{
    "style": "solid",
    "sticky": true,
    "showLogo": true,
    "showTenantName": true,
    "showCta": true,
    "navItems": [],
    "showPhone": false,
    "showEmail": false,
    "socialLinks": [],
    "layout": "logo-right",
    "height": "normal"
}'::jsonb;

-- ─────────────────────────────────────────────────────
-- 3. Add footer_settings column
-- ─────────────────────────────────────────────────────
ALTER TABLE public.landing_page_configs 
ADD COLUMN IF NOT EXISTS footer_settings JSONB DEFAULT '{
    "style": "simple",
    "showLogo": true,
    "showCopyright": true,
    "copyrightText": null,
    "columns": [],
    "showSocialLinks": true,
    "socialLinks": [],
    "showContactInfo": true,
    "backgroundColor": null,
    "textColor": null
}'::jsonb;

-- ─────────────────────────────────────────────────────
-- 4. Update reset_landing_page_to_default function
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

    -- Insert with explicit default values including theme_settings
    INSERT INTO public.landing_page_configs (
        tenant_id, status,
        color_primary, color_secondary, color_accent, color_background,
        font_family, cta_enabled, cta_text, cta_style, cta_size,
        page_title,
        theme_settings,
        header_settings,
        footer_settings
    ) VALUES (
        p_tenant_id, 'draft',
        '#3B82F6', '#1E40AF', '#F59E0B', '#FFFFFF',
        'Cairo', TRUE, 'ابدأ الآن', 'primary', 'default',
        v_tenant_name,
        -- Default theme settings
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
                'textMuted', '#6B7280',
                'border', '#E5E7EB',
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
        -- Default header settings
        jsonb_build_object(
            'style', 'solid',
            'sticky', TRUE,
            'showLogo', TRUE,
            'showTenantName', TRUE,
            'showCta', TRUE,
            'navItems', '[]'::jsonb,
            'showPhone', FALSE,
            'showEmail', FALSE,
            'socialLinks', '[]'::jsonb,
            'layout', 'logo-right',
            'height', 'normal'
        ),
        -- Default footer settings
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
                jsonb_build_object('icon', '🔒', 'title', 'أمان وخصوصية', 'description', 'نضمن حماية بياناتك وخصوصيتك بأحدث التقنيات'),
                jsonb_build_object('icon', '💰', 'title', 'أسعار تنافسية', 'description', 'نقدم أفضل الأسعار مع الحفاظ على جودة الخدمة'),
                jsonb_build_object('icon', '🌟', 'title', 'خبرة واسعة', 'description', 'فريق من الخبراء المتخصصين في مجالاتهم')
            )
         )),

        -- Services Section (dynamic)
        (v_config_id, 'services', 'services_main', TRUE, 3,
         jsonb_build_object(
            'heading', 'خدماتنا',
            'description', 'نقدم مجموعة متنوعة من الخدمات المميزة',
            'data_source', 'catalog',
            'display_style', 'grid',
            'max_items', 6,
            'featured_only', FALSE
         )),

        -- About Section
        (v_config_id, 'about', 'about_main', TRUE, 4,
         jsonb_build_object(
            'heading', 'من نحن',
            'description', v_tenant_name || ' هي شركة رائدة في مجالها، نسعى دائماً لتقديم أفضل الخدمات والحلول لعملائنا. نؤمن بأن النجاح يأتي من خلال بناء علاقات طويلة الأمد مع عملائنا، قائمة على الثقة والشفافية والجودة.'
         )),

        -- Statistics Section
        (v_config_id, 'statistics', 'stats_main', TRUE, 5,
         jsonb_build_object(
            'heading', 'إنجازاتنا بالأرقام',
            'items', jsonb_build_array(
                jsonb_build_object('icon', '👥', 'value', '+500', 'label', 'عميل سعيد'),
                jsonb_build_object('icon', '📦', 'value', '+1000', 'label', 'مشروع منجز'),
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
            'items', jsonb_build_array(
                jsonb_build_object('question', 'كيف يمكنني التواصل معكم؟', 'answer', 'يمكنك التواصل معنا عبر نموذج الاتصال في الموقع، أو عبر الواتساب، أو الاتصال المباشر على أرقامنا المتاحة.'),
                jsonb_build_object('question', 'ما هي طرق الدفع المتاحة؟', 'answer', 'نقبل الدفع النقدي، التحويل البنكي، وجميع بطاقات الائتمان الرئيسية.'),
                jsonb_build_object('question', 'هل تقدمون ضمان على الخدمات؟', 'answer', 'نعم، نقدم ضمان على جميع خدماتنا. تختلف مدة الضمان حسب نوع الخدمة.'),
                jsonb_build_object('question', 'ما هي مدة تنفيذ المشاريع؟', 'answer', 'تختلف مدة التنفيذ حسب حجم ونوع المشروع. نحرص على تحديد جدول زمني واضح قبل البدء.')
            )
         )),

        -- Contact Section
        (v_config_id, 'contact', 'contact_main', TRUE, 8,
         jsonb_build_object(
            'heading', 'تواصل معنا',
            'description', 'نسعد بتواصلكم معنا للاستفسار أو طلب خدماتنا',
            'email', 'info@example.com',
            'phone', '+966500000000',
            'address', 'المملكة العربية السعودية',
            'show_form', TRUE,
            'auto_channels', TRUE
         ));

    RETURN jsonb_build_object(
        'success', TRUE,
        'config_id', v_config_id,
        'message', 'Landing page reset to default with theme settings'
    );
END;
$$;

-- ─────────────────────────────────────────────────────
-- 5. Create index for faster JSONB queries
-- ─────────────────────────────────────────────────────
CREATE INDEX IF NOT EXISTS idx_landing_page_configs_theme_settings 
ON public.landing_page_configs USING gin (theme_settings);

COMMENT ON COLUMN public.landing_page_configs.theme_settings IS 'Advanced theme customization settings (typography, colors, spacing, animations)';
COMMENT ON COLUMN public.landing_page_configs.header_settings IS 'Header customization settings (style, navigation, social links)';
COMMENT ON COLUMN public.landing_page_configs.footer_settings IS 'Footer customization settings (columns, links, contact info)';
