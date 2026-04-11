-- =====================================================
-- إنشاء قالب صناعة الضيافة
-- تاريخ الإنشاء: 2026-01-29
-- =====================================================
-- قالب للفنادق والمنتجعات وخدمات الإقامة
-- بناءً على هيكل phase4_taiz_complete_seed_data.sql
-- =====================================================

DO $$
DECLARE
    v_template_slug TEXT := 'hospitality';
    v_template_name TEXT := 'قالب دعم الضيافة';
    v_industry TEXT := 'hospitality';
    v_description TEXT := 'قالب دعم شامل للفنادق والمنتجعات وخدمات الإقامة. يشمل الاستقبال والنظافة والكونسيرج والمطاعم والصيانة وعلاقات النزلاء.';
    v_icon TEXT := 'bed';
    v_is_default BOOLEAN := false;
    
    v_schema_name TEXT;
    v_template_id UUID;
    v_team_count INT;
    v_priority_count INT;
    v_category_count INT;
    v_service_count INT;
    clone_result JSONB;
    
    -- Team IDs
    v_front_desk_id UUID;
    v_housekeeping_id UUID;
    v_concierge_id UUID;
    v_fnb_id UUID;
    v_maintenance_id UUID;
    v_reservations_id UUID;
    v_guest_relations_id UUID;
    v_security_id UUID;
    
    -- Priority IDs
    v_emergency_id UUID;
    v_urgent_id UUID;
    v_high_id UUID;
    v_standard_id UUID;
    v_low_id UUID;
    v_scheduled_id UUID;
    
    -- Category IDs
    v_cat_room UUID;
    v_cat_reservations UUID;
    v_cat_checkin UUID;
    v_cat_concierge UUID;
    v_cat_fnb UUID;
    v_cat_maintenance UUID;
    v_cat_guest UUID;
    v_cat_security UUID;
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
    -- الخطوة 4: إدراج أولويات الضيافة (6)
    -- ========================================
    RAISE NOTICE 'إدراج أولويات الضيافة...';
    EXECUTE format($sql$
        INSERT INTO %I.ticket_priorities (name, level, response_time_hours, resolution_time_hours, color, is_default) VALUES
        ('طوارئ', 1, 0.25, 1, '#DC2626', false),
        ('عاجل', 2, 0.5, 2, '#EA580C', false),
        ('مرتفع', 3, 1, 4, '#F59E0B', false),
        ('متوسط', 4, 2, 8, '#22C55E', true),
        ('منخفض', 5, 4, 24, '#6B7280', false),
        ('مجدول', 6, 24, 72, '#3B82F6', false)
    $sql$, v_schema_name);
    
    -- الحصول على معرفات الأولويات
    EXECUTE format('SELECT id FROM %I.ticket_priorities WHERE level = 1', v_schema_name) INTO v_emergency_id;
    EXECUTE format('SELECT id FROM %I.ticket_priorities WHERE level = 2', v_schema_name) INTO v_urgent_id;
    EXECUTE format('SELECT id FROM %I.ticket_priorities WHERE level = 3', v_schema_name) INTO v_high_id;
    EXECUTE format('SELECT id FROM %I.ticket_priorities WHERE level = 4', v_schema_name) INTO v_standard_id;
    EXECUTE format('SELECT id FROM %I.ticket_priorities WHERE level = 5', v_schema_name) INTO v_low_id;
    EXECUTE format('SELECT id FROM %I.ticket_priorities WHERE level = 6', v_schema_name) INTO v_scheduled_id;
    
    -- ========================================
    -- الخطوة 5: إدراج فرق الضيافة (8)
    -- ========================================
    RAISE NOTICE 'إدراج فرق الضيافة...';
    EXECUTE format($sql$
        INSERT INTO %I.teams (name, description, is_active, settings) VALUES
        ('الاستقبال', 'خدمات الاستقبال وتسجيل الدخول والخروج واستفسارات النزلاء', true, 
            '{"auto_assign": true, "distribution_method": "round_robin", "max_tickets_per_agent": 10}'::jsonb),
        ('خدمات النظافة', 'تنظيف الغرف وخدمة التجهيز والغسيل', true,
            '{"auto_assign": true, "distribution_method": "round_robin", "max_tickets_per_agent": 15}'::jsonb),
        ('الكونسيرج', 'خدمات الضيوف والجولات والحجوزات والتوصيات', true,
            '{"auto_assign": true, "distribution_method": "round_robin", "max_tickets_per_agent": 12}'::jsonb),
        ('المطاعم والمشروبات', 'المطعم وخدمة الغرف والمناسبات', true,
            '{"auto_assign": true, "distribution_method": "round_robin", "max_tickets_per_agent": 12}'::jsonb),
        ('الصيانة', 'إصلاحات الغرف والمرافق والمشاكل التقنية', true,
            '{"auto_assign": true, "distribution_method": "round_robin", "max_tickets_per_agent": 8}'::jsonb),
        ('الحجوزات', 'استفسارات الحجز والتعديلات والإلغاءات', true,
            '{"auto_assign": true, "distribution_method": "round_robin", "max_tickets_per_agent": 15}'::jsonb),
        ('علاقات النزلاء', 'الشكاوى وخدمات كبار الشخصيات والطلبات الخاصة', true,
            '{"auto_assign": false, "distribution_method": "manual", "max_tickets_per_agent": 8}'::jsonb),
        ('الأمن', 'المخاوف الأمنية والمفقودات والسلامة', true,
            '{"auto_assign": true, "distribution_method": "round_robin", "max_tickets_per_agent": 10}'::jsonb)
    $sql$, v_schema_name);
    
    -- الحصول على معرفات الفرق
    EXECUTE format('SELECT id FROM %I.teams WHERE name LIKE $1', v_schema_name) INTO v_front_desk_id USING '%%الاستقبال%%';
    EXECUTE format('SELECT id FROM %I.teams WHERE name LIKE $1', v_schema_name) INTO v_housekeeping_id USING '%%النظافة%%';
    EXECUTE format('SELECT id FROM %I.teams WHERE name LIKE $1', v_schema_name) INTO v_concierge_id USING '%%الكونسيرج%%';
    EXECUTE format('SELECT id FROM %I.teams WHERE name LIKE $1', v_schema_name) INTO v_fnb_id USING '%%المطاعم%%';
    EXECUTE format('SELECT id FROM %I.teams WHERE name LIKE $1', v_schema_name) INTO v_maintenance_id USING '%%الصيانة%%';
    EXECUTE format('SELECT id FROM %I.teams WHERE name LIKE $1', v_schema_name) INTO v_reservations_id USING '%%الحجوزات%%';
    EXECUTE format('SELECT id FROM %I.teams WHERE name LIKE $1', v_schema_name) INTO v_guest_relations_id USING '%%النزلاء%%';
    EXECUTE format('SELECT id FROM %I.teams WHERE name LIKE $1', v_schema_name) INTO v_security_id USING '%%الأمن%%';
    
    -- ========================================
    -- الخطوة 6: إدراج الفئات الرئيسية (8)
    -- ========================================
    RAISE NOTICE 'إدراج الفئات الرئيسية...';
    EXECUTE format($sql$
        INSERT INTO %I.ticket_categories (name, description, icon, section_code, is_active) VALUES
        ('خدمات الغرف', 'طلبات وخدمات داخل الغرفة', '🛏️', 'room', true),
        ('الحجوزات', 'إدارة الحجز والتوفر', '📅', 'reservations', true),
        ('الوصول والمغادرة', 'خدمات تسجيل الدخول والخروج', '🚪', 'checkin', true),
        ('خدمات الكونسيرج', 'مساعدة الضيوف والتوصيات', '🛎️', 'concierge', true),
        ('المطاعم والمشروبات', 'خدمات الطعام والشراب', '🍽️', 'fnb', true),
        ('الصيانة', 'إصلاحات الغرف والمرافق', '🔧', 'maintenance', true),
        ('علاقات النزلاء', 'الملاحظات والخدمات الخاصة', '⭐', 'guest', true),
        ('الأمن', 'السلامة والأمان', '🛡️', 'security', true)
    $sql$, v_schema_name);
    
    -- الحصول على معرفات الفئات الرئيسية
    EXECUTE format('SELECT id FROM %I.ticket_categories WHERE section_code = $1 AND parent_id IS NULL', v_schema_name) INTO v_cat_room USING 'room';
    EXECUTE format('SELECT id FROM %I.ticket_categories WHERE section_code = $1 AND parent_id IS NULL', v_schema_name) INTO v_cat_reservations USING 'reservations';
    EXECUTE format('SELECT id FROM %I.ticket_categories WHERE section_code = $1 AND parent_id IS NULL', v_schema_name) INTO v_cat_checkin USING 'checkin';
    EXECUTE format('SELECT id FROM %I.ticket_categories WHERE section_code = $1 AND parent_id IS NULL', v_schema_name) INTO v_cat_concierge USING 'concierge';
    EXECUTE format('SELECT id FROM %I.ticket_categories WHERE section_code = $1 AND parent_id IS NULL', v_schema_name) INTO v_cat_fnb USING 'fnb';
    EXECUTE format('SELECT id FROM %I.ticket_categories WHERE section_code = $1 AND parent_id IS NULL', v_schema_name) INTO v_cat_maintenance USING 'maintenance';
    EXECUTE format('SELECT id FROM %I.ticket_categories WHERE section_code = $1 AND parent_id IS NULL', v_schema_name) INTO v_cat_guest USING 'guest';
    EXECUTE format('SELECT id FROM %I.ticket_categories WHERE section_code = $1 AND parent_id IS NULL', v_schema_name) INTO v_cat_security USING 'security';
    
    -- ========================================
    -- الخطوة 7: إدراج الفئات الفرعية مع SLA
    -- ========================================
    RAISE NOTICE 'إدراج الفئات الفرعية...';
    
    -- الفئات الفرعية لخدمات الغرف
    EXECUTE format($sql$
        INSERT INTO %I.ticket_categories (name, description, parent_id, default_team_id, default_priority_id, sla_response_hours, sla_resolution_hours, section_code) VALUES
        ('مستلزمات إضافية', 'طلب مناشف أو وسائد أو مستلزمات نظافة إضافية', $1, $2, $3, 0.5, 1, 'room'),
        ('تنظيف الغرفة', 'طلب تنظيف الغرفة أو خدمة التجهيز', $1, $4, $3, 1, 2, 'room'),
        ('التحكم بالحرارة', 'مشاكل التكييف أو التدفئة في الغرفة', $1, $5, $6, 0.5, 2, 'room'),
        ('خدمة الغرف', 'طلبات طعام في الغرفة', $1, $7, $3, 0.5, 1, 'room'),
        ('المنيبار', 'إعادة تعبئة المنيبار أو مشاكله', $1, $2, $8, 2, 4, 'room')
    $sql$, v_schema_name) USING v_cat_room, v_front_desk_id, v_standard_id, v_housekeeping_id, v_maintenance_id, v_high_id, v_fnb_id, v_low_id;
    
    -- الفئات الفرعية للحجوزات
    EXECUTE format($sql$
        INSERT INTO %I.ticket_categories (name, description, parent_id, default_team_id, default_priority_id, sla_response_hours, sla_resolution_hours, section_code) VALUES
        ('حجز جديد', 'إنشاء حجز جديد', $1, $2, $3, 2, 8, 'reservations'),
        ('تعديل الحجز', 'تغيير التواريخ أو نوع الغرفة', $1, $2, $4, 1, 4, 'reservations'),
        ('إلغاء الحجز', 'إلغاء الحجز', $1, $2, $4, 1, 4, 'reservations'),
        ('حجز مجموعات', 'حجوزات المجموعات والفعاليات', $1, $2, $3, 4, 24, 'reservations'),
        ('استفسار عن الأسعار', 'أسئلة عن الأسعار والباقات', $1, $2, $5, 2, 8, 'reservations')
    $sql$, v_schema_name) USING v_cat_reservations, v_reservations_id, v_standard_id, v_high_id, v_low_id;
    
    -- الفئات الفرعية للوصول والمغادرة
    EXECUTE format($sql$
        INSERT INTO %I.ticket_categories (name, description, parent_id, default_team_id, default_priority_id, sla_response_hours, sla_resolution_hours, section_code) VALUES
        ('تسجيل دخول مبكر', 'طلب الوصول المبكر', $1, $2, $3, 1, 4, 'checkin'),
        ('تسجيل خروج متأخر', 'طلب المغادرة المتأخرة', $1, $2, $3, 1, 4, 'checkin'),
        ('تسجيل خروج سريع', 'مساعدة الخروج السريع', $1, $2, $4, 0.25, 0.5, 'checkin'),
        ('تخزين الأمتعة', 'تخزين الأمتعة قبل أو بعد الإقامة', $1, $2, $3, 0.5, 1, 'checkin')
    $sql$, v_schema_name) USING v_cat_checkin, v_front_desk_id, v_standard_id, v_high_id;
    
    -- الفئات الفرعية للكونسيرج
    EXECUTE format($sql$
        INSERT INTO %I.ticket_categories (name, description, parent_id, default_team_id, default_priority_id, sla_response_hours, sla_resolution_hours, section_code) VALUES
        ('حجز مطعم', 'حجز طاولات في المطاعم', $1, $2, $3, 2, 8, 'concierge'),
        ('المواصلات', 'تاكسي أو نقل المطار أو تأجير سيارات', $1, $2, $4, 0.5, 2, 'concierge'),
        ('جولات وأنشطة', 'حجز جولات ورحلات', $1, $2, $3, 2, 8, 'concierge'),
        ('تذاكر وفعاليات', 'المسارح والأماكن السياحية والفعاليات', $1, $2, $3, 2, 8, 'concierge'),
        ('توصيات محلية', 'نصائح عن المنطقة', $1, $2, $5, 1, 4, 'concierge')
    $sql$, v_schema_name) USING v_cat_concierge, v_concierge_id, v_standard_id, v_high_id, v_low_id;
    
    -- الفئات الفرعية للمطاعم والمشروبات
    EXECUTE format($sql$
        INSERT INTO %I.ticket_categories (name, description, parent_id, default_team_id, default_priority_id, sla_response_hours, sla_resolution_hours, section_code) VALUES
        ('استفسار عن المطعم', 'أسئلة عن المطاعم الداخلية', $1, $2, $3, 1, 4, 'fnb'),
        ('متطلبات غذائية', 'احتياجات غذائية خاصة', $1, $2, $4, 2, 8, 'fnb'),
        ('طلب تقديم طعام', 'تقديم طعام للفعاليات والاجتماعات', $1, $2, $3, 4, 24, 'fnb'),
        ('شكوى من الطعام', 'مشاكل جودة الطعام', $1, $2, $4, 0.5, 2, 'fnb'),
        ('خدمة البار', 'استفسارات البار والمشروبات', $1, $2, $3, 1, 4, 'fnb')
    $sql$, v_schema_name) USING v_cat_fnb, v_fnb_id, v_standard_id, v_high_id;
    
    -- الفئات الفرعية للصيانة
    EXECUTE format($sql$
        INSERT INTO %I.ticket_categories (name, description, parent_id, default_team_id, default_priority_id, sla_response_hours, sla_resolution_hours, section_code) VALUES
        ('السباكة', 'مشاكل المياه والصرف والمرحاض', $1, $2, $3, 0.5, 2, 'maintenance'),
        ('الكهرباء', 'مشاكل الإضاءة والمقابس والطاقة', $1, $2, $3, 0.5, 2, 'maintenance'),
        ('التلفاز والترفيه', 'مشاكل التلفاز والواي فاي والريموت', $1, $2, $4, 1, 4, 'maintenance'),
        ('الباب والقفل', 'مشاكل الباب أو القفل', $1, $2, $3, 0.5, 2, 'maintenance'),
        ('شكوى ضوضاء', 'ضوضاء من غرف أخرى', $1, $5, $3, 0.5, 2, 'maintenance')
    $sql$, v_schema_name) USING v_cat_maintenance, v_maintenance_id, v_high_id, v_standard_id, v_guest_relations_id;
    
    -- الفئات الفرعية لعلاقات النزلاء
    EXECUTE format($sql$
        INSERT INTO %I.ticket_categories (name, description, parent_id, default_team_id, default_priority_id, sla_response_hours, sla_resolution_hours, section_code) VALUES
        ('شكوى', 'شكاوى النزلاء', $1, $2, $3, 0.5, 4, 'guest'),
        ('ملاحظات', 'ملاحظات عامة وإطراء', $1, $2, $4, 4, 24, 'guest'),
        ('خدمة كبار الشخصيات', 'طلبات خاصة لكبار الشخصيات', $1, $2, $3, 0.5, 2, 'guest'),
        ('مناسبة خاصة', 'ترتيبات أعياد الميلاد والذكرى', $1, $2, $4, 4, 24, 'guest'),
        ('برنامج الولاء', 'استفسارات المكافآت والعضوية', $1, $2, $4, 2, 8, 'guest')
    $sql$, v_schema_name) USING v_cat_guest, v_guest_relations_id, v_high_id, v_standard_id;
    
    -- الفئات الفرعية للأمن
    EXECUTE format($sql$
        INSERT INTO %I.ticket_categories (name, description, parent_id, default_team_id, default_priority_id, sla_response_hours, sla_resolution_hours, section_code) VALUES
        ('مفقودات', 'الإبلاغ عن أغراض مفقودة أو موجودة', $1, $2, $3, 1, 24, 'security'),
        ('مخاوف أمنية', 'الإبلاغ عن مشاكل السلامة', $1, $2, $4, 0.25, 1, 'security'),
        ('حادثة أمنية', 'الإبلاغ عن حوادث أمنية', $1, $2, $4, 0.25, 1, 'security'),
        ('الخزنة', 'مشاكل خزنة الغرفة أو صندوق الأمانات', $1, $2, $3, 0.5, 2, 'security')
    $sql$, v_schema_name) USING v_cat_security, v_security_id, v_standard_id, v_high_id;
    
    -- ========================================
    -- الخطوة 8: إدراج كتالوج الخدمات
    -- ========================================
    RAISE NOTICE 'إدراج كتالوج الخدمات...';
    
    -- خدمة تنظيف الغرفة
    EXECUTE format($sql$
        INSERT INTO %I.service_catalog 
        (section_code, section_name_ar, agency_name_ar, service_name_ar, description_ar, conditions, required_documents, fees_text, fees_amount, duration_text, duration_hours, workflow, category_id, is_active)
        SELECT 'room', 'خدمات الغرف', 'قسم النظافة',
            'طلب تنظيف الغرفة',
            'طلب تنظيف الغرفة أو خدمة التجهيز المسائية.',
            '["غرفة محجوزة نشطة", "الطلب خلال ساعات الخدمة"]'::jsonb,
            '[]'::jsonb,
            'مجاني', 0, '30-60 دقيقة', 1,
            '[{"step":1,"text":"تقديم الطلب"},{"step":2,"text":"تأكيد وقت التنظيف"},{"step":3,"text":"التنظيف"},{"step":4,"text":"إشعار الضيف بالانتهاء"}]'::jsonb,
            c.id, true
        FROM %I.ticket_categories c WHERE c.name = 'تنظيف الغرفة' AND c.parent_id IS NOT NULL
    $sql$, v_schema_name, v_schema_name);
    
    -- خدمة الحجز
    EXECUTE format($sql$
        INSERT INTO %I.service_catalog 
        (section_code, section_name_ar, agency_name_ar, service_name_ar, description_ar, conditions, required_documents, fees_text, fees_amount, duration_text, duration_hours, workflow, category_id, is_active)
        SELECT 'reservations', 'الحجوزات', 'قسم الحجوزات',
            'حجز غرفة جديد',
            'إنشاء حجز غرفة جديد في الفندق.',
            '["توفر الغرفة في التاريخ المطلوب", "تقديم بيانات بطاقة ائتمان صالحة"]'::jsonb,
            '["بطاقة الهوية", "بطاقة ائتمان للضمان"]'::jsonb,
            'سعر الغرفة لليلة', 0, '10-15 دقيقة', 0.25,
            '[{"step":1,"text":"التحقق من التوفر"},{"step":2,"text":"اختيار نوع الغرفة"},{"step":3,"text":"إدخال بيانات الضيف"},{"step":4,"text":"الدفع أو الضمان"},{"step":5,"text":"تأكيد الحجز"}]'::jsonb,
            c.id, true
        FROM %I.ticket_categories c WHERE c.name = 'حجز جديد' AND c.parent_id IS NOT NULL
    $sql$, v_schema_name, v_schema_name);
    
    -- خدمة تسجيل الدخول المبكر
    EXECUTE format($sql$
        INSERT INTO %I.service_catalog 
        (section_code, section_name_ar, agency_name_ar, service_name_ar, description_ar, conditions, required_documents, fees_text, fees_amount, duration_text, duration_hours, workflow, category_id, is_active)
        SELECT 'checkin', 'الوصول والمغادرة', 'الاستقبال',
            'تسجيل دخول مبكر',
            'طلب الوصول المبكر قبل وقت تسجيل الدخول الرسمي.',
            '["حجز مؤكد", "توفر الغرفة", "موافقة المدير إن لزم"]'::jsonb,
            '["تأكيد الحجز", "بطاقة الهوية"]'::jsonb,
            'مجاني أو نصف سعر الليلة', 0, 'حسب التوفر', 4,
            '[{"step":1,"text":"تقديم الطلب"},{"step":2,"text":"التحقق من توفر الغرفة"},{"step":3,"text":"تأكيد الوقت"},{"step":4,"text":"تسجيل الدخول"}]'::jsonb,
            c.id, true
        FROM %I.ticket_categories c WHERE c.name = 'تسجيل دخول مبكر' AND c.parent_id IS NOT NULL
    $sql$, v_schema_name, v_schema_name);
    
    -- خدمة المواصلات
    EXECUTE format($sql$
        INSERT INTO %I.service_catalog 
        (section_code, section_name_ar, agency_name_ar, service_name_ar, description_ar, conditions, required_documents, fees_text, fees_amount, duration_text, duration_hours, workflow, category_id, is_active)
        SELECT 'concierge', 'خدمات الكونسيرج', 'الكونسيرج',
            'ترتيب المواصلات',
            'ترتيب التاكسي أو نقل المطار أو تأجير السيارات.',
            '["ضيف في الفندق أو حجز مؤكد"]'::jsonb,
            '["رقم الغرفة أو تأكيد الحجز"]'::jsonb,
            'حسب الخدمة', 0, '15-30 دقيقة', 0.5,
            '[{"step":1,"text":"تحديد نوع المواصلات"},{"step":2,"text":"تحديد الوقت والوجهة"},{"step":3,"text":"تأكيد الحجز"},{"step":4,"text":"إشعار الضيف"}]'::jsonb,
            c.id, true
        FROM %I.ticket_categories c WHERE c.name = 'المواصلات' AND c.parent_id IS NOT NULL
    $sql$, v_schema_name, v_schema_name);
    
    -- خدمة المفقودات
    EXECUTE format($sql$
        INSERT INTO %I.service_catalog 
        (section_code, section_name_ar, agency_name_ar, service_name_ar, description_ar, conditions, required_documents, fees_text, fees_amount, duration_text, duration_hours, workflow, category_id, is_active)
        SELECT 'security', 'الأمن', 'قسم الأمن',
            'الإبلاغ عن مفقودات',
            'الإبلاغ عن أغراض مفقودة أو استلام أغراض موجودة.',
            '["وصف دقيق للغرض المفقود"]'::jsonb,
            '["بطاقة الهوية", "إثبات الإقامة أو الحجز"]'::jsonb,
            'مجاني', 0, '24-72 ساعة للبحث', 72,
            '[{"step":1,"text":"تسجيل البلاغ"},{"step":2,"text":"البحث في المفقودات"},{"step":3,"text":"التواصل مع الضيف"},{"step":4,"text":"تسليم الغرض إن وجد"}]'::jsonb,
            c.id, true
        FROM %I.ticket_categories c WHERE c.name = 'مفقودات' AND c.parent_id IS NOT NULL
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
            'features', ARRAY['24_7_support', 'multilingual', 'guest_services', 'housekeeping', 'concierge', 'room_service'],
            'recommended_for', ARRAY['hotels', 'resorts', 'motels', 'boutique_hotels', 'vacation_rentals']
        )
    ) RETURNING id INTO v_template_id;
    
    -- ========================================
    -- رسالة النجاح
    -- ========================================
    RAISE NOTICE '';
    RAISE NOTICE '========================================';
    RAISE NOTICE 'تم إنشاء قالب الضيافة بنجاح';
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
SELECT 'الفرق' as نوع_البيانات, COUNT(*) as العدد FROM template_hospitality.teams
UNION ALL SELECT 'الأولويات', COUNT(*) FROM template_hospitality.ticket_priorities
UNION ALL SELECT 'الفئات الرئيسية', COUNT(*) FROM template_hospitality.ticket_categories WHERE parent_id IS NULL
UNION ALL SELECT 'الفئات الفرعية', COUNT(*) FROM template_hospitality.ticket_categories WHERE parent_id IS NOT NULL
UNION ALL SELECT 'الخدمات', COUNT(*) FROM template_hospitality.service_catalog;

-- عرض الفرق
SELECT name, description FROM template_hospitality.teams ORDER BY name;

-- عرض الأولويات
SELECT name, level, response_time_hours, resolution_time_hours, color 
FROM template_hospitality.ticket_priorities 
ORDER BY level;
