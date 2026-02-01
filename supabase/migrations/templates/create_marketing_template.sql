-- =====================================================
-- إنشاء قالب صناعة التسويق
-- تاريخ الإنشاء: 2026-01-30
-- =====================================================
-- قالب لوكالات التسويق والإعلان والعلاقات العامة
-- بناءً على هيكل create_healthcare_template.sql
-- =====================================================

DO $$
DECLARE
    v_template_slug TEXT := 'marketing';
    v_template_name TEXT := 'قالب دعم التسويق والإعلان';
    v_industry TEXT := 'marketing';
    v_description TEXT := 'قالب دعم شامل لوكالات التسويق والإعلان. يشمل إدارة الحملات، التصميم الإبداعي، وسائل التواصل الاجتماعي، SEO، إنتاج المحتوى، العلاقات العامة، والتحليلات.';
    v_icon TEXT := 'megaphone';
    v_is_default BOOLEAN := false;
    
    v_schema_name TEXT;
    v_template_id UUID;
    v_team_count INT;
    v_priority_count INT;
    v_category_count INT;
    v_service_count INT;
    clone_result JSONB;
    
    -- معرفات الفرق
    v_campaigns_team_id UUID;
    v_creative_team_id UUID;
    v_social_media_id UUID;
    v_seo_sem_id UUID;
    v_content_id UUID;
    v_pr_id UUID;
    v_analytics_id UUID;
    v_client_services_id UUID;
    
    -- معرفات الأولويات
    v_critical_launch_id UUID;
    v_urgent_id UUID;
    v_high_id UUID;
    v_standard_id UUID;
    v_low_id UUID;
    v_scheduled_id UUID;
    v_backlog_id UUID;
    
    -- معرفات الفئات
    v_cat_campaigns UUID;
    v_cat_creative UUID;
    v_cat_social UUID;
    v_cat_seo UUID;
    v_cat_content UUID;
    v_cat_pr UUID;
    v_cat_analytics UUID;
    v_cat_client UUID;
