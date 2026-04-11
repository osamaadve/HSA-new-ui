-- ═══════════════════════════════════════════════════════════════════════════
-- Landing Page Enhancements Migration
-- Date: 2026-02-18
-- Description: 
--   1. Add missing section types to constraint (products, gallery, pricing)
--   2. Update reset_landing_page_to_default with rich sample content
-- ═══════════════════════════════════════════════════════════════════════════

-- ─────────────────────────────────────────────────────
-- 1. Update section_type check constraint
-- ─────────────────────────────────────────────────────
ALTER TABLE public.landing_page_sections
DROP CONSTRAINT IF EXISTS landing_page_sections_section_type_check;

ALTER TABLE public.landing_page_sections
ADD CONSTRAINT landing_page_sections_section_type_check CHECK (
    section_type::text = ANY (ARRAY[
        'hero',
        'features',
        'services',
        'products',
        'about',
        'statistics',
        'testimonials',
        'faq',
        'contact',
        'gallery',
        'pricing',
        'custom'
    ]::text[])
);

-- ─────────────────────────────────────────────────────
-- 2. Update reset_landing_page_to_default with sample content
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

    -- Insert with explicit default color values
    INSERT INTO public.landing_page_configs (
        tenant_id, status,
        color_primary, color_secondary, color_accent, color_background,
        font_family, cta_enabled, cta_text, cta_style, cta_size,
        page_title
    ) VALUES (
        p_tenant_id, 'draft',
        '#3B82F6', '#1E40AF', '#F59E0B', '#FFFFFF',
        'Inter', TRUE, 'ابدأ الآن', 'primary', 'default',
        v_tenant_name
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
            'description', 'نحن فريق متخصص نسعى لتقديم أفضل الخدمات والحلول لعملائنا الكرام. نؤمن بأهمية الجودة والالتزام، ونعمل بجد لتحقيق رضا عملائنا وتجاوز توقعاتهم. رؤيتنا هي أن نكون الخيار الأول في مجالنا من خلال تقديم خدمات استثنائية وبناء علاقات طويلة الأمد مع عملائنا.'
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
                jsonb_build_object('question', 'ما هي ساعات العمل؟', 'answer', 'نعمل من السبت إلى الخميس، من الساعة 9 صباحاً حتى 6 مساءً. كما يمكنكم التواصل معنا عبر الواتساب على مدار الساعة.'),
                jsonb_build_object('question', 'كيف يمكنني التواصل معكم؟', 'answer', 'يمكنكم التواصل معنا عبر الهاتف أو البريد الإلكتروني أو من خلال نموذج الاتصال في الموقع. كما نرحب بزيارتكم في مقر العمل.'),
                jsonb_build_object('question', 'ما هي طرق الدفع المتاحة؟', 'answer', 'نقبل الدفع نقداً، بالتحويل البنكي، وبالبطاقات الائتمانية. كما نوفر خيارات التقسيط لبعض الخدمات.'),
                jsonb_build_object('question', 'هل تقدمون ضمان على الخدمات؟', 'answer', 'نعم، نقدم ضمان على جميع خدماتنا. مدة الضمان تختلف حسب نوع الخدمة ويمكنكم الاستفسار عن التفاصيل.')
            )
         )),
        
        -- Contact Section
        (v_config_id, 'contact', 'contact_main', TRUE, 8,
         jsonb_build_object(
            'heading', 'تواصل معنا',
            'description', 'نسعد بتواصلكم معنا. لا تترددوا في الاتصال بنا لأي استفسار.',
            'email', 'info@example.com',
            'phone', '+966500000000',
            'address', 'الرياض، المملكة العربية السعودية',
            'auto_channels', true
         ));

    RETURN jsonb_build_object(
        'success', TRUE,
        'message', 'Landing page reset to default successfully',
        'config_id', v_config_id
    );
END;
$$;

-- Grant execute permissions
GRANT EXECUTE ON FUNCTION public.reset_landing_page_to_default(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.reset_landing_page_to_default(UUID) TO service_role;
