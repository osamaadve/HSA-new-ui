-- =====================================================
-- إنشاء قالب صناعة العقارات
-- تاريخ الإنشاء: 2026-01-29
-- =====================================================

DO $$
DECLARE
    v_template_slug TEXT := 'realestate';
    v_template_name TEXT := 'قالب دعم العقارات';
    v_industry TEXT := 'realestate';
    v_description TEXT := 'قالب دعم شامل لإدارة العقارات والممتلكات.';
    v_icon TEXT := 'building-2';
    v_is_default BOOLEAN := false;
    
    v_schema_name TEXT;
    v_template_id UUID;
    v_team_count INT;
    v_priority_count INT;
    v_category_count INT;
    clone_result JSONB;
    
    v_maintenance_id UUID; v_leasing_id UUID; v_tenant_id UUID; v_finance_id UUID;
    v_sales_id UUID; v_security_id UUID; v_amenities_id UUID; v_legal_id UUID;
    v_emergency_id UUID; v_high_id UUID; v_medium_id UUID; v_low_id UUID;
    v_cat_maintenance UUID; v_cat_leasing UUID; v_cat_tenant UUID; v_cat_finance UUID;
    v_cat_sales UUID; v_cat_security UUID; v_cat_amenities UUID; v_cat_legal UUID;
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
        ('طوارئ', 1, 1, 4, '#DC2626', false),
        ('مرتفع', 2, 4, 24, '#EA580C', false),
        ('متوسط', 3, 8, 48, '#22C55E', true),
        ('منخفض', 4, 24, 72, '#6B7280', false)
    $sql$, v_schema_name);
    
    EXECUTE format('SELECT id FROM %I.ticket_priorities WHERE level = 1', v_schema_name) INTO v_emergency_id;
    EXECUTE format('SELECT id FROM %I.ticket_priorities WHERE level = 2', v_schema_name) INTO v_high_id;
    EXECUTE format('SELECT id FROM %I.ticket_priorities WHERE level = 3', v_schema_name) INTO v_medium_id;
    EXECUTE format('SELECT id FROM %I.ticket_priorities WHERE level = 4', v_schema_name) INTO v_low_id;
    
    EXECUTE format($sql$
        INSERT INTO %I.teams (name, description, is_active, settings) VALUES
        ('الصيانة', 'صيانة المباني والوحدات', true, '{"auto_assign": true, "distribution_method": "round_robin", "max_tickets_per_agent": 12}'::jsonb),
        ('التأجير', 'عقود الإيجار والتجديد', true, '{"auto_assign": true, "distribution_method": "round_robin", "max_tickets_per_agent": 15}'::jsonb),
        ('خدمة المستأجرين', 'دعم المستأجرين', true, '{"auto_assign": true, "distribution_method": "round_robin", "max_tickets_per_agent": 20}'::jsonb),
        ('المالية', 'الإيجارات والفواتير', true, '{"auto_assign": true, "distribution_method": "round_robin", "max_tickets_per_agent": 15}'::jsonb),
        ('المبيعات', 'بيع وشراء العقارات', true, '{"auto_assign": true, "distribution_method": "round_robin", "max_tickets_per_agent": 10}'::jsonb),
        ('الأمن', 'الأمن والسلامة', true, '{"auto_assign": true, "distribution_method": "round_robin", "max_tickets_per_agent": 10}'::jsonb),
        ('المرافق', 'المرافق والخدمات المشتركة', true, '{"auto_assign": true, "distribution_method": "round_robin", "max_tickets_per_agent": 15}'::jsonb),
        ('الشؤون القانونية', 'العقود والنزاعات', true, '{"auto_assign": false, "distribution_method": "manual", "max_tickets_per_agent": 8}'::jsonb)
    $sql$, v_schema_name);
    
    EXECUTE format('SELECT id FROM %I.teams WHERE name = $1', v_schema_name) INTO v_maintenance_id USING 'الصيانة';
    EXECUTE format('SELECT id FROM %I.teams WHERE name = $1', v_schema_name) INTO v_leasing_id USING 'التأجير';
    EXECUTE format('SELECT id FROM %I.teams WHERE name LIKE $1', v_schema_name) INTO v_tenant_id USING '%%المستأجرين%%';
    EXECUTE format('SELECT id FROM %I.teams WHERE name = $1', v_schema_name) INTO v_finance_id USING 'المالية';
    EXECUTE format('SELECT id FROM %I.teams WHERE name = $1', v_schema_name) INTO v_sales_id USING 'المبيعات';
    EXECUTE format('SELECT id FROM %I.teams WHERE name = $1', v_schema_name) INTO v_security_id USING 'الأمن';
    EXECUTE format('SELECT id FROM %I.teams WHERE name = $1', v_schema_name) INTO v_amenities_id USING 'المرافق';
    EXECUTE format('SELECT id FROM %I.teams WHERE name LIKE $1', v_schema_name) INTO v_legal_id USING '%%القانونية%%';
    
    EXECUTE format($sql$
        INSERT INTO %I.ticket_categories (name, description, icon, section_code, is_active) VALUES
        ('الصيانة', 'إصلاحات الوحدات والمباني', '🔧', 'maintenance', true),
        ('التأجير', 'عقود الإيجار', '📝', 'leasing', true),
        ('خدمات المستأجرين', 'دعم المستأجرين', '🏠', 'tenant', true),
        ('المالية', 'الإيجارات والفواتير', '💰', 'finance', true),
        ('المبيعات', 'بيع وشراء العقارات', '🏢', 'sales', true),
        ('الأمن والسلامة', 'الأمن والطوارئ', '🛡️', 'security', true),
        ('المرافق', 'الخدمات المشتركة', '🏊', 'amenities', true),
        ('القانونية', 'العقود والنزاعات', '⚖️', 'legal', true)
    $sql$, v_schema_name);
    
    EXECUTE format('SELECT id FROM %I.ticket_categories WHERE section_code = $1', v_schema_name) INTO v_cat_maintenance USING 'maintenance';
    EXECUTE format('SELECT id FROM %I.ticket_categories WHERE section_code = $1', v_schema_name) INTO v_cat_leasing USING 'leasing';
    EXECUTE format('SELECT id FROM %I.ticket_categories WHERE section_code = $1', v_schema_name) INTO v_cat_tenant USING 'tenant';
    EXECUTE format('SELECT id FROM %I.ticket_categories WHERE section_code = $1', v_schema_name) INTO v_cat_finance USING 'finance';
    EXECUTE format('SELECT id FROM %I.ticket_categories WHERE section_code = $1', v_schema_name) INTO v_cat_sales USING 'sales';
    EXECUTE format('SELECT id FROM %I.ticket_categories WHERE section_code = $1', v_schema_name) INTO v_cat_security USING 'security';
    EXECUTE format('SELECT id FROM %I.ticket_categories WHERE section_code = $1', v_schema_name) INTO v_cat_amenities USING 'amenities';
    EXECUTE format('SELECT id FROM %I.ticket_categories WHERE section_code = $1', v_schema_name) INTO v_cat_legal USING 'legal';
    
    -- فئات فرعية للصيانة
    EXECUTE format($sql$
        INSERT INTO %I.ticket_categories (name, description, parent_id, default_team_id, default_priority_id, sla_response_hours, sla_resolution_hours, section_code) VALUES
        ('السباكة', 'مشاكل المياه والصرف', $1, $2, $3, 2, 8, 'maintenance'),
        ('الكهرباء', 'مشاكل كهربائية', $1, $2, $3, 2, 8, 'maintenance'),
        ('التكييف', 'التكييف والتدفئة', $1, $2, $4, 4, 24, 'maintenance'),
        ('طلب إصلاح عام', 'إصلاحات متنوعة', $1, $2, $5, 4, 48, 'maintenance'),
        ('صيانة طارئة', 'عطل طارئ', $1, $2, $6, 1, 4, 'maintenance')
    $sql$, v_schema_name) USING v_cat_maintenance, v_maintenance_id, v_high_id, v_medium_id, v_medium_id, v_emergency_id;
    
    -- فئات فرعية للتأجير
    EXECUTE format($sql$
        INSERT INTO %I.ticket_categories (name, description, parent_id, default_team_id, default_priority_id, sla_response_hours, sla_resolution_hours, section_code) VALUES
        ('طلب إيجار', 'التقديم على وحدة', $1, $2, $3, 8, 72, 'leasing'),
        ('تجديد عقد', 'تجديد عقد الإيجار', $1, $2, $3, 8, 72, 'leasing'),
        ('إنهاء عقد', 'إنهاء الإيجار', $1, $2, $4, 8, 48, 'leasing'),
        ('معاينة وحدة', 'طلب معاينة', $1, $2, $5, 4, 24, 'leasing')
    $sql$, v_schema_name) USING v_cat_leasing, v_leasing_id, v_medium_id, v_high_id, v_low_id;
    
    -- فئات فرعية لخدمات المستأجرين
    EXECUTE format($sql$
        INSERT INTO %I.ticket_categories (name, description, parent_id, default_team_id, default_priority_id, sla_response_hours, sla_resolution_hours, section_code) VALUES
        ('استفسار عام', 'سؤال عام', $1, $2, $3, 4, 24, 'tenant'),
        ('شكوى', 'شكوى من المستأجر', $1, $2, $4, 4, 24, 'tenant'),
        ('طلب تصريح', 'تصريح تعديل أو ضيوف', $1, $2, $3, 8, 48, 'tenant'),
        ('مفاتيح وبطاقات', 'فقدان أو نسخ مفاتيح', $1, $2, $5, 2, 8, 'tenant')
    $sql$, v_schema_name) USING v_cat_tenant, v_tenant_id, v_medium_id, v_high_id, v_low_id;
    
    -- فئات فرعية للمالية
    EXECUTE format($sql$
        INSERT INTO %I.ticket_categories (name, description, parent_id, default_team_id, default_priority_id, sla_response_hours, sla_resolution_hours, section_code) VALUES
        ('دفع الإيجار', 'استفسار عن الدفع', $1, $2, $3, 4, 24, 'finance'),
        ('فاتورة خدمات', 'فواتير المياه والكهرباء', $1, $2, $3, 4, 24, 'finance'),
        ('استرداد تأمين', 'طلب استرداد التأمين', $1, $2, $4, 8, 72, 'finance'),
        ('كشف حساب', 'طلب كشف حساب', $1, $2, $4, 4, 24, 'finance')
    $sql$, v_schema_name) USING v_cat_finance, v_finance_id, v_medium_id, v_low_id;
    
    -- فئات فرعية للمبيعات
    EXECUTE format($sql$
        INSERT INTO %I.ticket_categories (name, description, parent_id, default_team_id, default_priority_id, sla_response_hours, sla_resolution_hours, section_code) VALUES
        ('استفسار شراء', 'استفسار عن عقار للبيع', $1, $2, $3, 8, 48, 'sales'),
        ('عرض عقار للبيع', 'رغبة في بيع عقار', $1, $2, $3, 8, 48, 'sales'),
        ('تقييم عقار', 'طلب تقييم', $1, $2, $4, 8, 72, 'sales')
    $sql$, v_schema_name) USING v_cat_sales, v_sales_id, v_medium_id, v_low_id;
    
    -- فئات فرعية للأمن
    EXECUTE format($sql$
        INSERT INTO %I.ticket_categories (name, description, parent_id, default_team_id, default_priority_id, sla_response_hours, sla_resolution_hours, section_code) VALUES
        ('حادثة أمنية', 'الإبلاغ عن حادثة', $1, $2, $3, 1, 4, 'security'),
        ('مشكلة موقف', 'مشاكل المواقف', $1, $2, $4, 4, 24, 'security'),
        ('بلاغ مخالفة', 'مخالفة قوانين المبنى', $1, $2, $4, 4, 24, 'security'),
        ('طلب كاميرات', 'طلب تسجيلات أمنية', $1, $2, $5, 8, 48, 'security')
    $sql$, v_schema_name) USING v_cat_security, v_security_id, v_emergency_id, v_medium_id, v_low_id;
    
    -- فئات فرعية للمرافق
    EXECUTE format($sql$
        INSERT INTO %I.ticket_categories (name, description, parent_id, default_team_id, default_priority_id, sla_response_hours, sla_resolution_hours, section_code) VALUES
        ('حجز مرفق', 'حجز صالة أو مرفق', $1, $2, $3, 8, 48, 'amenities'),
        ('مشكلة في مرفق', 'مشكلة في مرفق مشترك', $1, $2, $4, 4, 24, 'amenities'),
        ('اقتراح تحسين', 'اقتراح لتحسين المرافق', $1, $2, $5, 24, 168, 'amenities')
    $sql$, v_schema_name) USING v_cat_amenities, v_amenities_id, v_medium_id, v_high_id, v_low_id;
    
    -- فئات فرعية للقانونية
    EXECUTE format($sql$
        INSERT INTO %I.ticket_categories (name, description, parent_id, default_team_id, default_priority_id, sla_response_hours, sla_resolution_hours, section_code) VALUES
        ('نزاع إيجار', 'خلاف حول العقد', $1, $2, $3, 8, 72, 'legal'),
        ('استفسار قانوني', 'سؤال قانوني', $1, $2, $4, 8, 72, 'legal'),
        ('إخلاء', 'إجراءات إخلاء', $1, $2, $3, 8, 48, 'legal')
    $sql$, v_schema_name) USING v_cat_legal, v_legal_id, v_high_id, v_medium_id;
    
    EXECUTE format('SELECT COUNT(*) FROM %I.teams', v_schema_name) INTO v_team_count;
    EXECUTE format('SELECT COUNT(*) FROM %I.ticket_priorities', v_schema_name) INTO v_priority_count;
    EXECUTE format('SELECT COUNT(*) FROM %I.ticket_categories', v_schema_name) INTO v_category_count;
    
    DELETE FROM public.tenant_templates WHERE slug = v_template_slug;
    
    INSERT INTO public.tenant_templates (name, slug, schema_name, description, industry, icon, is_default, is_active, seed_data_tables, metadata)
    VALUES (v_template_name, v_template_slug, v_schema_name, v_description, v_industry, v_icon, v_is_default, true,
        ARRAY['teams', 'ticket_priorities', 'ticket_categories'],
        jsonb_build_object('created_at', NOW(), 'version', '1.0.0',
            'seed_data', jsonb_build_object('teams', v_team_count, 'priorities', v_priority_count, 'categories', v_category_count),
            'recommended_for', ARRAY['property_management', 'real_estate', 'building_management']
        )) RETURNING id INTO v_template_id;
    
    RAISE NOTICE 'تم إنشاء قالب العقارات - المعرف: %', v_template_id;
END $$;
