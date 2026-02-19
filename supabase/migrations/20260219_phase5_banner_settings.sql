-- ═══════════════════════════════════════════════════════════════════════════
-- Phase 5: Banner Settings Migration
-- Date: 2026-02-19
-- Description: Add banner_settings JSONB column to landing_page_configs
-- ═══════════════════════════════════════════════════════════════════════════

-- Add banner_settings column
ALTER TABLE public.landing_page_configs
ADD COLUMN IF NOT EXISTS banner_settings JSONB DEFAULT NULL;

-- Add comment
COMMENT ON COLUMN public.landing_page_configs.banner_settings IS 'Optional announcement banner settings (Phase 5)';

-- Update reset function to include banner_settings defaults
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

    -- Insert with explicit default values including all settings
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
        -- Default header settings with Phase 5 additions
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
        ),
        -- Default banner settings (disabled by default)
        jsonb_build_object(
            'enabled', FALSE,
            'text', '',
            'linkText', NULL,
            'linkUrl', NULL,
            'backgroundColor', '#3B82F6',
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
                jsonb_build_object('value', '500+', 'label', 'عميل سعيد'),
                jsonb_build_object('value', '1000+', 'label', 'مشروع منجز'),
                jsonb_build_object('value', '50+', 'label', 'خبير متخصص'),
                jsonb_build_object('value', '10+', 'label', 'سنوات خبرة')
            )
         )),

        -- FAQ Section
        (v_config_id, 'faq', 'faq_main', TRUE, 6,
         jsonb_build_object(
            'heading', 'الأسئلة الشائعة',
            'description', 'إجابات على أكثر الأسئلة شيوعاً',
            'items', jsonb_build_array(
                jsonb_build_object('question', 'كيف يمكنني التواصل معكم؟', 'answer', 'يمكنك التواصل معنا عبر نموذج الاتصال أو من خلال أرقام الهاتف المتاحة'),
                jsonb_build_object('question', 'ما هي ساعات العمل؟', 'answer', 'نعمل من الأحد إلى الخميس من الساعة 9 صباحاً حتى 5 مساءً')
            )
         )),

        -- Contact Section
        (v_config_id, 'contact', 'contact_main', TRUE, 7,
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