BEGIN
    v_schema_name := 'template_' || v_template_slug;
    
    -- ========================================
    -- الخطوة 1: حذف المخطط الموجود إن وجد
    -- ========================================
    IF EXISTS (SELECT 1 FROM information_schema.schemata WHERE schema_name = v_schema_name) THEN
        RAISE NOTICE 'حذف المخطط الموجود: %', v_schema_name;
        EXECUTE format('DROP SCHEMA %I CASCADE', v_schema_name);
    END IF;
    
    -- ========================================
    -- الخطوة 2: استنساخ مخطط القالب الأساسي
    -- ========================================
    IF NOT EXISTS (SELECT 1 FROM information_schema.schemata WHERE schema_name = 'template') THEN
        RAISE EXCEPTION 'مخطط القالب الأساسي غير موجود. قم بتشغيل clone_tenant_taiz_as_template.sql أولاً.';
    END IF;
    
    RAISE NOTICE '======================================';
    RAISE NOTICE 'استنساخ القالب إلى %', v_schema_name;
    RAISE NOTICE '======================================';
    
    clone_result := public.clone_schema('template', v_schema_name, false, ARRAY[]::TEXT[]);
    
    IF NOT (clone_result->>'success')::boolean THEN
        RAISE EXCEPTION 'فشل الاستنساخ: %', clone_result->>'message';
    END IF;
    
    RAISE NOTICE 'تم استنساخ المخطط: % جدول', clone_result->>'tables_cloned';
    
    -- ========================================
    -- الخطوة 3: مسح البيانات الأولية الموجودة
    -- ========================================
    RAISE NOTICE 'مسح البيانات الأولية الموجودة...';
    EXECUTE format('DELETE FROM %I.service_catalog', v_schema_name);
    EXECUTE format('DELETE FROM %I.ticket_categories WHERE parent_id IS NOT NULL', v_schema_name);
    EXECUTE format('DELETE FROM %I.ticket_categories WHERE parent_id IS NULL', v_schema_name);
    EXECUTE format('DELETE FROM %I.teams', v_schema_name);
    EXECUTE format('DELETE FROM %I.ticket_priorities', v_schema_name);
    EXECUTE format('DELETE FROM %I.districts', v_schema_name);
    RAISE NOTICE 'تم مسح البيانات الأولية';

    -- ========================================
    -- الخطوة 4: إدراج أولويات التسويق (7)
    -- ========================================
    RAISE NOTICE 'إدراج أولويات التسويق...';
    EXECUTE format($sql$
        INSERT INTO %I.ticket_priorities (name, level, response_time_hours, resolution_time_hours, color, is_default) VALUES
        ('إطلاق حرج', 1, 1, 4, '#DC2626', false),
        ('عاجل', 2, 2, 8, '#EA580C', false),
        ('مرتفع', 3, 4, 24, '#F59E0B', false),
        ('متوسط', 4, 8, 48, '#22C55E', true),
        ('منخفض', 5, 24, 72, '#6B7280', false),
        ('مجدول', 6, 48, 120, '#3B82F6', false),
        ('قائمة الانتظار', 7, 72, 168, '#8B5CF6', false)
    $sql$, v_schema_name);
    
    -- الحصول على معرفات الأولويات
    EXECUTE format('SELECT id FROM %I.ticket_priorities WHERE level = 1', v_schema_name) INTO v_critical_launch_id;
    EXECUTE format('SELECT id FROM %I.ticket_priorities WHERE level = 2', v_schema_name) INTO v_urgent_id;
    EXECUTE format('SELECT id FROM %I.ticket_priorities WHERE level = 3', v_schema_name) INTO v_high_id;
    EXECUTE format('SELECT id FROM %I.ticket_priorities WHERE level = 4', v_schema_name) INTO v_standard_id;
    EXECUTE format('SELECT id FROM %I.ticket_priorities WHERE level = 5', v_schema_name) INTO v_low_id;
    EXECUTE format('SELECT id FROM %I.ticket_priorities WHERE level = 6', v_schema_name) INTO v_scheduled_id;
    EXECUTE format('SELECT id FROM %I.ticket_priorities WHERE level = 7', v_schema_name) INTO v_backlog_id;
    
    -- ========================================
    -- الخطوة 5: إدراج فرق التسويق (8)
    -- ========================================
    RAISE NOTICE 'إدراج فرق التسويق...';
    EXECUTE format($sql$
        INSERT INTO %I.teams (name, description, is_active, settings) VALUES
        ('إدارة الحملات', 'تخطيط وتنفيذ ومتابعة الحملات التسويقية والإعلانية', true, 
            '{"auto_assign": true, "distribution_method": "round_robin", "max_tickets_per_agent": 10}'::jsonb),
        ('الفريق الإبداعي', 'التصميم الجرافيكي والهوية البصرية والإنتاج الإبداعي', true,
            '{"auto_assign": true, "distribution_method": "round_robin", "max_tickets_per_agent": 8}'::jsonb),
        ('وسائل التواصل الاجتماعي', 'إدارة الحسابات والمحتوى والتفاعل على منصات التواصل', true,
            '{"auto_assign": true, "distribution_method": "round_robin", "max_tickets_per_agent": 15}'::jsonb),
        ('تحسين محركات البحث', 'SEO وSEM والإعلانات المدفوعة وتحليل الكلمات المفتاحية', true,
            '{"auto_assign": true, "distribution_method": "round_robin", "max_tickets_per_agent": 12}'::jsonb),
        ('إنتاج المحتوى', 'كتابة المحتوى والتدقيق والترجمة والتحرير', true,
            '{"auto_assign": true, "distribution_method": "round_robin", "max_tickets_per_agent": 10}'::jsonb),
        ('العلاقات العامة', 'البيانات الصحفية والتغطية الإعلامية وإدارة السمعة', true,
            '{"auto_assign": true, "distribution_method": "round_robin", "max_tickets_per_agent": 8}'::jsonb),
        ('التحليلات والتقارير', 'تحليل البيانات وقياس الأداء وإعداد التقارير', true,
            '{"auto_assign": true, "distribution_method": "round_robin", "max_tickets_per_agent": 15}'::jsonb),
        ('خدمات العملاء', 'التواصل مع العملاء وإدارة الحسابات والدعم', true,
            '{"auto_assign": true, "distribution_method": "round_robin", "max_tickets_per_agent": 12}'::jsonb)
    $sql$, v_schema_name);
    
    -- الحصول على معرفات الفرق
    EXECUTE format('SELECT id FROM %I.teams WHERE name LIKE $1', v_schema_name) INTO v_campaigns_team_id USING '%الحملات%';
    EXECUTE format('SELECT id FROM %I.teams WHERE name LIKE $1', v_schema_name) INTO v_creative_team_id USING '%الإبداعي%';
    EXECUTE format('SELECT id FROM %I.teams WHERE name LIKE $1', v_schema_name) INTO v_social_media_id USING '%التواصل الاجتماعي%';
    EXECUTE format('SELECT id FROM %I.teams WHERE name LIKE $1', v_schema_name) INTO v_seo_sem_id USING '%محركات البحث%';
    EXECUTE format('SELECT id FROM %I.teams WHERE name LIKE $1', v_schema_name) INTO v_content_id USING '%المحتوى%';
    EXECUTE format('SELECT id FROM %I.teams WHERE name LIKE $1', v_schema_name) INTO v_pr_id USING '%العلاقات العامة%';
    EXECUTE format('SELECT id FROM %I.teams WHERE name LIKE $1', v_schema_name) INTO v_analytics_id USING '%التحليلات%';
    EXECUTE format('SELECT id FROM %I.teams WHERE name LIKE $1', v_schema_name) INTO v_client_services_id USING '%العملاء%';
    
    -- ========================================
    -- الخطوة 6: إدراج الفئات الرئيسية (8)
    -- ========================================
    RAISE NOTICE 'إدراج الفئات الرئيسية...';
    EXECUTE format($sql$
        INSERT INTO %I.ticket_categories (name, description, icon, section_code, is_active) VALUES
        ('الحملات التسويقية', 'تخطيط وإدارة الحملات الإعلانية', '📢', 'campaigns', true),
        ('التصميم والإبداع', 'التصميم الجرافيكي والهوية البصرية', '🎨', 'creative', true),
        ('التواصل الاجتماعي', 'إدارة منصات التواصل الاجتماعي', '📱', 'social', true),
        ('تحسين محركات البحث', 'SEO وSEM والإعلانات الرقمية', '🔍', 'seo', true),
        ('إنتاج المحتوى', 'الكتابة والتحرير والترجمة', '✍️', 'content', true),
        ('العلاقات العامة', 'الإعلام والسمعة والبيانات الصحفية', '📰', 'pr', true),
        ('التحليلات والتقارير', 'البيانات والإحصائيات والأداء', '📊', 'analytics', true),
        ('خدمات العملاء', 'إدارة الحسابات والدعم', '🤝', 'client', true)
    $sql$, v_schema_name);
    
    -- الحصول على معرفات الفئات الرئيسية
    EXECUTE format('SELECT id FROM %I.ticket_categories WHERE section_code = $1 AND parent_id IS NULL', v_schema_name) INTO v_cat_campaigns USING 'campaigns';
    EXECUTE format('SELECT id FROM %I.ticket_categories WHERE section_code = $1 AND parent_id IS NULL', v_schema_name) INTO v_cat_creative USING 'creative';
    EXECUTE format('SELECT id FROM %I.ticket_categories WHERE section_code = $1 AND parent_id IS NULL', v_schema_name) INTO v_cat_social USING 'social';
    EXECUTE format('SELECT id FROM %I.ticket_categories WHERE section_code = $1 AND parent_id IS NULL', v_schema_name) INTO v_cat_seo USING 'seo';
    EXECUTE format('SELECT id FROM %I.ticket_categories WHERE section_code = $1 AND parent_id IS NULL', v_schema_name) INTO v_cat_content USING 'content';
    EXECUTE format('SELECT id FROM %I.ticket_categories WHERE section_code = $1 AND parent_id IS NULL', v_schema_name) INTO v_cat_pr USING 'pr';
    EXECUTE format('SELECT id FROM %I.ticket_categories WHERE section_code = $1 AND parent_id IS NULL', v_schema_name) INTO v_cat_analytics USING 'analytics';
    EXECUTE format('SELECT id FROM %I.ticket_categories WHERE section_code = $1 AND parent_id IS NULL', v_schema_name) INTO v_cat_client USING 'client';
    
    -- ========================================
    -- الخطوة 7: إدراج الفئات الفرعية مع SLA
    -- ========================================
    RAISE NOTICE 'إدراج الفئات الفرعية...';
    
    -- الفئات الفرعية للحملات التسويقية
    EXECUTE format($sql$
        INSERT INTO %I.ticket_categories (name, description, parent_id, default_team_id, default_priority_id, sla_response_hours, sla_resolution_hours, section_code) VALUES
        ('إطلاق حملة جديدة', 'طلب إطلاق حملة تسويقية أو إعلانية جديدة', $1, $2, $3, 4, 48, 'campaigns'),
        ('تعديل حملة قائمة', 'طلب تعديلات على حملة جارية', $1, $2, $4, 2, 24, 'campaigns'),
        ('إيقاف حملة', 'طلب إيقاف أو إلغاء حملة', $1, $2, $5, 1, 4, 'campaigns'),
        ('تقرير أداء حملة', 'طلب تقرير عن أداء حملة معينة', $1, $2, $6, 8, 48, 'campaigns'),
        ('ميزانية الحملات', 'استفسارات أو تعديلات على ميزانية الحملات', $1, $2, $4, 4, 24, 'campaigns')
    $sql$, v_schema_name) USING v_cat_campaigns, v_campaigns_team_id, v_high_id, v_standard_id, v_urgent_id, v_low_id;
    
    -- الفئات الفرعية للتصميم والإبداع
    EXECUTE format($sql$
        INSERT INTO %I.ticket_categories (name, description, parent_id, default_team_id, default_priority_id, sla_response_hours, sla_resolution_hours, section_code) VALUES
        ('تصميم شعار', 'طلب تصميم أو تعديل شعار', $1, $2, $3, 8, 120, 'creative'),
        ('تصميم هوية بصرية', 'تصميم الهوية البصرية الكاملة للعلامة', $1, $2, $3, 24, 240, 'creative'),
        ('تصميم منشورات', 'تصميم بوستات وبنرات للوسائل الرقمية', $1, $2, $4, 4, 24, 'creative'),
        ('تصميم مطبوعات', 'تصميم بروشورات وفلايرات ومواد مطبوعة', $1, $2, $4, 8, 72, 'creative'),
        ('تعديلات تصميم', 'طلب تعديلات على تصاميم موجودة', $1, $2, $5, 2, 8, 'creative'),
        ('إنتاج فيديو', 'طلب إنتاج أو تحرير فيديو تسويقي', $1, $2, $3, 24, 168, 'creative'),
        ('موشن جرافيك', 'تصميم رسوم متحركة وموشن جرافيك', $1, $2, $4, 24, 120, 'creative')
    $sql$, v_schema_name) USING v_cat_creative, v_creative_team_id, v_standard_id, v_high_id, v_low_id;
    
    -- الفئات الفرعية للتواصل الاجتماعي
    EXECUTE format($sql$
        INSERT INTO %I.ticket_categories (name, description, parent_id, default_team_id, default_priority_id, sla_response_hours, sla_resolution_hours, section_code) VALUES
        ('إنشاء حساب جديد', 'إنشاء وإعداد حساب على منصة جديدة', $1, $2, $3, 8, 48, 'social'),
        ('جدولة المحتوى', 'جدولة المنشورات والستوريز', $1, $2, $4, 4, 24, 'social'),
        ('إدارة التفاعل', 'الردود والتفاعل مع المتابعين', $1, $2, $5, 1, 4, 'social'),
        ('أزمة سوشيال ميديا', 'التعامل مع أزمة أو تعليقات سلبية', $1, $2, $6, 0.5, 2, 'social'),
        ('تقرير السوشيال ميديا', 'تقارير أداء الحسابات الشهرية', $1, $2, $4, 24, 72, 'social'),
        ('إنفلونسر ماركتنج', 'التعاون مع المؤثرين والمشاهير', $1, $2, $3, 8, 72, 'social')
    $sql$, v_schema_name) USING v_cat_social, v_social_media_id, v_standard_id, v_low_id, v_high_id, v_urgent_id;
    
    -- الفئات الفرعية لتحسين محركات البحث
    EXECUTE format($sql$
        INSERT INTO %I.ticket_categories (name, description, parent_id, default_team_id, default_priority_id, sla_response_hours, sla_resolution_hours, section_code) VALUES
        ('تحليل SEO', 'تحليل وتدقيق الموقع لتحسين محركات البحث', $1, $2, $3, 24, 120, 'seo'),
        ('بناء الروابط', 'حملات بناء الروابط الخارجية', $1, $2, $3, 24, 168, 'seo'),
        ('بحث الكلمات المفتاحية', 'تحليل واقتراح الكلمات المفتاحية', $1, $2, $4, 8, 48, 'seo'),
        ('إعلانات جوجل', 'إعداد وإدارة حملات Google Ads', $1, $2, $4, 4, 24, 'seo'),
        ('إعلانات فيسبوك', 'إعداد وإدارة حملات Meta Ads', $1, $2, $4, 4, 24, 'seo'),
        ('تحسين سرعة الموقع', 'تحسينات تقنية لسرعة الموقع', $1, $2, $5, 8, 72, 'seo'),
        ('تقرير SEO', 'تقارير ترتيب الموقع والكلمات المفتاحية', $1, $2, $4, 24, 72, 'seo')
    $sql$, v_schema_name) USING v_cat_seo, v_seo_sem_id, v_standard_id, v_high_id, v_low_id;
    
    -- الفئات الفرعية لإنتاج المحتوى
    EXECUTE format($sql$
        INSERT INTO %I.ticket_categories (name, description, parent_id, default_team_id, default_priority_id, sla_response_hours, sla_resolution_hours, section_code) VALUES
        ('كتابة مقال', 'كتابة مقالات ومدونات', $1, $2, $3, 8, 72, 'content'),
        ('كتابة نصوص إعلانية', 'كتابة نصوص تسويقية وإعلانية', $1, $2, $4, 4, 24, 'content'),
        ('ترجمة محتوى', 'ترجمة المحتوى التسويقي', $1, $2, $3, 24, 72, 'content'),
        ('تدقيق لغوي', 'مراجعة وتدقيق المحتوى المكتوب', $1, $2, $4, 4, 24, 'content'),
        ('سكريبت فيديو', 'كتابة سيناريوهات الفيديو', $1, $2, $4, 8, 48, 'content'),
        ('محتوى البريد الإلكتروني', 'كتابة رسائل البريد التسويقية', $1, $2, $4, 4, 24, 'content'),
        ('وصف المنتجات', 'كتابة أوصاف المنتجات للمتاجر', $1, $2, $3, 8, 48, 'content')
    $sql$, v_schema_name) USING v_cat_content, v_content_id, v_standard_id, v_high_id;
    
    -- الفئات الفرعية للعلاقات العامة
    EXECUTE format($sql$
        INSERT INTO %I.ticket_categories (name, description, parent_id, default_team_id, default_priority_id, sla_response_hours, sla_resolution_hours, section_code) VALUES
        ('بيان صحفي', 'إعداد وتوزيع بيانات صحفية', $1, $2, $3, 4, 24, 'pr'),
        ('تغطية إعلامية', 'تنظيم تغطية إعلامية لحدث', $1, $2, $4, 8, 72, 'pr'),
        ('إدارة أزمة', 'التعامل مع الأزمات الإعلامية', $1, $2, $5, 0.5, 4, 'pr'),
        ('علاقات الصحافة', 'التواصل مع الصحفيين والإعلاميين', $1, $2, $3, 8, 48, 'pr'),
        ('رعاية فعالية', 'ترتيب رعاية حدث أو فعالية', $1, $2, $3, 24, 168, 'pr'),
        ('تقرير التغطية الإعلامية', 'تقارير عن التغطية والظهور الإعلامي', $1, $2, $4, 24, 72, 'pr')
    $sql$, v_schema_name) USING v_cat_pr, v_pr_id, v_standard_id, v_high_id, v_critical_launch_id;
    
    -- الفئات الفرعية للتحليلات والتقارير
    EXECUTE format($sql$
        INSERT INTO %I.ticket_categories (name, description, parent_id, default_team_id, default_priority_id, sla_response_hours, sla_resolution_hours, section_code) VALUES
        ('تقرير أداء شامل', 'تقرير متكامل عن جميع الأنشطة التسويقية', $1, $2, $3, 48, 168, 'analytics'),
        ('تحليل المنافسين', 'دراسة وتحليل المنافسين', $1, $2, $3, 48, 168, 'analytics'),
        ('تحليل السوق', 'أبحاث ودراسات السوق', $1, $2, $3, 72, 240, 'analytics'),
        ('تتبع التحويلات', 'إعداد وتحليل تتبع التحويلات', $1, $2, $4, 8, 48, 'analytics'),
        ('لوحة تحكم مخصصة', 'إنشاء لوحة تحكم تحليلية مخصصة', $1, $2, $3, 24, 120, 'analytics'),
        ('تحليل ROI', 'تحليل العائد على الاستثمار', $1, $2, $4, 24, 72, 'analytics')
    $sql$, v_schema_name) USING v_cat_analytics, v_analytics_id, v_standard_id, v_high_id;
    
    -- الفئات الفرعية لخدمات العملاء
    EXECUTE format($sql$
        INSERT INTO %I.ticket_categories (name, description, parent_id, default_team_id, default_priority_id, sla_response_hours, sla_resolution_hours, section_code) VALUES
        ('عميل جديد', 'استقبال وتهيئة عميل جديد', $1, $2, $3, 4, 48, 'client'),
        ('اجتماع دوري', 'جدولة اجتماعات المتابعة الدورية', $1, $2, $4, 8, 48, 'client'),
        ('تجديد عقد', 'طلبات تجديد العقود', $1, $2, $3, 24, 168, 'client'),
        ('شكوى عميل', 'التعامل مع شكاوى العملاء', $1, $2, $5, 2, 24, 'client'),
        ('طلب خدمة إضافية', 'طلب خدمات خارج نطاق العقد', $1, $2, $4, 4, 24, 'client'),
        ('استفسار عام', 'استفسارات عامة من العملاء', $1, $2, $4, 2, 8, 'client'),
        ('توثيق المشروع', 'طلب توثيق العمل والمخرجات', $1, $2, $4, 8, 72, 'client')
    $sql$, v_schema_name) USING v_cat_client, v_client_services_id, v_standard_id, v_low_id, v_high_id;
    
    -- ========================================
    -- الخطوة 8: إدراج كتالوج الخدمات
    -- ========================================
    RAISE NOTICE 'إدراج كتالوج الخدمات...';
    
    -- خدمة إطلاق حملة تسويقية
    EXECUTE format($sql$
        INSERT INTO %I.service_catalog 
        (section_code, section_name_ar, agency_name_ar, service_name_ar, description_ar, conditions, required_documents, fees_text, fees_amount, duration_text, duration_hours, workflow, category_id, is_active)
        SELECT 'campaigns', 'الحملات التسويقية', 'إدارة الحملات',
            'إطلاق حملة تسويقية متكاملة',
            'تخطيط وتنفيذ حملة تسويقية شاملة عبر قنوات متعددة.',
            '["تحديد الأهداف والميزانية", "توفير المواد والمعلومات اللازمة", "الموافقة على الاستراتيجية"]'::jsonb,
            '["ملخص العلامة التجارية", "الميزانية المخصصة", "الجمهور المستهدف", "أهداف الحملة"]'::jsonb,
            'حسب حجم الحملة', 0, '2-4 أسابيع', 480,
            '[{"step":1,"text":"تحليل السوق والمنافسين"},{"step":2,"text":"وضع الاستراتيجية"},{"step":3,"text":"إعداد المحتوى والتصاميم"},{"step":4,"text":"الإطلاق والمتابعة"}]'::jsonb,
            c.id, true
        FROM %I.ticket_categories c WHERE c.name = 'إطلاق حملة جديدة' AND c.parent_id IS NOT NULL
    $sql$, v_schema_name, v_schema_name);
    
    -- خدمة تصميم الهوية البصرية
    EXECUTE format($sql$
        INSERT INTO %I.service_catalog 
        (section_code, section_name_ar, agency_name_ar, service_name_ar, description_ar, conditions, required_documents, fees_text, fees_amount, duration_text, duration_hours, workflow, category_id, is_active)
        SELECT 'creative', 'التصميم والإبداع', 'الفريق الإبداعي',
            'تصميم هوية بصرية كاملة',
            'تصميم هوية بصرية متكاملة تشمل الشعار والألوان والخطوط ودليل الاستخدام.',
            '["تقديم رؤية واضحة للعلامة", "الموافقة على المراحل", "توفير معلومات الشركة"]'::jsonb,
            '["معلومات الشركة", "الرؤية والرسالة", "أمثلة تصاميم مفضلة", "المنافسين"]'::jsonb,
            '5,000 - 25,000 ريال', 15000, '3-6 أسابيع', 720,
            '[{"step":1,"text":"جمع المعلومات وتحليل العلامة"},{"step":2,"text":"تقديم مقترحات الشعار"},{"step":3,"text":"تطوير الهوية الكاملة"},{"step":4,"text":"إنتاج دليل الهوية"}]'::jsonb,
            c.id, true
        FROM %I.ticket_categories c WHERE c.name = 'تصميم هوية بصرية' AND c.parent_id IS NOT NULL
    $sql$, v_schema_name, v_schema_name);
    
    -- خدمة إدارة حسابات التواصل الاجتماعي
    EXECUTE format($sql$
        INSERT INTO %I.service_catalog 
        (section_code, section_name_ar, agency_name_ar, service_name_ar, description_ar, conditions, required_documents, fees_text, fees_amount, duration_text, duration_hours, workflow, category_id, is_active)
        SELECT 'social', 'التواصل الاجتماعي', 'فريق السوشيال ميديا',
            'إدارة حسابات التواصل الاجتماعي',
            'إدارة شاملة لحسابات التواصل الاجتماعي تشمل المحتوى والتفاعل والتحليلات.',
            '["توفير صلاحيات الوصول للحسابات", "الموافقة على خطة المحتوى", "التعاون في إنتاج المحتوى"]'::jsonb,
            '["بيانات الحسابات", "دليل العلامة التجارية", "الأهداف الشهرية"]'::jsonb,
            '3,000 - 10,000 ريال شهرياً', 5000, 'خدمة شهرية مستمرة', 720,
            '[{"step":1,"text":"تحليل الحسابات الحالية"},{"step":2,"text":"وضع خطة المحتوى"},{"step":3,"text":"إنتاج ونشر المحتوى"},{"step":4,"text":"التحليل والتقرير الشهري"}]'::jsonb,
            c.id, true
        FROM %I.ticket_categories c WHERE c.name = 'جدولة المحتوى' AND c.parent_id IS NOT NULL
    $sql$, v_schema_name, v_schema_name);
    
    -- خدمة تحسين محركات البحث
    EXECUTE format($sql$
        INSERT INTO %I.service_catalog 
        (section_code, section_name_ar, agency_name_ar, service_name_ar, description_ar, conditions, required_documents, fees_text, fees_amount, duration_text, duration_hours, workflow, category_id, is_active)
        SELECT 'seo', 'تحسين محركات البحث', 'فريق SEO',
            'تحسين ترتيب الموقع في محركات البحث',
            'خدمة SEO شاملة لتحسين ظهور الموقع في نتائج البحث وزيادة الزيارات العضوية.',
            '["توفير صلاحيات الموقع", "القدرة على تعديل المحتوى", "التزام لا يقل عن 6 أشهر"]'::jsonb,
            '["صلاحيات Google Analytics", "صلاحيات Search Console", "صلاحيات تعديل الموقع"]'::jsonb,
            '2,500 - 8,000 ريال شهرياً', 4000, 'خدمة شهرية مستمرة', 720,
            '[{"step":1,"text":"تدقيق شامل للموقع"},{"step":2,"text":"بحث الكلمات المفتاحية"},{"step":3,"text":"تحسين المحتوى والتقنيات"},{"step":4,"text":"بناء الروابط والمتابعة"}]'::jsonb,
            c.id, true
        FROM %I.ticket_categories c WHERE c.name = 'تحليل SEO' AND c.parent_id IS NOT NULL
    $sql$, v_schema_name, v_schema_name);
    
    -- خدمة إنتاج فيديو تسويقي
    EXECUTE format($sql$
        INSERT INTO %I.service_catalog 
        (section_code, section_name_ar, agency_name_ar, service_name_ar, description_ar, conditions, required_documents, fees_text, fees_amount, duration_text, duration_hours, workflow, category_id, is_active)
        SELECT 'creative', 'التصميم والإبداع', 'فريق الإنتاج',
            'إنتاج فيديو تسويقي',
            'إنتاج فيديو تسويقي احترافي من الفكرة إلى التنفيذ النهائي.',
            '["تحديد الهدف والرسالة", "الموافقة على السيناريو", "توفير المواد اللازمة"]'::jsonb,
            '["ملخص المشروع", "الجمهور المستهدف", "المواد المتاحة", "مدة الفيديو المطلوبة"]'::jsonb,
            '3,000 - 50,000 ريال', 10000, '2-4 أسابيع', 480,
            '[{"step":1,"text":"كتابة السيناريو"},{"step":2,"text":"التصوير أو التصميم"},{"step":3,"text":"المونتاج والمؤثرات"},{"step":4,"text":"المراجعة والتسليم"}]'::jsonb,
            c.id, true
        FROM %I.ticket_categories c WHERE c.name = 'إنتاج فيديو' AND c.parent_id IS NOT NULL
    $sql$, v_schema_name, v_schema_name);
    
    -- خدمة كتابة المحتوى
    EXECUTE format($sql$
        INSERT INTO %I.service_catalog 
        (section_code, section_name_ar, agency_name_ar, service_name_ar, description_ar, conditions, required_documents, fees_text, fees_amount, duration_text, duration_hours, workflow, category_id, is_active)
        SELECT 'content', 'إنتاج المحتوى', 'فريق المحتوى',
            'كتابة محتوى تسويقي',
            'كتابة محتوى تسويقي احترافي يشمل المقالات والنصوص الإعلانية والوصف.',
            '["تحديد نوع المحتوى", "توفير المعلومات الأساسية", "تحديد الجمهور المستهدف"]'::jsonb,
            '["موضوع المحتوى", "الكلمات المفتاحية", "نبرة الخطاب", "طول المحتوى"]'::jsonb,
            '100 - 500 ريال للمقال', 200, '2-5 أيام عمل', 72,
            '[{"step":1,"text":"جمع المعلومات والبحث"},{"step":2,"text":"كتابة المسودة"},{"step":3,"text":"المراجعة والتدقيق"},{"step":4,"text":"التسليم النهائي"}]'::jsonb,
            c.id, true
        FROM %I.ticket_categories c WHERE c.name = 'كتابة مقال' AND c.parent_id IS NOT NULL
    $sql$, v_schema_name, v_schema_name);
    
    -- خدمة إدارة الإعلانات المدفوعة
    EXECUTE format($sql$
        INSERT INTO %I.service_catalog 
        (section_code, section_name_ar, agency_name_ar, service_name_ar, description_ar, conditions, required_documents, fees_text, fees_amount, duration_text, duration_hours, workflow, category_id, is_active)
        SELECT 'seo', 'تحسين محركات البحث', 'فريق الإعلانات',
            'إدارة الإعلانات المدفوعة',
            'إدارة حملات الإعلانات المدفوعة على Google وMeta وغيرها.',
            '["تحديد الميزانية الإعلانية", "توفير صلاحيات الحسابات الإعلانية", "الموافقة على الاستهداف"]'::jsonb,
            '["حسابات الإعلانات", "الميزانية الشهرية", "الأهداف والـ KPIs"]'::jsonb,
            '15-20%% من الميزانية الإعلانية', 1500, 'خدمة شهرية', 720,
            '[{"step":1,"text":"تحليل السوق والمنافسين"},{"step":2,"text":"إعداد الحملات والاستهداف"},{"step":3,"text":"الإطلاق والمراقبة"},{"step":4,"text":"التحسين المستمر والتقارير"}]'::jsonb,
            c.id, true
        FROM %I.ticket_categories c WHERE c.name = 'إعلانات جوجل' AND c.parent_id IS NOT NULL
    $sql$, v_schema_name, v_schema_name);
    
    -- خدمة العلاقات العامة
    EXECUTE format($sql$
        INSERT INTO %I.service_catalog 
        (section_code, section_name_ar, agency_name_ar, service_name_ar, description_ar, conditions, required_documents, fees_text, fees_amount, duration_text, duration_hours, workflow, category_id, is_active)
        SELECT 'pr', 'العلاقات العامة', 'فريق العلاقات العامة',
            'حملة علاقات عامة',
            'تنفيذ حملة علاقات عامة شاملة تشمل البيانات الصحفية والتغطية الإعلامية.',
            '["توفير المعلومات والأخبار", "تحديد الرسائل الرئيسية", "التعاون في المقابلات"]'::jsonb,
            '["بيان الشركة", "الأخبار والتحديثات", "قائمة المتحدثين"]'::jsonb,
            '5,000 - 20,000 ريال', 10000, '2-4 أسابيع', 480,
            '[{"step":1,"text":"تحديد الرسائل والجمهور"},{"step":2,"text":"إعداد المواد الإعلامية"},{"step":3,"text":"التواصل مع الإعلام"},{"step":4,"text":"المتابعة وجمع التغطيات"}]'::jsonb,
            c.id, true
        FROM %I.ticket_categories c WHERE c.name = 'تغطية إعلامية' AND c.parent_id IS NOT NULL
    $sql$, v_schema_name, v_schema_name);
    
    -- ========================================
    -- الخطوة 9: الحصول على الأعداد للتحقق
    -- ========================================
    EXECUTE format('SELECT COUNT(*) FROM %I.teams', v_schema_name) INTO v_team_count;
    EXECUTE format('SELECT COUNT(*) FROM %I.ticket_priorities', v_schema_name) INTO v_priority_count;
    EXECUTE format('SELECT COUNT(*) FROM %I.ticket_categories', v_schema_name) INTO v_category_count;
    EXECUTE format('SELECT COUNT(*) FROM %I.service_catalog', v_schema_name) INTO v_service_count;
    
    -- ========================================
    -- الخطوة 10: التسجيل في tenant_templates
    -- ========================================
    DELETE FROM public.tenant_templates WHERE slug = v_template_slug;
    
    INSERT INTO public.tenant_templates (
        name, slug, schema_name, description, industry, icon,
        is_default, is_active, seed_data_tables, metadata
    ) VALUES (
        v_template_name,
        v_template_slug,
        v_schema_name,
        v_description,
        v_industry,
        v_icon,
        v_is_default,
        true,
        ARRAY['teams', 'ticket_priorities', 'ticket_categories', 'service_catalog'],
        jsonb_build_object(
            'created_at', NOW(),
            'version', '1.0.0',
            'seed_data', jsonb_build_object(
                'teams', v_team_count,
                'priorities', v_priority_count,
                'categories', v_category_count,
                'services', v_service_count
            ),
            'features', ARRAY['campaign_management', 'creative_design', 'social_media', 'seo_sem', 'content_production', 'public_relations', 'analytics'],
            'recommended_for', ARRAY['marketing_agencies', 'advertising_agencies', 'digital_agencies', 'pr_firms', 'creative_studios', 'media_companies']
        )
    ) RETURNING id INTO v_template_id;
    
    -- ========================================
    -- رسالة النجاح
    -- ========================================
    RAISE NOTICE '';
    RAISE NOTICE '========================================';
    RAISE NOTICE 'تم إنشاء قالب التسويق والإعلان بنجاح';
    RAISE NOTICE '========================================';
    RAISE NOTICE 'معرف القالب: %', v_template_id;
    RAISE NOTICE 'المخطط: %', v_schema_name;
    RAISE NOTICE 'الفرق: %', v_team_count;
    RAISE NOTICE 'الأولويات: %', v_priority_count;
    RAISE NOTICE 'الفئات: %', v_category_count;
    RAISE NOTICE 'الخدمات: %', v_service_count;
    RAISE NOTICE '========================================';
END $$;

-- =====================================================
-- التحقق
-- =====================================================
SELECT 'الفرق' as نوع_البيانات, COUNT(*) as العدد FROM template_marketing.teams
UNION ALL SELECT 'الأولويات', COUNT(*) FROM template_marketing.ticket_priorities
UNION ALL SELECT 'الفئات الرئيسية', COUNT(*) FROM template_marketing.ticket_categories WHERE parent_id IS NULL
UNION ALL SELECT 'الفئات الفرعية', COUNT(*) FROM template_marketing.ticket_categories WHERE parent_id IS NOT NULL
UNION ALL SELECT 'الخدمات', COUNT(*) FROM template_marketing.service_catalog;

-- عرض الفرق
SELECT name, description FROM template_marketing.teams ORDER BY name;

-- عرض الأولويات
SELECT name, level, response_time_hours, resolution_time_hours, color 
FROM template_marketing.ticket_priorities 
ORDER BY level;
