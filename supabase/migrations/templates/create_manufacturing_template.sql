-- =====================================================
-- إنشاء قالب صناعة التصنيع
-- تاريخ الإنشاء: 2026-01-29
-- =====================================================

DO $$
DECLARE
    v_template_slug TEXT := 'manufacturing';
    v_template_name TEXT := 'قالب دعم التصنيع';
    v_industry TEXT := 'manufacturing';
    v_description TEXT := 'قالب دعم شامل للمصانع والإنتاج الصناعي.';
    v_icon TEXT := 'factory';
    v_is_default BOOLEAN := false;
    
    v_schema_name TEXT;
    v_template_id UUID;
    v_team_count INT;
    v_priority_count INT;
    v_category_count INT;
    clone_result JSONB;
    
    v_production_id UUID; v_maintenance_id UUID; v_quality_id UUID; v_warehouse_id UUID;
    v_safety_id UUID; v_procurement_id UUID; v_hr_id UUID; v_it_id UUID;
    v_critical_id UUID; v_high_id UUID; v_medium_id UUID; v_low_id UUID;
    v_cat_production UUID; v_cat_maintenance UUID; v_cat_quality UUID; v_cat_warehouse UUID;
    v_cat_safety UUID; v_cat_procurement UUID; v_cat_hr UUID; v_cat_it UUID;
