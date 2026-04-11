-- Migration: Update landing page RPCs to use Lucide icon keys instead of emoji
-- This aligns the default section data with the new landing-icons.tsx icon system.
-- Existing tenants with emoji icons will still work via the EMOJI_FALLBACK map in the frontend.

-- ═══════════════════════════════════════════════════════════════════════════
-- 1. initialize_tenant_landing_page — replace emoji icons with Lucide keys
-- ═══════════════════════════════════════════════════════════════════════════
CREATE OR REPLACE FUNCTION public.initialize_tenant_landing_page(p_tenant_id uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
AS $function$
DECLARE
    v_config_id UUID;
    v_tenant_name TEXT;
BEGIN
    -- Check if config already exists
    SELECT id INTO v_config_id
    FROM public.landing_page_configs
    WHERE tenant_id = p_tenant_id;
    
    IF FOUND THEN
        RETURN v_config_id;
    END IF;

    -- Get tenant name for personalization
    SELECT name INTO v_tenant_name FROM public.tenants WHERE id = p_tenant_id;
    v_tenant_name := COALESCE(v_tenant_name, 'شركتنا');

    -- Insert config with platform-aligned default values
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

    -- Insert 9 default sections with Lucide icon keys
    INSERT INTO public.landing_page_sections (config_id, section_type, section_key, is_visible, display_order, content)
    VALUES
        -- Hero Section
        (v_config_id, 'hero', 'hero_main', TRUE, 1,
         jsonb_build_object(
            'heading', 'مرحباً بك في ' || v_tenant_name,
            'subheading', 'نقدم لك أفضل الخدمات والحلول المتكاملة لتلبية احتياجاتك'
         )),
        
        -- Features Section with Lucide icon keys
        (v_config_id, 'features', 'features_main', TRUE, 2,
         jsonb_build_object(
            'heading', 'مميزاتنا',
            'description', 'نتميز بتقديم خدمات عالية الجودة وحلول مبتكرة',
            'items', jsonb_build_array(
                jsonb_build_object('icon', 'zap', 'title', 'سرعة في التنفيذ', 'description', 'نلتزم بالمواعيد المحددة ونضمن سرعة الإنجاز'),
                jsonb_build_object('icon', 'target', 'title', 'جودة عالية', 'description', 'نحرص على تقديم أعلى معايير الجودة في جميع خدماتنا'),
                jsonb_build_object('icon', 'message-square', 'title', 'دعم متواصل', 'description', 'فريق دعم متاح على مدار الساعة للإجابة على استفساراتك'),
                jsonb_build_object('icon', 'shield-check', 'title', 'أمان وخصوصية', 'description', 'نضمن حماية بياناتك وخصوصيتك بأحدث التقنيات'),
                jsonb_build_object('icon', 'dollar-sign', 'title', 'أسعار تنافسية', 'description', 'نقدم أفضل الأسعار مع الحفاظ على جودة الخدمة'),
                jsonb_build_object('icon', 'sparkles', 'title', 'خبرة واسعة', 'description', 'سنوات من الخبرة في خدمة عملائنا الكرام')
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

        -- Products Section (dynamic from catalog)
        (v_config_id, 'products', 'products_main', TRUE, 4,
         jsonb_build_object(
            'heading', 'منتجاتنا',
            'description', 'تصفح مجموعتنا المتنوعة من المنتجات',
            'data_source', 'catalog',
            'display_style', 'grid',
            'max_items', 6,
            'featured_only', false
         )),
        
        -- About Section
        (v_config_id, 'about', 'about_main', TRUE, 5,
         jsonb_build_object(
            'heading', 'من نحن',
            'description', 'نحن فريق متخصص نسعى لتقديم أفضل الخدمات والحلول لعملائنا الكرام. نؤمن بأهمية الجودة والالتزام، ونعمل بجد لتحقيق رضا عملائنا وتجاوز توقعاتهم.'
         )),
        
        -- Statistics Section with Lucide icon keys
        (v_config_id, 'statistics', 'stats_main', TRUE, 6,
         jsonb_build_object(
            'heading', 'إنجازاتنا بالأرقام',
            'items', jsonb_build_array(
                jsonb_build_object('icon', 'users', 'value', '+500', 'label', 'عميل سعيد'),
                jsonb_build_object('icon', 'clipboard-list', 'value', '+1000', 'label', 'مشروع منجز'),
                jsonb_build_object('icon', 'star', 'value', '4.9', 'label', 'تقييم العملاء'),
                jsonb_build_object('icon', 'clock', 'value', '24/7', 'label', 'دعم متواصل')
            )
         )),
        
        -- Testimonials Section with sample reviews
        (v_config_id, 'testimonials', 'testimonials_main', TRUE, 7,
         jsonb_build_object(
            'heading', 'آراء عملائنا',
            'items', jsonb_build_array(
                jsonb_build_object('name', 'أحمد محمد', 'role', 'مدير شركة', 'content', 'تجربة رائعة مع الفريق، خدمة احترافية وسرعة في التنفيذ. أنصح بالتعامل معهم بشدة.', 'rating', 5),
                jsonb_build_object('name', 'سارة أحمد', 'role', 'صاحبة مشروع', 'content', 'جودة عالية وأسعار مناسبة. الفريق متعاون جداً ويستمع لمتطلباتنا بدقة.', 'rating', 5),
                jsonb_build_object('name', 'محمد علي', 'role', 'مدير تسويق', 'content', 'من أفضل الشركات التي تعاملت معها. الالتزام بالمواعيد والجودة العالية سمتهم الأساسية.', 'rating', 4)
            )
         )),
        
        -- FAQ Section with sample questions
        (v_config_id, 'faq', 'faq_main', TRUE, 8,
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
        (v_config_id, 'contact', 'contact_main', TRUE, 9,
         jsonb_build_object(
            'heading', 'تواصل معنا',
            'description', 'نسعد بتواصلكم معنا. لا تترددوا في الاتصال بنا لأي استفسار.',
            'auto_channels', true
         ));

    RETURN v_config_id;

EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'initialize_tenant_landing_page failed: %', SQLERRM;
    RETURN NULL;
END;
$function$;


-- ═══════════════════════════════════════════════════════════════════════════
-- 2. reset_landing_page_to_default — replace emoji icons with Lucide keys
-- ═══════════════════════════════════════════════════════════════════════════
CREATE OR REPLACE FUNCTION public.reset_landing_page_to_default(p_tenant_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
AS $function$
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

    -- Insert 9 default sections with Lucide icon keys
    INSERT INTO public.landing_page_sections (config_id, section_type, section_key, is_visible, display_order, content)
    VALUES
        -- Hero Section
        (v_config_id, 'hero', 'hero_main', TRUE, 1,
         jsonb_build_object(
            'heading', 'مرحباً بك في ' || v_tenant_name,
            'subheading', 'نقدم لك أفضل الخدمات والحلول المتكاملة لتلبية احتياجاتك'
         )),
         
        -- Features Section with Lucide icon keys
        (v_config_id, 'features', 'features_main', TRUE, 2,
         jsonb_build_object(
            'heading', 'مميزاتنا',
            'description', 'نتميز بتقديم خدمات عالية الجودة وحلول مبتكرة',
            'items', jsonb_build_array(
                jsonb_build_object('icon', 'zap', 'title', 'سرعة في التنفيذ', 'description', 'نلتزم بالمواعيد المحددة ونضمن سرعة الإنجاز'),
                jsonb_build_object('icon', 'target', 'title', 'جودة عالية', 'description', 'نحرص على تقديم أعلى معايير الجودة في جميع خدماتنا'),
                jsonb_build_object('icon', 'message-square', 'title', 'دعم متواصل', 'description', 'فريق دعم متاح على مدار الساعة للإجابة على استفساراتك'),
                jsonb_build_object('icon', 'shield-check', 'title', 'أمان وخصوصية', 'description', 'نضمن حماية بياناتك وخصوصيتك بأحدث التقنيات')
            )
         )),

        -- Services Section (dynamic from catalog)
        (v_config_id, 'services', 'services_main', TRUE, 3,
         jsonb_build_object(
            'heading', 'خدماتنا',
            'description', 'نقدم مجموعة متكاملة من الخدمات المميزة',
            'data_source', 'catalog',
            'display_style', 'grid',
            'max_items', 6,
            'featured_only', false
         )),

        -- Products Section (dynamic from catalog)
        (v_config_id, 'products', 'products_main', TRUE, 4,
         jsonb_build_object(
            'heading', 'منتجاتنا',
            'description', 'تصفح مجموعتنا المتنوعة من المنتجات',
            'data_source', 'catalog',
            'display_style', 'grid',
            'max_items', 6,
            'featured_only', false
         )),

        -- About Section
        (v_config_id, 'about', 'about_main', TRUE, 5,
         jsonb_build_object(
            'heading', 'من نحن',
            'description', 'نحن فريق متخصص نسعى لتقديم أفضل الخدمات لعملائنا الكرام'
         )),

        -- Statistics Section with Lucide icon keys
        (v_config_id, 'statistics', 'stats_main', TRUE, 6,
         jsonb_build_object(
            'heading', 'إنجازاتنا بالأرقام',
            'items', jsonb_build_array(
                jsonb_build_object('icon', 'users', 'value', '500+', 'label', 'عميل سعيد'),
                jsonb_build_object('icon', 'clipboard-list', 'value', '1000+', 'label', 'مشروع منجز'),
                jsonb_build_object('icon', 'star', 'value', '4.9', 'label', 'تقييم العملاء'),
                jsonb_build_object('icon', 'clock', 'value', '24/7', 'label', 'دعم متواصل')
            )
         )),

        -- Testimonials Section
        (v_config_id, 'testimonials', 'testimonials_main', TRUE, 7,
         jsonb_build_object(
            'heading', 'آراء عملائنا',
            'items', jsonb_build_array(
                jsonb_build_object('name', 'أحمد محمد', 'role', 'مدير شركة', 'content', 'تجربة رائعة مع الفريق، خدمة احترافية وسرعة في التنفيذ. أنصح بالتعامل معهم بشدة.', 'rating', 5),
                jsonb_build_object('name', 'سارة أحمد', 'role', 'صاحبة مشروع', 'content', 'جودة عالية وأسعار مناسبة. الفريق متعاون جداً ويستمع لمتطلباتنا بدقة.', 'rating', 5),
                jsonb_build_object('name', 'محمد علي', 'role', 'مدير تسويق', 'content', 'من أفضل الشركات التي تعاملت معها. الالتزام بالمواعيد والجودة العالية سمتهم الأساسية.', 'rating', 4)
            )
         )),

        -- FAQ Section
        (v_config_id, 'faq', 'faq_main', TRUE, 8,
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
        (v_config_id, 'contact', 'contact_main', TRUE, 9,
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
$function$;
