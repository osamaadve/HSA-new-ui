-- =====================================================
-- إنشاء قالب صناعة التعليم
-- تاريخ الإنشاء: 2026-01-29
-- =====================================================

DO $$
DECLARE
    v_template_slug TEXT := 'education';
    v_template_name TEXT := 'قالب دعم التعليم';
    v_industry TEXT := 'education';
    v_description TEXT := 'قالب دعم شامل للمدارس والجامعات والمؤسسات التعليمية.';
    v_icon TEXT := 'graduation-cap';
    v_is_default BOOLEAN := false;
    
    v_schema_name TEXT;
    v_template_id UUID;
    v_team_count INT;
    v_priority_count INT;
    v_category_count INT;
    clone_result JSONB;
    
    v_admissions_id UUID; v_registration_id UUID; v_student_affairs_id UUID; v_academic_id UUID;
    v_finance_id UUID; v_library_id UUID; v_it_id UUID; v_facilities_id UUID;
    v_urgent_id UUID; v_high_id UUID; v_medium_id UUID; v_low_id UUID;
    v_cat_admissions UUID; v_cat_registration UUID; v_cat_academic UUID; v_cat_finance UUID;
    v_cat_student UUID; v_cat_library UUID; v_cat_it UUID; v_cat_facilities UUID;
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
        ('عاجل', 1, 2, 8, '#DC2626', false),
        ('مرتفع', 2, 4, 24, '#EA580C', false),
        ('متوسط', 3, 8, 48, '#22C55E', true),
        ('منخفض', 4, 24, 72, '#6B7280', false)
    $sql$, v_schema_name);
    
    EXECUTE format('SELECT id FROM %I.ticket_priorities WHERE level = 1', v_schema_name) INTO v_urgent_id;
    EXECUTE format('SELECT id FROM %I.ticket_priorities WHERE level = 2', v_schema_name) INTO v_high_id;
    EXECUTE format('SELECT id FROM %I.ticket_priorities WHERE level = 3', v_schema_name) INTO v_medium_id;
    EXECUTE format('SELECT id FROM %I.ticket_priorities WHERE level = 4', v_schema_name) INTO v_low_id;
    
    EXECUTE format($sql$
        INSERT INTO %I.teams (name, description, is_active, settings) VALUES
        ('القبول والتسجيل', 'طلبات القبول والتسجيل', true, '{"auto_assign": true, "distribution_method": "round_robin", "max_tickets_per_agent": 20}'::jsonb),
        ('شؤون الطلاب', 'خدمات الطلاب والإرشاد', true, '{"auto_assign": true, "distribution_method": "round_robin", "max_tickets_per_agent": 15}'::jsonb),
        ('الشؤون الأكاديمية', 'الدرجات والتخرج', true, '{"auto_assign": true, "distribution_method": "round_robin", "max_tickets_per_agent": 15}'::jsonb),
        ('الشؤون المالية', 'الرسوم والمنح', true, '{"auto_assign": true, "distribution_method": "round_robin", "max_tickets_per_agent": 15}'::jsonb),
        ('المكتبة', 'خدمات المكتبة', true, '{"auto_assign": true, "distribution_method": "round_robin", "max_tickets_per_agent": 20}'::jsonb),
        ('تقنية المعلومات', 'الدعم التقني', true, '{"auto_assign": true, "distribution_method": "round_robin", "max_tickets_per_agent": 12}'::jsonb),
        ('المرافق', 'المباني والصيانة', true, '{"auto_assign": true, "distribution_method": "round_robin", "max_tickets_per_agent": 15}'::jsonb)
    $sql$, v_schema_name);
    
    EXECUTE format('SELECT id FROM %I.teams WHERE name LIKE $1', v_schema_name) INTO v_admissions_id USING '%%القبول%%';
    EXECUTE format('SELECT id FROM %I.teams WHERE name LIKE $1', v_schema_name) INTO v_student_affairs_id USING '%%شؤون الطلاب%%';
    EXECUTE format('SELECT id FROM %I.teams WHERE name LIKE $1', v_schema_name) INTO v_academic_id USING '%%الأكاديمية%%';
    EXECUTE format('SELECT id FROM %I.teams WHERE name LIKE $1', v_schema_name) INTO v_finance_id USING '%%المالية%%';
    EXECUTE format('SELECT id FROM %I.teams WHERE name LIKE $1', v_schema_name) INTO v_library_id USING '%%المكتبة%%';
    EXECUTE format('SELECT id FROM %I.teams WHERE name LIKE $1', v_schema_name) INTO v_it_id USING '%%تقنية%%';
    EXECUTE format('SELECT id FROM %I.teams WHERE name LIKE $1', v_schema_name) INTO v_facilities_id USING '%%المرافق%%';
    
    EXECUTE format($sql$
        INSERT INTO %I.ticket_categories (name, description, icon, section_code, is_active) VALUES
        ('القبول', 'طلبات القبول والالتحاق', '📝', 'admissions', true),
        ('التسجيل', 'تسجيل المقررات', '📅', 'registration', true),
        ('الشؤون الأكاديمية', 'الدرجات والتخرج', '🎓', 'academic', true),
        ('المالية', 'الرسوم والمنح', '💰', 'finance', true),
        ('شؤون الطلاب', 'الأنشطة والإرشاد', '👨‍🎓', 'student', true),
        ('المكتبة', 'الاستعارة والمصادر', '📚', 'library', true),
        ('تقنية المعلومات', 'الأنظمة والدعم', '💻', 'it', true),
        ('المرافق', 'المباني والصيانة', '🏫', 'facilities', true)
    $sql$, v_schema_name);
    
    EXECUTE format('SELECT id FROM %I.ticket_categories WHERE section_code = $1', v_schema_name) INTO v_cat_admissions USING 'admissions';
    EXECUTE format('SELECT id FROM %I.ticket_categories WHERE section_code = $1', v_schema_name) INTO v_cat_registration USING 'registration';
    EXECUTE format('SELECT id FROM %I.ticket_categories WHERE section_code = $1', v_schema_name) INTO v_cat_academic USING 'academic';
    EXECUTE format('SELECT id FROM %I.ticket_categories WHERE section_code = $1', v_schema_name) INTO v_cat_finance USING 'finance';
    EXECUTE format('SELECT id FROM %I.ticket_categories WHERE section_code = $1', v_schema_name) INTO v_cat_student USING 'student';
    EXECUTE format('SELECT id FROM %I.ticket_categories WHERE section_code = $1', v_schema_name) INTO v_cat_library USING 'library';
    EXECUTE format('SELECT id FROM %I.ticket_categories WHERE section_code = $1', v_schema_name) INTO v_cat_it USING 'it';
    EXECUTE format('SELECT id FROM %I.ticket_categories WHERE section_code = $1', v_schema_name) INTO v_cat_facilities USING 'facilities';
    
    -- فئات فرعية للقبول
    EXECUTE format($sql$
        INSERT INTO %I.ticket_categories (name, description, parent_id, default_team_id, default_priority_id, sla_response_hours, sla_resolution_hours, section_code) VALUES
        ('طلب قبول جديد', 'التقديم على برنامج', $1, $2, $3, 8, 72, 'admissions'),
        ('حالة الطلب', 'متابعة طلب القبول', $1, $2, $3, 4, 24, 'admissions'),
        ('وثائق ناقصة', 'استكمال الوثائق', $1, $2, $4, 2, 8, 'admissions'),
        ('تحويل', 'التحويل من مؤسسة أخرى', $1, $2, $3, 8, 72, 'admissions')
    $sql$, v_schema_name) USING v_cat_admissions, v_admissions_id, v_medium_id, v_high_id;
    
    -- فئات فرعية للتسجيل
    EXECUTE format($sql$
        INSERT INTO %I.ticket_categories (name, description, parent_id, default_team_id, default_priority_id, sla_response_hours, sla_resolution_hours, section_code) VALUES
        ('تسجيل مقرر', 'إضافة مقرر', $1, $2, $3, 4, 24, 'registration'),
        ('سحب مقرر', 'إلغاء تسجيل', $1, $2, $4, 4, 24, 'registration'),
        ('تعارض جدول', 'مشكلة في الجدول', $1, $2, $4, 2, 8, 'registration'),
        ('اعتذار', 'الاعتذار عن الفصل', $1, $2, $5, 4, 48, 'registration')
    $sql$, v_schema_name) USING v_cat_registration, v_admissions_id, v_medium_id, v_high_id, v_urgent_id;
    
    -- فئات فرعية للأكاديمية
    EXECUTE format($sql$
        INSERT INTO %I.ticket_categories (name, description, parent_id, default_team_id, default_priority_id, sla_response_hours, sla_resolution_hours, section_code) VALUES
        ('استفسار درجات', 'أسئلة عن النتائج', $1, $2, $3, 4, 24, 'academic'),
        ('طلب شهادة', 'شهادة أكاديمية', $1, $2, $3, 8, 72, 'academic'),
        ('تعديل درجة', 'مراجعة درجة', $1, $2, $4, 4, 48, 'academic'),
        ('التخرج', 'استفسارات التخرج', $1, $2, $3, 8, 72, 'academic')
    $sql$, v_schema_name) USING v_cat_academic, v_academic_id, v_medium_id, v_high_id;
    
    -- فئات فرعية للمالية
    EXECUTE format($sql$
        INSERT INTO %I.ticket_categories (name, description, parent_id, default_team_id, default_priority_id, sla_response_hours, sla_resolution_hours, section_code) VALUES
        ('استفسار رسوم', 'أسئلة عن الرسوم', $1, $2, $3, 4, 24, 'finance'),
        ('طلب منحة', 'التقديم على منحة', $1, $2, $3, 8, 72, 'finance'),
        ('مشكلة دفع', 'مشكلة في السداد', $1, $2, $4, 2, 8, 'finance'),
        ('استرداد', 'طلب استرداد', $1, $2, $3, 8, 72, 'finance')
    $sql$, v_schema_name) USING v_cat_finance, v_finance_id, v_medium_id, v_high_id;
    
    -- فئات فرعية لشؤون الطلاب
    EXECUTE format($sql$
        INSERT INTO %I.ticket_categories (name, description, parent_id, default_team_id, default_priority_id, sla_response_hours, sla_resolution_hours, section_code) VALUES
        ('الأنشطة', 'الأندية والفعاليات', $1, $2, $3, 8, 48, 'student'),
        ('السكن', 'طلبات السكن', $1, $2, $4, 4, 24, 'student'),
        ('الإرشاد', 'طلب موعد إرشاد', $1, $2, $3, 8, 48, 'student'),
        ('شكوى', 'شكوى طالب', $1, $2, $4, 4, 24, 'student')
    $sql$, v_schema_name) USING v_cat_student, v_student_affairs_id, v_medium_id, v_high_id;
    
    -- فئات فرعية للمكتبة
    EXECUTE format($sql$
        INSERT INTO %I.ticket_categories (name, description, parent_id, default_team_id, default_priority_id, sla_response_hours, sla_resolution_hours, section_code) VALUES
        ('استعارة', 'طلب استعارة', $1, $2, $3, 2, 8, 'library'),
        ('غرامة', 'استفسار غرامات', $1, $2, $4, 4, 24, 'library'),
        ('مصادر إلكترونية', 'الوصول للمصادر', $1, $2, $3, 2, 8, 'library')
    $sql$, v_schema_name) USING v_cat_library, v_library_id, v_medium_id, v_low_id;
    
    -- فئات فرعية لتقنية المعلومات
    EXECUTE format($sql$
        INSERT INTO %I.ticket_categories (name, description, parent_id, default_team_id, default_priority_id, sla_response_hours, sla_resolution_hours, section_code) VALUES
        ('نظام التعلم', 'مشاكل LMS', $1, $2, $3, 2, 8, 'it'),
        ('البريد الجامعي', 'مشاكل البريد', $1, $2, $3, 2, 8, 'it'),
        ('الشبكة', 'مشاكل الاتصال', $1, $2, $3, 2, 8, 'it'),
        ('طلب حساب', 'حساب جديد', $1, $2, $4, 2, 8, 'it')
    $sql$, v_schema_name) USING v_cat_it, v_it_id, v_medium_id, v_high_id;
    
    -- فئات فرعية للمرافق
    EXECUTE format($sql$
        INSERT INTO %I.ticket_categories (name, description, parent_id, default_team_id, default_priority_id, sla_response_hours, sla_resolution_hours, section_code) VALUES
        ('صيانة', 'طلب صيانة', $1, $2, $3, 4, 24, 'facilities'),
        ('حجز قاعة', 'حجز مرفق', $1, $2, $4, 8, 48, 'facilities'),
        ('النظافة', 'طلب تنظيف', $1, $2, $3, 2, 8, 'facilities'),
        ('الأمن', 'مشاكل أمنية', $1, $2, $5, 1, 4, 'facilities')
    $sql$, v_schema_name) USING v_cat_facilities, v_facilities_id, v_medium_id, v_low_id, v_urgent_id;
    
    EXECUTE format('SELECT COUNT(*) FROM %I.teams', v_schema_name) INTO v_team_count;
    EXECUTE format('SELECT COUNT(*) FROM %I.ticket_priorities', v_schema_name) INTO v_priority_count;
    EXECUTE format('SELECT COUNT(*) FROM %I.ticket_categories', v_schema_name) INTO v_category_count;
    
    DELETE FROM public.tenant_templates WHERE slug = v_template_slug;
    
    INSERT INTO public.tenant_templates (name, slug, schema_name, description, industry, icon, is_default, is_active, seed_data_tables, metadata)
    VALUES (v_template_name, v_template_slug, v_schema_name, v_description, v_industry, v_icon, v_is_default, true,
        ARRAY['teams', 'ticket_priorities', 'ticket_categories'],
        jsonb_build_object('created_at', NOW(), 'version', '1.0.0',
            'seed_data', jsonb_build_object('teams', v_team_count, 'priorities', v_priority_count, 'categories', v_category_count),
            'recommended_for', ARRAY['universities', 'schools', 'colleges']
        )) RETURNING id INTO v_template_id;
    
    RAISE NOTICE 'تم إنشاء قالب التعليم - المعرف: %', v_template_id;
END $$;