BEGIN
    v_schema_name := 'template_' || v_template_slug;
    
    IF EXISTS (SELECT 1 FROM information_schema.schemata WHERE schema_name = v_schema_name) THEN
        EXECUTE format('DROP SCHEMA %I CASCADE', v_schema_name);
    END IF;
    
    IF NOT EXISTS (SELECT 1 FROM information_schema.schemata WHERE schema_name = 'template') THEN
        RAISE EXCEPTION 'مخطط القالب الأساسي غير موجود';
    END IF;
    
    clone_result := public.clone_schema('template', v_schema_name, false, ARRAY[]::TEXT[]);
    
    EXECUTE format('DELETE FROM %I.service_catalog', v_schema_name);
    EXECUTE format('DELETE FROM %I.ticket_categories WHERE parent_id IS NOT NULL', v_schema_name);
    EXECUTE format('DELETE FROM %I.ticket_categories WHERE parent_id IS NULL', v_schema_name);
    EXECUTE format('DELETE FROM %I.teams', v_schema_name);
    EXECUTE format('DELETE FROM %I.ticket_priorities', v_schema_name);
    EXECUTE format('DELETE FROM %I.districts', v_schema_name);

    EXECUTE format($sql$
        INSERT INTO %I.ticket_priorities (name, level, response_time_hours, resolution_time_hours, color, is_default) VALUES
        ('حرج - توقف الإنتاج', 1, 0.5, 2, '#DC2626', false),
        ('مرتفع', 2, 2, 8, '#EA580C', false),
        ('متوسط', 3, 4, 24, '#22C55E', true),
        ('منخفض', 4, 8, 72, '#6B7280', false)
    $sql$, v_schema_name);
    
    EXECUTE format('SELECT id FROM %I.ticket_priorities WHERE level = 1', v_schema_name) INTO v_critical_id;
    EXECUTE format('SELECT id FROM %I.ticket_priorities WHERE level = 2', v_schema_name) INTO v_high_id;
    EXECUTE format('SELECT id FROM %I.ticket_priorities WHERE level = 3', v_schema_name) INTO v_medium_id;
    EXECUTE format('SELECT id FROM %I.ticket_priorities WHERE level = 4', v_schema_name) INTO v_low_id;
    
    EXECUTE format($sql$
        INSERT INTO %I.teams (name, description, is_active, settings) VALUES
        ('الإنتاج', 'خطوط الإنتاج والتشغيل', true, '{"auto_assign": true, "distribution_method": "round_robin", "max_tickets_per_agent": 10}'::jsonb),
        ('الصيانة', 'صيانة المعدات والآلات', true, '{"auto_assign": true, "distribution_method": "round_robin", "max_tickets_per_agent": 8}'::jsonb),
        ('الجودة', 'مراقبة وضمان الجودة', true, '{"auto_assign": true, "distribution_method": "round_robin", "max_tickets_per_agent": 12}'::jsonb),
        ('المستودعات', 'التخزين والمخزون', true, '{"auto_assign": true, "distribution_method": "round_robin", "max_tickets_per_agent": 15}'::jsonb),
        ('السلامة', 'الصحة والسلامة المهنية', true, '{"auto_assign": true, "distribution_method": "round_robin", "max_tickets_per_agent": 8}'::jsonb),
        ('المشتريات', 'الشراء والتوريد', true, '{"auto_assign": true, "distribution_method": "round_robin", "max_tickets_per_agent": 15}'::jsonb),
        ('الموارد البشرية', 'شؤون الموظفين', true, '{"auto_assign": true, "distribution_method": "round_robin", "max_tickets_per_agent": 12}'::jsonb),
        ('تقنية المعلومات', 'أنظمة الإنتاج والدعم', true, '{"auto_assign": true, "distribution_method": "round_robin", "max_tickets_per_agent": 10}'::jsonb)
    $sql$, v_schema_name);
    
    EXECUTE format('SELECT id FROM %I.teams WHERE name = $1', v_schema_name) INTO v_production_id USING 'الإنتاج';
    EXECUTE format('SELECT id FROM %I.teams WHERE name = $1', v_schema_name) INTO v_maintenance_id USING 'الصيانة';
    EXECUTE format('SELECT id FROM %I.teams WHERE name = $1', v_schema_name) INTO v_quality_id USING 'الجودة';
    EXECUTE format('SELECT id FROM %I.teams WHERE name = $1', v_schema_name) INTO v_warehouse_id USING 'المستودعات';
    EXECUTE format('SELECT id FROM %I.teams WHERE name = $1', v_schema_name) INTO v_safety_id USING 'السلامة';
    EXECUTE format('SELECT id FROM %I.teams WHERE name = $1', v_schema_name) INTO v_procurement_id USING 'المشتريات';
    EXECUTE format('SELECT id FROM %I.teams WHERE name LIKE $1', v_schema_name) INTO v_hr_id USING '%%الموارد%%';
    EXECUTE format('SELECT id FROM %I.teams WHERE name LIKE $1', v_schema_name) INTO v_it_id USING '%%تقنية%%';
    
    EXECUTE format($sql$
        INSERT INTO %I.ticket_categories (name, description, icon, section_code, is_active) VALUES
        ('الإنتاج', 'خطوط الإنتاج والتشغيل', '🏭', 'production', true),
        ('الصيانة', 'صيانة المعدات', '🔧', 'maintenance', true),
        ('الجودة', 'مراقبة الجودة', '✅', 'quality', true),
        ('المستودعات', 'التخزين والمخزون', '📦', 'warehouse', true),
        ('السلامة', 'الصحة والسلامة', '⚠️', 'safety', true),
        ('المشتريات', 'الشراء والتوريد', '🛒', 'procurement', true),
        ('الموارد البشرية', 'شؤون الموظفين', '👥', 'hr', true),
        ('تقنية المعلومات', 'أنظمة وبرامج', '💻', 'it', true)
    $sql$, v_schema_name);
    
    EXECUTE format('SELECT id FROM %I.ticket_categories WHERE section_code = $1', v_schema_name) INTO v_cat_production USING 'production';
    EXECUTE format('SELECT id FROM %I.ticket_categories WHERE section_code = $1', v_schema_name) INTO v_cat_maintenance USING 'maintenance';
    EXECUTE format('SELECT id FROM %I.ticket_categories WHERE section_code = $1', v_schema_name) INTO v_cat_quality USING 'quality';
    EXECUTE format('SELECT id FROM %I.ticket_categories WHERE section_code = $1', v_schema_name) INTO v_cat_warehouse USING 'warehouse';
    EXECUTE format('SELECT id FROM %I.ticket_categories WHERE section_code = $1', v_schema_name) INTO v_cat_safety USING 'safety';
    EXECUTE format('SELECT id FROM %I.ticket_categories WHERE section_code = $1', v_schema_name) INTO v_cat_procurement USING 'procurement';
    EXECUTE format('SELECT id FROM %I.ticket_categories WHERE section_code = $1', v_schema_name) INTO v_cat_hr USING 'hr';
    EXECUTE format('SELECT id FROM %I.ticket_categories WHERE section_code = $1', v_schema_name) INTO v_cat_it USING 'it';
    
    -- فئات فرعية للإنتاج
    EXECUTE format($sql$
        INSERT INTO %I.ticket_categories (name, description, parent_id, default_team_id, default_priority_id, sla_response_hours, sla_resolution_hours, section_code) VALUES
        ('توقف خط', 'توقف خط الإنتاج', $1, $2, $3, 0.5, 2, 'production'),
        ('تأخر الإنتاج', 'تأخر في الجدول', $1, $2, $4, 2, 8, 'production'),
        ('طلب مواد', 'نقص في المواد الخام', $1, $2, $4, 2, 8, 'production'),
        ('مشكلة جودة إنتاج', 'منتج غير مطابق', $1, $2, $4, 1, 4, 'production')
    $sql$, v_schema_name) USING v_cat_production, v_production_id, v_critical_id, v_high_id;
    
    -- فئات فرعية للصيانة
    EXECUTE format($sql$
        INSERT INTO %I.ticket_categories (name, description, parent_id, default_team_id, default_priority_id, sla_response_hours, sla_resolution_hours, section_code) VALUES
        ('عطل طارئ', 'عطل مفاجئ في المعدات', $1, $2, $3, 0.5, 2, 'maintenance'),
        ('صيانة وقائية', 'طلب صيانة دورية', $1, $2, $4, 8, 72, 'maintenance'),
        ('طلب قطع غيار', 'طلب قطعة غيار', $1, $2, $5, 4, 24, 'maintenance'),
        ('صيانة مبنى', 'صيانة المرافق', $1, $2, $5, 8, 48, 'maintenance')
    $sql$, v_schema_name) USING v_cat_maintenance, v_maintenance_id, v_critical_id, v_low_id, v_medium_id;
    
    -- فئات فرعية للجودة
    EXECUTE format($sql$
        INSERT INTO %I.ticket_categories (name, description, parent_id, default_team_id, default_priority_id, sla_response_hours, sla_resolution_hours, section_code) VALUES
        ('منتج معيب', 'الإبلاغ عن منتج معيب', $1, $2, $3, 2, 8, 'quality'),
        ('عدم مطابقة', 'عدم مطابقة للمواصفات', $1, $2, $3, 2, 8, 'quality'),
        ('شكوى عميل', 'شكوى من جودة المنتج', $1, $2, $4, 4, 24, 'quality'),
        ('طلب فحص', 'طلب فحص جودة', $1, $2, $5, 4, 24, 'quality')
    $sql$, v_schema_name) USING v_cat_quality, v_quality_id, v_high_id, v_high_id, v_medium_id;
    
    -- فئات فرعية للمستودعات
    EXECUTE format($sql$
        INSERT INTO %I.ticket_categories (name, description, parent_id, default_team_id, default_priority_id, sla_response_hours, sla_resolution_hours, section_code) VALUES
        ('نقص مخزون', 'المخزون يقترب من الحد الأدنى', $1, $2, $3, 4, 24, 'warehouse'),
        ('استلام شحنة', 'مشكلة في استلام', $1, $2, $4, 2, 8, 'warehouse'),
        ('شحن طلب', 'طلب شحن منتجات', $1, $2, $5, 4, 24, 'warehouse'),
        ('جرد', 'طلب جرد أو تعديل', $1, $2, $5, 8, 48, 'warehouse')
    $sql$, v_schema_name) USING v_cat_warehouse, v_warehouse_id, v_high_id, v_high_id, v_medium_id;
    
    -- فئات فرعية للسلامة
    EXECUTE format($sql$
        INSERT INTO %I.ticket_categories (name, description, parent_id, default_team_id, default_priority_id, sla_response_hours, sla_resolution_hours, section_code) VALUES
        ('حادث عمل', 'الإبلاغ عن حادث', $1, $2, $3, 0.25, 1, 'safety'),
        ('خطر محتمل', 'الإبلاغ عن خطر', $1, $2, $4, 1, 4, 'safety'),
        ('طلب معدات سلامة', 'طلب معدات وقاية', $1, $2, $5, 8, 48, 'safety'),
        ('تدريب سلامة', 'طلب تدريب سلامة', $1, $2, $6, 24, 168, 'safety')
    $sql$, v_schema_name) USING v_cat_safety, v_safety_id, v_critical_id, v_high_id, v_medium_id, v_low_id;
    
    -- فئات فرعية للمشتريات
    EXECUTE format($sql$
        INSERT INTO %I.ticket_categories (name, description, parent_id, default_team_id, default_priority_id, sla_response_hours, sla_resolution_hours, section_code) VALUES
        ('طلب شراء', 'طلب شراء جديد', $1, $2, $3, 8, 48, 'procurement'),
        ('تأخر توريد', 'تأخر في التوريد', $1, $2, $4, 4, 24, 'procurement'),
        ('مشكلة مورد', 'مشكلة مع مورد', $1, $2, $4, 4, 24, 'procurement'),
        ('طلب عروض أسعار', 'طلب عروض سعر', $1, $2, $3, 8, 72, 'procurement')
    $sql$, v_schema_name) USING v_cat_procurement, v_procurement_id, v_medium_id, v_high_id;
    
    -- فئات فرعية للموارد البشرية
    EXECUTE format($sql$
        INSERT INTO %I.ticket_categories (name, description, parent_id, default_team_id, default_priority_id, sla_response_hours, sla_resolution_hours, section_code) VALUES
        ('طلب إجازة', 'طلب إجازة', $1, $2, $3, 8, 48, 'hr'),
        ('مشكلة راتب', 'استفسار عن الراتب', $1, $2, $4, 8, 48, 'hr'),
        ('طلب تدريب', 'طلب تدريب', $1, $2, $5, 24, 168, 'hr'),
        ('شكوى', 'شكوى موظف', $1, $2, $4, 4, 24, 'hr')
    $sql$, v_schema_name) USING v_cat_hr, v_hr_id, v_medium_id, v_high_id, v_low_id;
    
    -- فئات فرعية لتقنية المعلومات
    EXECUTE format($sql$
        INSERT INTO %I.ticket_categories (name, description, parent_id, default_team_id, default_priority_id, sla_response_hours, sla_resolution_hours, section_code) VALUES
        ('عطل نظام', 'عطل في نظام الإنتاج', $1, $2, $3, 0.5, 2, 'it'),
        ('مشكلة حاسب', 'مشكلة في جهاز', $1, $2, $4, 4, 24, 'it'),
        ('طلب حساب', 'حساب جديد أو صلاحيات', $1, $2, $5, 4, 24, 'it'),
        ('طلب برنامج', 'طلب برنامج جديد', $1, $2, $5, 8, 72, 'it')
    $sql$, v_schema_name) USING v_cat_it, v_it_id, v_critical_id, v_medium_id, v_low_id;
    
    EXECUTE format('SELECT COUNT(*) FROM %I.teams', v_schema_name) INTO v_team_count;
    EXECUTE format('SELECT COUNT(*) FROM %I.ticket_priorities', v_schema_name) INTO v_priority_count;
    EXECUTE format('SELECT COUNT(*) FROM %I.ticket_categories', v_schema_name) INTO v_category_count;
    
    DELETE FROM public.tenant_templates WHERE slug = v_template_slug;
    
    INSERT INTO public.tenant_templates (name, slug, schema_name, description, industry, icon, is_default, is_active, seed_data_tables, metadata)
    VALUES (v_template_name, v_template_slug, v_schema_name, v_description, v_industry, v_icon, v_is_default, true,
        ARRAY['teams', 'ticket_priorities', 'ticket_categories'],
        jsonb_build_object('created_at', NOW(), 'version', '1.0.0',
            'seed_data', jsonb_build_object('teams', v_team_count, 'priorities', v_priority_count, 'categories', v_category_count),
            'recommended_for', ARRAY['factories', 'manufacturing', 'production']
        )) RETURNING id INTO v_template_id;
    
    RAISE NOTICE 'تم إنشاء قالب التصنيع - المعرف: %', v_template_id;
END $$;
