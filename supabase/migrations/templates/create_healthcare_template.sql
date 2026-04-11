-- =====================================================
-- إنشاء قالب صناعة الرعاية الصحية
-- تاريخ الإنشاء: 2026-01-29
-- =====================================================
-- قالب للمستشفيات والعيادات والمراكز الطبية
-- بناءً على هيكل phase4_taiz_complete_seed_data.sql
-- =====================================================

DO $$
DECLARE
    v_template_slug TEXT := 'healthcare';
    v_template_name TEXT := 'قالب دعم الرعاية الصحية';
    v_industry TEXT := 'healthcare';
    v_description TEXT := 'قالب دعم شامل للمستشفيات والعيادات والمراكز الطبية. يشمل الطوارئ وخدمات المرضى والسجلات الطبية والفوترة والمختبر والصيدلية والعيادات الخارجية.';
    v_icon TEXT := 'heart-pulse';
    v_is_default BOOLEAN := false;
    
    v_schema_name TEXT;
    v_template_id UUID;
    v_team_count INT;
    v_priority_count INT;
    v_category_count INT;
    v_service_count INT;
    clone_result JSONB;
    
    -- معرفات الفرق
    v_emergency_team_id UUID;
    v_patient_services_id UUID;
    v_medical_records_id UUID;
    v_billing_id UUID;
    v_laboratory_id UUID;
    v_pharmacy_id UUID;
    v_outpatient_id UUID;
    v_it_id UUID;
    
    -- معرفات الأولويات
    v_life_threat_id UUID;
    v_critical_id UUID;
    v_urgent_id UUID;
    v_high_id UUID;
    v_standard_id UUID;
    v_low_id UUID;
    v_scheduled_id UUID;
    
    -- معرفات الفئات
    v_cat_emergency UUID;
    v_cat_patient UUID;
    v_cat_records UUID;
    v_cat_billing UUID;
    v_cat_lab UUID;
    v_cat_pharmacy UUID;
    v_cat_outpatient UUID;
    v_cat_it UUID;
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
    -- الخطوة 4: إدراج أولويات الرعاية الصحية (7)
    -- ========================================
    RAISE NOTICE 'إدراج أولويات الرعاية الصحية...';
    EXECUTE format($sql$
        INSERT INTO %I.ticket_priorities (name, level, response_time_hours, resolution_time_hours, color, is_default) VALUES
        ('حالة مهددة للحياة', 1, 0.25, 1, '#DC2626', false),
        ('حرج', 2, 1, 4, '#EA580C', false),
        ('عاجل', 3, 2, 8, '#F59E0B', false),
        ('مرتفع', 4, 4, 24, '#EAB308', false),
        ('متوسط', 5, 8, 48, '#22C55E', true),
        ('منخفض', 6, 24, 72, '#6B7280', false),
        ('مجدول', 7, 48, 168, '#3B82F6', false)
    $sql$, v_schema_name);
    
    -- الحصول على معرفات الأولويات
    EXECUTE format('SELECT id FROM %I.ticket_priorities WHERE level = 1', v_schema_name) INTO v_life_threat_id;
    EXECUTE format('SELECT id FROM %I.ticket_priorities WHERE level = 2', v_schema_name) INTO v_critical_id;
    EXECUTE format('SELECT id FROM %I.ticket_priorities WHERE level = 3', v_schema_name) INTO v_urgent_id;
    EXECUTE format('SELECT id FROM %I.ticket_priorities WHERE level = 4', v_schema_name) INTO v_high_id;
    EXECUTE format('SELECT id FROM %I.ticket_priorities WHERE level = 5', v_schema_name) INTO v_standard_id;
    EXECUTE format('SELECT id FROM %I.ticket_priorities WHERE level = 6', v_schema_name) INTO v_low_id;
    EXECUTE format('SELECT id FROM %I.ticket_priorities WHERE level = 7', v_schema_name) INTO v_scheduled_id;
    
    -- ========================================
    -- الخطوة 5: إدراج فرق الرعاية الصحية (8)
    -- ========================================
    RAISE NOTICE 'إدراج فرق الرعاية الصحية...';
    EXECUTE format($sql$
        INSERT INTO %I.teams (name, description, is_active, settings) VALUES
        ('فريق الطوارئ', 'حالات الطوارئ الطبية والرعاية الحرجة والعناية المركزة', true, 
            '{"auto_assign": true, "distribution_method": "round_robin", "max_tickets_per_agent": 5}'::jsonb),
        ('خدمات المرضى', 'استفسارات المرضى العامة والمواعيد والفواتير والشكاوى', true,
            '{"auto_assign": true, "distribution_method": "round_robin", "max_tickets_per_agent": 15}'::jsonb),
        ('السجلات الطبية', 'طلبات السجلات الصحية والنقل والتوثيق والأرشيف', true,
            '{"auto_assign": true, "distribution_method": "round_robin", "max_tickets_per_agent": 20}'::jsonb),
        ('التأمين والفوترة', 'مطالبات التأمين واستفسارات الفواتير وخطط الدفع', true,
            '{"auto_assign": true, "distribution_method": "round_robin", "max_tickets_per_agent": 15}'::jsonb),
        ('المختبر', 'نتائج الفحوصات وجدولة التحاليل واستفسارات العينات', true,
            '{"auto_assign": true, "distribution_method": "round_robin", "max_tickets_per_agent": 20}'::jsonb),
        ('الصيدلية', 'استفسارات الوصفات والصرف والأدوية والتفاعلات الدوائية', true,
            '{"auto_assign": true, "distribution_method": "round_robin", "max_tickets_per_agent": 15}'::jsonb),
        ('العيادات الخارجية', 'مواعيد العيادات وإحالات الأخصائيين والمتابعة', true,
            '{"auto_assign": true, "distribution_method": "round_robin", "max_tickets_per_agent": 20}'::jsonb),
        ('تقنية المعلومات', 'دعم تقنية المعلومات الصحية ونظام السجلات الإلكترونية', true,
            '{"auto_assign": true, "distribution_method": "round_robin", "max_tickets_per_agent": 10}'::jsonb)
    $sql$, v_schema_name);
    
    -- الحصول على معرفات الفرق
    EXECUTE format('SELECT id FROM %I.teams WHERE name LIKE $1', v_schema_name) INTO v_emergency_team_id USING '%%الطوارئ%%';
    EXECUTE format('SELECT id FROM %I.teams WHERE name LIKE $1', v_schema_name) INTO v_patient_services_id USING '%%المرضى%%';
    EXECUTE format('SELECT id FROM %I.teams WHERE name LIKE $1', v_schema_name) INTO v_medical_records_id USING '%%السجلات%%';
    EXECUTE format('SELECT id FROM %I.teams WHERE name LIKE $1', v_schema_name) INTO v_billing_id USING '%%التأمين%%';
    EXECUTE format('SELECT id FROM %I.teams WHERE name LIKE $1', v_schema_name) INTO v_laboratory_id USING '%%المختبر%%';
    EXECUTE format('SELECT id FROM %I.teams WHERE name LIKE $1', v_schema_name) INTO v_pharmacy_id USING '%%الصيدلية%%';
    EXECUTE format('SELECT id FROM %I.teams WHERE name LIKE $1', v_schema_name) INTO v_outpatient_id USING '%%العيادات%%';
    EXECUTE format('SELECT id FROM %I.teams WHERE name LIKE $1', v_schema_name) INTO v_it_id USING '%%تقنية%%';
    
    -- ========================================
    -- الخطوة 6: إدراج الفئات الرئيسية (8)
    -- ========================================
    RAISE NOTICE 'إدراج الفئات الرئيسية...';
    EXECUTE format($sql$
        INSERT INTO %I.ticket_categories (name, description, icon, section_code, is_active) VALUES
        ('خدمات الطوارئ', 'حالات الطوارئ والرعاية العاجلة', '🚨', 'emergency', true),
        ('خدمات المرضى', 'استفسارات ومتابعة المرضى', '🏥', 'patient', true),
        ('السجلات الطبية', 'السجلات الصحية والتوثيق', '📋', 'records', true),
        ('التأمين والفوترة', 'التأمين الصحي والفواتير', '💳', 'billing', true),
        ('المختبر والتحاليل', 'الفحوصات المخبرية والنتائج', '🔬', 'laboratory', true),
        ('الصيدلية', 'الأدوية والوصفات الطبية', '💊', 'pharmacy', true),
        ('العيادات الخارجية', 'مواعيد العيادات والأخصائيين', '🩺', 'outpatient', true),
        ('تقنية المعلومات', 'الدعم التقني والأنظمة', '💻', 'it', true)
    $sql$, v_schema_name);
    
    -- الحصول على معرفات الفئات الرئيسية
    EXECUTE format('SELECT id FROM %I.ticket_categories WHERE section_code = $1 AND parent_id IS NULL', v_schema_name) INTO v_cat_emergency USING 'emergency';
    EXECUTE format('SELECT id FROM %I.ticket_categories WHERE section_code = $1 AND parent_id IS NULL', v_schema_name) INTO v_cat_patient USING 'patient';
    EXECUTE format('SELECT id FROM %I.ticket_categories WHERE section_code = $1 AND parent_id IS NULL', v_schema_name) INTO v_cat_records USING 'records';
    EXECUTE format('SELECT id FROM %I.ticket_categories WHERE section_code = $1 AND parent_id IS NULL', v_schema_name) INTO v_cat_billing USING 'billing';
    EXECUTE format('SELECT id FROM %I.ticket_categories WHERE section_code = $1 AND parent_id IS NULL', v_schema_name) INTO v_cat_lab USING 'laboratory';
    EXECUTE format('SELECT id FROM %I.ticket_categories WHERE section_code = $1 AND parent_id IS NULL', v_schema_name) INTO v_cat_pharmacy USING 'pharmacy';
    EXECUTE format('SELECT id FROM %I.ticket_categories WHERE section_code = $1 AND parent_id IS NULL', v_schema_name) INTO v_cat_outpatient USING 'outpatient';
    EXECUTE format('SELECT id FROM %I.ticket_categories WHERE section_code = $1 AND parent_id IS NULL', v_schema_name) INTO v_cat_it USING 'it';
    
    -- ========================================
    -- الخطوة 7: إدراج الفئات الفرعية مع SLA
    -- ========================================
    RAISE NOTICE 'إدراج الفئات الفرعية...';
    
    -- الفئات الفرعية لخدمات الطوارئ
    EXECUTE format($sql$
        INSERT INTO %I.ticket_categories (name, description, parent_id, default_team_id, default_priority_id, sla_response_hours, sla_resolution_hours, section_code) VALUES
        ('حالة طوارئ طبية', 'حالات طبية حرجة تتطلب استجابة فورية', $1, $2, $3, 0.25, 1, 'emergency'),
        ('طلب إسعاف', 'طلبات نقل الطوارئ بالإسعاف', $1, $2, $3, 0.25, 1, 'emergency'),
        ('استفسار قسم الطوارئ', 'أوقات الانتظار والحالة والاستفسارات', $1, $2, $4, 0.5, 2, 'emergency'),
        ('متابعة حالة حرجة', 'متابعة حالة المريض في العناية المركزة', $1, $2, $5, 1, 4, 'emergency')
    $sql$, v_schema_name) USING v_cat_emergency, v_emergency_team_id, v_life_threat_id, v_urgent_id, v_critical_id;
    
    -- الفئات الفرعية لخدمات المرضى
    EXECUTE format($sql$
        INSERT INTO %I.ticket_categories (name, description, parent_id, default_team_id, default_priority_id, sla_response_hours, sla_resolution_hours, section_code) VALUES
        ('حجز موعد', 'حجز أو إعادة جدولة أو إلغاء المواعيد', $1, $2, $3, 4, 24, 'patient'),
        ('استفسار عام', 'أسئلة عامة عن الخدمات الطبية', $1, $2, $4, 8, 48, 'patient'),
        ('معلومات الزيارة', 'ساعات الزيارة والسياسات وموقع المريض', $1, $2, $4, 2, 8, 'patient'),
        ('شكوى', 'شكاوى وملاحظات المرضى', $1, $2, $5, 4, 24, 'patient'),
        ('دعم الخروج', 'تخطيط الخروج ورعاية ما بعد العلاج', $1, $2, $3, 4, 24, 'patient')
    $sql$, v_schema_name) USING v_cat_patient, v_patient_services_id, v_standard_id, v_low_id, v_high_id;
    
    -- الفئات الفرعية للسجلات الطبية
    EXECUTE format($sql$
        INSERT INTO %I.ticket_categories (name, description, parent_id, default_team_id, default_priority_id, sla_response_hours, sla_resolution_hours, section_code) VALUES
        ('طلب سجلات', 'طلب نسخ من السجلات الطبية', $1, $2, $3, 8, 72, 'records'),
        ('نقل سجلات', 'نقل السجلات لمنشأة أخرى', $1, $2, $3, 8, 72, 'records'),
        ('تحديث سجلات', 'تصحيحات أو تحديثات السجلات الطبية', $1, $2, $4, 4, 48, 'records'),
        ('نماذج التفويض', 'تفويض الإفصاح ونماذج الموافقة', $1, $2, $3, 4, 24, 'records')
    $sql$, v_schema_name) USING v_cat_records, v_medical_records_id, v_standard_id, v_high_id;
    
    -- الفئات الفرعية للتأمين والفوترة
    EXECUTE format($sql$
        INSERT INTO %I.ticket_categories (name, description, parent_id, default_team_id, default_priority_id, sla_response_hours, sla_resolution_hours, section_code) VALUES
        ('التحقق من التأمين', 'التحقق من تغطية التأمين والمنافع', $1, $2, $3, 4, 24, 'billing'),
        ('حالة المطالبة', 'التحقق من حالة مطالبات التأمين', $1, $2, $3, 8, 48, 'billing'),
        ('استفسار الفاتورة', 'أسئلة عن الفواتير والرسوم', $1, $2, $3, 8, 48, 'billing'),
        ('خطة دفع', 'إعداد خطط السداد', $1, $2, $4, 8, 72, 'billing'),
        ('اعتراض على فاتورة', 'الاعتراض على الرسوم أو الأخطاء', $1, $2, $5, 4, 48, 'billing'),
        ('موافقة مسبقة', 'موافقة مسبقة للإجراءات الطبية', $1, $2, $5, 4, 24, 'billing')
    $sql$, v_schema_name) USING v_cat_billing, v_billing_id, v_standard_id, v_low_id, v_high_id;
    
    -- الفئات الفرعية للمختبر
    EXECUTE format($sql$
        INSERT INTO %I.ticket_categories (name, description, parent_id, default_team_id, default_priority_id, sla_response_hours, sla_resolution_hours, section_code) VALUES
        ('نتائج التحاليل', 'طلب أو استفسار عن نتائج التحاليل', $1, $2, $3, 4, 24, 'laboratory'),
        ('جدولة فحص', 'جدولة الفحوصات المخبرية', $1, $2, $3, 4, 24, 'laboratory'),
        ('سحب عينات منزلي', 'سحب العينات المنزلي أو احتياجات خاصة', $1, $2, $4, 8, 48, 'laboratory'),
        ('نتائج حرجة', 'إشعارات نتائج تحاليل عاجلة', $1, $2, $5, 0.5, 2, 'laboratory')
    $sql$, v_schema_name) USING v_cat_lab, v_laboratory_id, v_standard_id, v_high_id, v_urgent_id;
    
    -- الفئات الفرعية للصيدلية
    EXECUTE format($sql$
        INSERT INTO %I.ticket_categories (name, description, parent_id, default_team_id, default_priority_id, sla_response_hours, sla_resolution_hours, section_code) VALUES
        ('إعادة صرف وصفة', 'إعادة صرف الوصفات الموجودة', $1, $2, $3, 4, 24, 'pharmacy'),
        ('وصفة جديدة', 'استفسارات عن وصفات جديدة', $1, $2, $3, 4, 24, 'pharmacy'),
        ('تفاعلات دوائية', 'أسئلة عن تفاعلات الأدوية', $1, $2, $4, 2, 8, 'pharmacy'),
        ('أعراض جانبية', 'الإبلاغ أو استفسار عن أعراض جانبية', $1, $2, $4, 2, 8, 'pharmacy'),
        ('توصيل الأدوية', 'التوصيل المنزلي للأدوية', $1, $2, $3, 4, 48, 'pharmacy')
    $sql$, v_schema_name) USING v_cat_pharmacy, v_pharmacy_id, v_standard_id, v_high_id;
    
    -- الفئات الفرعية للعيادات الخارجية
    EXECUTE format($sql$
        INSERT INTO %I.ticket_categories (name, description, parent_id, default_team_id, default_priority_id, sla_response_hours, sla_resolution_hours, section_code) VALUES
        ('إحالة لأخصائي', 'إحالة للأخصائيين الطبيين', $1, $2, $3, 8, 72, 'outpatient'),
        ('موعد متابعة', 'متابعة ما بعد الإجراء أو العملية', $1, $2, $3, 8, 48, 'outpatient'),
        ('ساعات العيادة', 'ساعات عمل العيادة ومواقعها', $1, $2, $4, 2, 8, 'outpatient'),
        ('الطب عن بعد', 'دعم الاستشارات الافتراضية', $1, $2, $3, 4, 24, 'outpatient')
    $sql$, v_schema_name) USING v_cat_outpatient, v_outpatient_id, v_standard_id, v_low_id;
    
    -- الفئات الفرعية لتقنية المعلومات
    EXECUTE format($sql$
        INSERT INTO %I.ticket_categories (name, description, parent_id, default_team_id, default_priority_id, sla_response_hours, sla_resolution_hours, section_code) VALUES
        ('الوصول للسجلات الإلكترونية', 'مشاكل الوصول لنظام السجلات الصحية', $1, $2, $3, 2, 8, 'it'),
        ('بوابة المريض', 'تسجيل دخول واستخدام بوابة المريض', $1, $2, $4, 4, 24, 'it'),
        ('انقطاع النظام', 'الإبلاغ عن انقطاع الأنظمة', $1, $2, $5, 0.5, 4, 'it'),
        ('إعادة تعيين كلمة المرور', 'طلبات إعادة تعيين كلمة المرور للموظفين', $1, $2, $4, 2, 8, 'it')
    $sql$, v_schema_name) USING v_cat_it, v_it_id, v_high_id, v_standard_id, v_critical_id;
    
    -- ========================================
    -- الخطوة 8: إدراج كتالوج الخدمات
    -- ========================================
    RAISE NOTICE 'إدراج كتالوج الخدمات...';
    
    -- خدمة استقبال حالة طوارئ
    EXECUTE format($sql$
        INSERT INTO %I.service_catalog 
        (section_code, section_name_ar, agency_name_ar, service_name_ar, description_ar, conditions, required_documents, fees_text, fees_amount, duration_text, duration_hours, workflow, category_id, is_active)
        SELECT 'emergency', 'خدمات الطوارئ', 'قسم الطوارئ',
            'استقبال حالة طوارئ',
            'استقبال ومعالجة حالات الطوارئ الطبية الحرجة على مدار الساعة.',
            '["حالة طوارئ طبية فعلية", "الحضور للطوارئ أو عبر الإسعاف"]'::jsonb,
            '["بطاقة الهوية", "بطاقة التأمين الصحي إن وجدت", "الملف الطبي السابق إن وجد"]'::jsonb,
            'حسب الحالة', 0, 'فوري', 1,
            '[{"step":1,"text":"الفرز الطبي"},{"step":2,"text":"التقييم الأولي"},{"step":3,"text":"العلاج الطارئ"},{"step":4,"text":"القرار: خروج أو تحويل"}]'::jsonb,
            c.id, true
        FROM %I.ticket_categories c WHERE c.name = 'حالة طوارئ طبية' AND c.parent_id IS NOT NULL
    $sql$, v_schema_name, v_schema_name);
    
    -- خدمة حجز موعد
    EXECUTE format($sql$
        INSERT INTO %I.service_catalog 
        (section_code, section_name_ar, agency_name_ar, service_name_ar, description_ar, conditions, required_documents, fees_text, fees_amount, duration_text, duration_hours, workflow, category_id, is_active)
        SELECT 'patient', 'خدمات المرضى', 'قسم المواعيد',
            'حجز موعد عيادة',
            'حجز موعد مع طبيب أخصائي أو استشاري في العيادات الخارجية.',
            '["وجود تحويل من طبيب أو إحالة", "توفر الطبيب المطلوب"]'::jsonb,
            '["بطاقة الهوية", "بطاقة التأمين", "خطاب الإحالة"]'::jsonb,
            '100-500 ريال رسوم الكشف', 200, '15-30 دقيقة', 0.5,
            '[{"step":1,"text":"اختيار التخصص والطبيب"},{"step":2,"text":"اختيار الموعد المناسب"},{"step":3,"text":"تأكيد الحجز"},{"step":4,"text":"استلام تذكير بالموعد"}]'::jsonb,
            c.id, true
        FROM %I.ticket_categories c WHERE c.name = 'حجز موعد' AND c.parent_id IS NOT NULL
    $sql$, v_schema_name, v_schema_name);
    
    -- خدمة طلب السجلات الطبية
    EXECUTE format($sql$
        INSERT INTO %I.service_catalog 
        (section_code, section_name_ar, agency_name_ar, service_name_ar, description_ar, conditions, required_documents, fees_text, fees_amount, duration_text, duration_hours, workflow, category_id, is_active)
        SELECT 'records', 'السجلات الطبية', 'قسم الأرشيف الطبي',
            'طلب نسخة من السجل الطبي',
            'طلب نسخة رسمية من الملف الطبي أو تقارير محددة.',
            '["المريض نفسه أو ولي أمره", "تفويض رسمي لطرف ثالث"]'::jsonb,
            '["بطاقة الهوية", "نموذج طلب السجلات", "تفويض رسمي إن لزم"]'::jsonb,
            '50-200 ريال حسب الحجم', 100, '3-5 أيام عمل', 72,
            '[{"step":1,"text":"تقديم الطلب"},{"step":2,"text":"التحقق من الهوية"},{"step":3,"text":"تجهيز النسخ"},{"step":4,"text":"استلام السجلات"}]'::jsonb,
            c.id, true
        FROM %I.ticket_categories c WHERE c.name = 'طلب سجلات' AND c.parent_id IS NOT NULL
    $sql$, v_schema_name, v_schema_name);
    
    -- خدمة نتائج التحاليل
    EXECUTE format($sql$
        INSERT INTO %I.service_catalog 
        (section_code, section_name_ar, agency_name_ar, service_name_ar, description_ar, conditions, required_documents, fees_text, fees_amount, duration_text, duration_hours, workflow, category_id, is_active)
        SELECT 'laboratory', 'المختبر والتحاليل', 'قسم المختبر',
            'الحصول على نتائج التحاليل',
            'استلام نتائج الفحوصات المخبرية إلكترونياً أو ورقياً.',
            '["إجراء التحليل مسبقاً", "انتهاء فترة التحليل"]'::jsonb,
            '["بطاقة الهوية", "إيصال التحليل"]'::jsonb,
            'مجاني', 0, 'حسب نوع التحليل', 24,
            '[{"step":1,"text":"التحقق من جاهزية النتائج"},{"step":2,"text":"التحقق من الهوية"},{"step":3,"text":"طباعة أو إرسال النتائج"},{"step":4,"text":"شرح النتائج إن طلب"}]'::jsonb,
            c.id, true
        FROM %I.ticket_categories c WHERE c.name = 'نتائج التحاليل' AND c.parent_id IS NOT NULL
    $sql$, v_schema_name, v_schema_name);
    
    -- خدمة إعادة صرف وصفة
    EXECUTE format($sql$
        INSERT INTO %I.service_catalog 
        (section_code, section_name_ar, agency_name_ar, service_name_ar, description_ar, conditions, required_documents, fees_text, fees_amount, duration_text, duration_hours, workflow, category_id, is_active)
        SELECT 'pharmacy', 'الصيدلية', 'صيدلية المستشفى',
            'إعادة صرف وصفة طبية',
            'إعادة صرف الأدوية للوصفات المتكررة الموجودة في النظام.',
            '["وصفة سارية المفعول", "عدم انتهاء عدد مرات الصرف"]'::jsonb,
            '["بطاقة الهوية", "رقم الوصفة أو الملف"]'::jsonb,
            'سعر الأدوية', 0, '15-30 دقيقة', 0.5,
            '[{"step":1,"text":"تقديم طلب إعادة الصرف"},{"step":2,"text":"مراجعة الوصفة"},{"step":3,"text":"تجهيز الأدوية"},{"step":4,"text":"الدفع والاستلام"}]'::jsonb,
            c.id, true
        FROM %I.ticket_categories c WHERE c.name = 'إعادة صرف وصفة' AND c.parent_id IS NOT NULL
    $sql$, v_schema_name, v_schema_name);
    
    -- خدمة التحقق من التأمين
    EXECUTE format($sql$
        INSERT INTO %I.service_catalog 
        (section_code, section_name_ar, agency_name_ar, service_name_ar, description_ar, conditions, required_documents, fees_text, fees_amount, duration_text, duration_hours, workflow, category_id, is_active)
        SELECT 'billing', 'التأمين والفوترة', 'قسم التأمين',
            'التحقق من تغطية التأمين',
            'التحقق من تغطية التأمين الصحي والمنافع المشمولة قبل العلاج.',
            '["وجود بوليصة تأمين سارية", "الخدمة ضمن المنشآت المعتمدة"]'::jsonb,
            '["بطاقة التأمين", "بطاقة الهوية", "طلب الخدمة الطبية"]'::jsonb,
            'مجاني', 0, '4-24 ساعة', 24,
            '[{"step":1,"text":"تقديم بيانات التأمين"},{"step":2,"text":"التواصل مع شركة التأمين"},{"step":3,"text":"تأكيد التغطية"},{"step":4,"text":"إبلاغ المريض بالنتيجة"}]'::jsonb,
            c.id, true
        FROM %I.ticket_categories c WHERE c.name = 'التحقق من التأمين' AND c.parent_id IS NOT NULL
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
            'features', ARRAY['emergency_support', 'hipaa_ready', 'medical_records', 'pharmacy', 'lab_services', 'telemedicine'],
            'recommended_for', ARRAY['hospitals', 'clinics', 'medical_centers', 'healthcare_providers', 'specialized_clinics']
        )
    ) RETURNING id INTO v_template_id;
    
    -- ========================================
    -- رسالة النجاح
    -- ========================================
    RAISE NOTICE '';
    RAISE NOTICE '========================================';
    RAISE NOTICE 'تم إنشاء قالب الرعاية الصحية بنجاح';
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
SELECT 'الفرق' as نوع_البيانات, COUNT(*) as العدد FROM template_healthcare.teams
UNION ALL SELECT 'الأولويات', COUNT(*) FROM template_healthcare.ticket_priorities
UNION ALL SELECT 'الفئات الرئيسية', COUNT(*) FROM template_healthcare.ticket_categories WHERE parent_id IS NULL
UNION ALL SELECT 'الفئات الفرعية', COUNT(*) FROM template_healthcare.ticket_categories WHERE parent_id IS NOT NULL
UNION ALL SELECT 'الخدمات', COUNT(*) FROM template_healthcare.service_catalog;

-- عرض الفرق
SELECT name, description FROM template_healthcare.teams ORDER BY name;

-- عرض الأولويات
SELECT name, level, response_time_hours, resolution_time_hours, color 
FROM template_healthcare.ticket_priorities 
ORDER BY level;
