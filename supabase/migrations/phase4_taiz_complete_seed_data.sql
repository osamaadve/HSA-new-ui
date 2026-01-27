-- =====================================================
-- Phase 4: Complete Seed Data for tenant_taiz
-- =====================================================
-- Generated: 2026-01-25
-- Purpose: Comprehensive civil services seed data
-- WARNING: This migration RESETS existing data
-- =====================================================

-- =====================================================
-- STEP 1: RESET EXISTING DATA
-- =====================================================
DO $$
BEGIN
    RAISE NOTICE '🗑️ Resetting existing tenant_taiz seed data...';
    
    -- Clear in proper FK order
    DELETE FROM tenant_taiz.service_catalog;
    DELETE FROM tenant_taiz.ticket_categories WHERE parent_id IS NOT NULL;
    DELETE FROM tenant_taiz.ticket_categories WHERE parent_id IS NULL;
    DELETE FROM tenant_taiz.teams;
    DELETE FROM tenant_taiz.ticket_priorities;
    DELETE FROM tenant_taiz.districts;
    
    RAISE NOTICE '✅ Reset complete';
END $$;

-- =====================================================
-- STEP 2: SEED DISTRICTS (23)
-- =====================================================
INSERT INTO tenant_taiz.districts (code, name_ar, name_en, district_type, display_order, is_active) VALUES
('al_mudhaffar', 'المظفر', 'Al Mudhaffar', 'district', 1, true),
('al_qahirah', 'القاهرة', 'Al Qahirah', 'district', 2, true),
('salh', 'صالة', 'Salh', 'district', 3, true),
('al_mukha', 'المخا', 'Al Mukha', 'district', 4, true),
('dhubab', 'ذباب', 'Dhubab', 'district', 5, true),
('mawza', 'موزع', 'Mawza', 'district', 6, true),
('al_waziyah', 'الوازعية', 'Al Waziyah', 'district', 7, true),
('jabal_habashy', 'جبل حبشي', 'Jabal Habashy', 'district', 8, true),
('sabir_al_mawadim', 'صبر الموادم', 'Sabir Al Mawadim', 'district', 9, true),
('sama', 'سامع', 'Sama', 'district', 10, true),
('al_misrakh', 'المسراخ', 'Al Misrakh', 'district', 11, true),
('dimnat_khadir', 'دمنة خدير', 'Dimnat Khadir', 'district', 12, true),
('al_maafer', 'المعافر', 'Al Maafer', 'district', 13, true),
('al_mawasit', 'المواسط', 'Al Mawasit', 'district', 14, true),
('as_silw', 'الصلو', 'As Silw', 'district', 15, true),
('ash_shamayatayn', 'الشمايتين', 'Ash Shamayatayn', 'district', 16, true),
('at_taiziyah', 'التعزية', 'At Taiziyah', 'district', 17, true),
('hayfan', 'حيفان', 'Hayfan', 'district', 18, true),
('maqbanah', 'مقبنة', 'Maqbanah', 'district', 19, true),
('mashraa_hadnan', 'مشرعة وحدنان', 'Mashraa Wa Hadnan', 'district', 20, true),
('mawiyah', 'ماوية', 'Mawiyah', 'district', 21, true),
('sharab_ar_rawnah', 'شرعب الرونة', 'Sharab Ar Rawnah', 'district', 22, true),
('sharab_as_salam', 'شرعب السلام', 'Sharab As Salam', 'district', 23, true);

-- =====================================================
-- STEP 3: SEED PRIORITIES (4)
-- =====================================================
INSERT INTO tenant_taiz.ticket_priorities (name, level, response_time_hours, resolution_time_hours, color, is_default) VALUES
('عاجل', 1, 1, 4, '#dc2626', false),
('مرتفع', 2, 4, 24, '#ea580c', false),
('متوسط', 3, 8, 48, '#ca8a04', true),
('عادي', 4, 24, 72, '#16a34a', false);

-- =====================================================
-- STEP 4: SEED TEAMS (8)
-- =====================================================
INSERT INTO tenant_taiz.teams (name, description, is_active, settings) VALUES
('فريق الشكاوى والحكم المحلي', 'معالجة الشكاوى المقدمة من المواطنين وخدمات الحكم المحلي ورخص البناء والمهن والمشاريع التنموية', true, 
 '{"auto_assign": true, "distribution_method": "round_robin", "max_tickets_per_agent": 15}'::jsonb),
('فريق الأحوال المدنية', 'إصدار البطاقات الشخصية وشهادات الميلاد والوفاة وتوثيق عقود الزواج والطلاق', true,
 '{"auto_assign": true, "distribution_method": "round_robin", "max_tickets_per_agent": 20}'::jsonb),
('فريق الجوازات والهجرة', 'إصدار وتجديد جوازات السفر وتصاريح السفر وخدمات الجنسية', true,
 '{"auto_assign": true, "distribution_method": "least_busy", "max_tickets_per_agent": 12}'::jsonb),
('فريق المرور والنقل', 'رخص القيادة وترقيم المركبات ونقل الملكية والمخالفات المرورية', true,
 '{"auto_assign": true, "distribution_method": "round_robin", "max_tickets_per_agent": 18}'::jsonb),
('فريق الضرائب والجمارك', 'البطاقات الضريبية والإقرارات والتخليص الجمركي والإعفاءات', true,
 '{"auto_assign": true, "distribution_method": "least_busy", "max_tickets_per_agent": 10}'::jsonb),
('فريق الخدمات العامة', 'اشتراكات الكهرباء والمياه والهاتف والإنترنت والخدمات البريدية', true,
 '{"auto_assign": true, "distribution_method": "round_robin", "max_tickets_per_agent": 25}'::jsonb),
('فريق الخدمات الاجتماعية', 'توثيق الشهادات التعليمية وترخيص المنشآت الصحية وتسجيل الجمعيات', true,
 '{"auto_assign": true, "distribution_method": "round_robin", "max_tickets_per_agent": 15}'::jsonb),
('فريق السجل التجاري', 'تسجيل وتجديد المنشآت الفردية والشركات المحدودة وشركات المساهمة', true,
 '{"auto_assign": true, "distribution_method": "least_busy", "max_tickets_per_agent": 12}'::jsonb);

-- =====================================================
-- STEP 5: SEED PARENT CATEGORIES (8)
-- =====================================================
INSERT INTO tenant_taiz.ticket_categories (name, description, icon, section_code, is_active) VALUES
('الحكم المحلي', 'خدمات الحكم المحلي والشكاوى والتراخيص البلدية والمشاريع التنموية', '🏛️', 'local_gov', true),
('الأحوال المدنية', 'البطاقات الشخصية والشهادات والوثائق المدنية الرسمية', '🪪', 'civil_id', true),
('الجوازات والهجرة', 'جوازات السفر وخدمات الهجرة والجنسية', '🛂', 'passport', true),
('المرور والنقل', 'رخص القيادة وتسجيل المركبات والمخالفات', '🚗', 'traffic', true),
('الضرائب والجمارك', 'الخدمات الضريبية والجمركية والإعفاءات', '💰', 'tax', true),
('الخدمات العامة', 'الكهرباء والمياه والاتصالات والبريد', '⚡', 'utilities', true),
('الخدمات الاجتماعية', 'التعليم والصحة والجمعيات الأهلية', '🏥', 'social', true),
('السجل التجاري', 'تسجيل الشركات والمنشآت التجارية', '🏢', 'commercial', true);

-- =====================================================
-- STEP 6: SEED SUBCATEGORIES WITH SLA (29+)
-- =====================================================
DO $$
DECLARE
    v_local_gov_id UUID; v_civil_id_id UUID; v_passport_id UUID; v_traffic_id UUID;
    v_tax_id UUID; v_utilities_id UUID; v_social_id UUID; v_commercial_id UUID;
    v_team_local UUID; v_team_civil UUID; v_team_passport UUID; v_team_traffic UUID;
    v_team_tax UUID; v_team_utilities UUID; v_team_social UUID; v_team_commercial UUID;
    v_urgent UUID; v_high UUID; v_medium UUID; v_low UUID;
BEGIN
    -- Get parent category IDs
    SELECT id INTO v_local_gov_id FROM tenant_taiz.ticket_categories WHERE section_code = 'local_gov' AND parent_id IS NULL;
    SELECT id INTO v_civil_id_id FROM tenant_taiz.ticket_categories WHERE section_code = 'civil_id' AND parent_id IS NULL;
    SELECT id INTO v_passport_id FROM tenant_taiz.ticket_categories WHERE section_code = 'passport' AND parent_id IS NULL;
    SELECT id INTO v_traffic_id FROM tenant_taiz.ticket_categories WHERE section_code = 'traffic' AND parent_id IS NULL;
    SELECT id INTO v_tax_id FROM tenant_taiz.ticket_categories WHERE section_code = 'tax' AND parent_id IS NULL;
    SELECT id INTO v_utilities_id FROM tenant_taiz.ticket_categories WHERE section_code = 'utilities' AND parent_id IS NULL;
    SELECT id INTO v_social_id FROM tenant_taiz.ticket_categories WHERE section_code = 'social' AND parent_id IS NULL;
    SELECT id INTO v_commercial_id FROM tenant_taiz.ticket_categories WHERE section_code = 'commercial' AND parent_id IS NULL;

    -- Get team IDs
    SELECT id INTO v_team_local FROM tenant_taiz.teams WHERE name LIKE '%الشكاوى%';
    SELECT id INTO v_team_civil FROM tenant_taiz.teams WHERE name LIKE '%الأحوال المدنية%';
    SELECT id INTO v_team_passport FROM tenant_taiz.teams WHERE name LIKE '%الجوازات%';
    SELECT id INTO v_team_traffic FROM tenant_taiz.teams WHERE name LIKE '%المرور%';
    SELECT id INTO v_team_tax FROM tenant_taiz.teams WHERE name LIKE '%الضرائب%';
    SELECT id INTO v_team_utilities FROM tenant_taiz.teams WHERE name LIKE '%الخدمات العامة%';
    SELECT id INTO v_team_social FROM tenant_taiz.teams WHERE name LIKE '%الاجتماعية%';
    SELECT id INTO v_team_commercial FROM tenant_taiz.teams WHERE name LIKE '%السجل التجاري%';

    -- Get priority IDs
    SELECT id INTO v_urgent FROM tenant_taiz.ticket_priorities WHERE name = 'عاجل';
    SELECT id INTO v_high FROM tenant_taiz.ticket_priorities WHERE name = 'مرتفع';
    SELECT id INTO v_medium FROM tenant_taiz.ticket_priorities WHERE name = 'متوسط';
    SELECT id INTO v_low FROM tenant_taiz.ticket_priorities WHERE name = 'عادي';

    -- LOCAL GOV SUBCATEGORIES (5)
    INSERT INTO tenant_taiz.ticket_categories (name, description, parent_id, default_team_id, default_priority_id, sla_response_hours, sla_resolution_hours, section_code) VALUES
    ('تقديم شكوى أو تظلم', 'تقديم شكوى ضد جهة حكومية أو تظلم من قرار إداري', v_local_gov_id, v_team_local, v_high, 4, 24, 'local_gov'),
    ('رخصة بناء', 'استخراج أو تجديد رخصة بناء سكني أو تجاري', v_local_gov_id, v_team_local, v_medium, 8, 72, 'local_gov'),
    ('رخصة مهنة', 'استخراج أو تجديد رخصة مزاولة مهنة', v_local_gov_id, v_team_local, v_medium, 4, 48, 'local_gov'),
    ('طلب مشروع تنموي', 'التقدم بطلب مشروع تنموي للمنطقة', v_local_gov_id, v_team_local, v_low, 8, 168, 'local_gov'),
    ('استفسار عام', 'استفسار عن خدمات الحكم المحلي والإجراءات', v_local_gov_id, v_team_local, v_low, 2, 8, 'local_gov');

    -- CIVIL AFFAIRS SUBCATEGORIES (5)
    INSERT INTO tenant_taiz.ticket_categories (name, description, parent_id, default_team_id, default_priority_id, sla_response_hours, sla_resolution_hours, section_code) VALUES
    ('استخراج البطاقة الشخصية', 'إصدار بطاقة شخصية جديدة للمواطن اليمني', v_civil_id_id, v_team_civil, v_high, 4, 24, 'civil_id'),
    ('تجديد البطاقة الشخصية', 'تجديد بطاقة شخصية منتهية الصلاحية', v_civil_id_id, v_team_civil, v_medium, 4, 24, 'civil_id'),
    ('شهادة ميلاد', 'استخراج شهادة ميلاد للمواليد الجدد', v_civil_id_id, v_team_civil, v_medium, 2, 8, 'civil_id'),
    ('شهادة وفاة', 'استخراج شهادة وفاة رسمية', v_civil_id_id, v_team_civil, v_urgent, 1, 4, 'civil_id'),
    ('توثيق عقد زواج', 'توثيق عقد زواج رسمي في السجل المدني', v_civil_id_id, v_team_civil, v_medium, 4, 24, 'civil_id');

    -- PASSPORT SUBCATEGORIES (4)
    INSERT INTO tenant_taiz.ticket_categories (name, description, parent_id, default_team_id, default_priority_id, sla_response_hours, sla_resolution_hours, section_code) VALUES
    ('إصدار جواز سفر جديد', 'إصدار جواز سفر يمني جديد', v_passport_id, v_team_passport, v_high, 8, 72, 'passport'),
    ('تجديد جواز سفر', 'تجديد جواز سفر منتهي الصلاحية', v_passport_id, v_team_passport, v_medium, 8, 48, 'passport'),
    ('بدل فاقد أو تالف', 'إصدار جواز سفر بدل فاقد أو تالف', v_passport_id, v_team_passport, v_high, 8, 96, 'passport'),
    ('تصريح سفر', 'إصدار تصريح سفر للحالات الخاصة', v_passport_id, v_team_passport, v_urgent, 4, 24, 'passport');

    -- TRAFFIC SUBCATEGORIES (5)
    INSERT INTO tenant_taiz.ticket_categories (name, description, parent_id, default_team_id, default_priority_id, sla_response_hours, sla_resolution_hours, section_code) VALUES
    ('إصدار رخصة قيادة جديدة', 'استخراج رخصة قيادة لأول مرة', v_traffic_id, v_team_traffic, v_medium, 4, 24, 'traffic'),
    ('تجديد رخصة قيادة', 'تجديد رخصة قيادة منتهية', v_traffic_id, v_team_traffic, v_low, 2, 8, 'traffic'),
    ('ترقيم مركبة جديدة', 'تسجيل وترقيم مركبة جديدة', v_traffic_id, v_team_traffic, v_medium, 8, 48, 'traffic'),
    ('نقل ملكية مركبة', 'نقل ملكية مركبة من شخص لآخر', v_traffic_id, v_team_traffic, v_medium, 4, 24, 'traffic'),
    ('استعلام عن مخالفات', 'الاستعلام عن المخالفات المرورية وسدادها', v_traffic_id, v_team_traffic, v_low, 1, 4, 'traffic');

    -- TAX SUBCATEGORIES (4)
    INSERT INTO tenant_taiz.ticket_categories (name, description, parent_id, default_team_id, default_priority_id, sla_response_hours, sla_resolution_hours, section_code) VALUES
    ('استخراج البطاقة الضريبية', 'إصدار بطاقة ضريبية جديدة للمنشآت', v_tax_id, v_team_tax, v_medium, 4, 24, 'tax'),
    ('تقديم الإقرار الضريبي', 'تقديم الإقرار الضريبي السنوي أو الربعي', v_tax_id, v_team_tax, v_high, 4, 24, 'tax'),
    ('التخليص الجمركي', 'تخليص البضائع من الجمارك', v_tax_id, v_team_tax, v_high, 8, 48, 'tax'),
    ('طلب إعفاء ضريبي', 'التقدم بطلب إعفاء ضريبي للمشاريع', v_tax_id, v_team_tax, v_medium, 8, 120, 'tax');

    -- UTILITIES SUBCATEGORIES (5)
    INSERT INTO tenant_taiz.ticket_categories (name, description, parent_id, default_team_id, default_priority_id, sla_response_hours, sla_resolution_hours, section_code) VALUES
    ('اشتراك كهرباء جديد', 'طلب اشتراك كهرباء جديد للمنزل أو المنشأة', v_utilities_id, v_team_utilities, v_medium, 8, 120, 'utilities'),
    ('اشتراك مياه جديد', 'طلب اشتراك مياه جديد', v_utilities_id, v_team_utilities, v_medium, 8, 72, 'utilities'),
    ('خط هاتف أو إنترنت', 'طلب خط هاتف ثابت أو اشتراك إنترنت', v_utilities_id, v_team_utilities, v_low, 8, 72, 'utilities'),
    ('شكوى فاتورة', 'الاعتراض على فاتورة خدمات أو طلب تصحيح', v_utilities_id, v_team_utilities, v_medium, 4, 24, 'utilities'),
    ('خدمات بريدية', 'طلب صندوق بريد أو خدمات بريدية أخرى', v_utilities_id, v_team_utilities, v_low, 4, 48, 'utilities');

    -- SOCIAL SUBCATEGORIES (4)
    INSERT INTO tenant_taiz.ticket_categories (name, description, parent_id, default_team_id, default_priority_id, sla_response_hours, sla_resolution_hours, section_code) VALUES
    ('توثيق شهادة تعليمية', 'توثيق الشهادات الجامعية والثانوية', v_social_id, v_team_social, v_medium, 8, 72, 'social'),
    ('ترخيص منشأة صحية', 'ترخيص عيادة أو صيدلية أو مستشفى', v_social_id, v_team_social, v_high, 24, 168, 'social'),
    ('تسجيل جمعية أهلية', 'تسجيل جمعية خيرية أو منظمة مجتمع مدني', v_social_id, v_team_social, v_low, 24, 336, 'social'),
    ('معادلة شهادة', 'معادلة شهادة تعليمية من الخارج', v_social_id, v_team_social, v_medium, 24, 240, 'social');

    -- COMMERCIAL SUBCATEGORIES (5)
    INSERT INTO tenant_taiz.ticket_categories (name, description, parent_id, default_team_id, default_priority_id, sla_response_hours, sla_resolution_hours, section_code) VALUES
    ('تسجيل منشأة فردية', 'تسجيل مؤسسة فردية جديدة في السجل التجاري', v_commercial_id, v_team_commercial, v_medium, 8, 48, 'commercial'),
    ('تسجيل شركة محدودة', 'تسجيل شركة ذات مسؤولية محدودة', v_commercial_id, v_team_commercial, v_high, 24, 120, 'commercial'),
    ('تسجيل شركة مساهمة', 'تسجيل شركة مساهمة عامة أو خاصة', v_commercial_id, v_team_commercial, v_high, 48, 240, 'commercial'),
    ('تجديد سجل تجاري', 'تجديد السجل التجاري السنوي', v_commercial_id, v_team_commercial, v_low, 4, 24, 'commercial'),
    ('تعديل بيانات سجل', 'تعديل بيانات السجل التجاري', v_commercial_id, v_team_commercial, v_medium, 8, 48, 'commercial');

    RAISE NOTICE '✅ Created 37 subcategories with SLA settings';
END $$;

-- =====================================================
-- STEP 7: SEED SERVICE CATALOG (37+ Services)
-- Comprehensive real-world civil services with fees, documents, workflows
-- =====================================================

-- 7.1 CIVIL AFFAIRS SERVICES (5)
INSERT INTO tenant_taiz.service_catalog 
(section_code, section_name_ar, agency_name_ar, service_name_ar, description_ar, conditions, required_documents, fees_text, fees_amount, duration_text, duration_hours, workflow, category_id, is_active)
SELECT 'civil_id', 'الأحوال المدنية', 'مصلحة الأحوال المدنية والسجل المدني',
    'استخراج البطاقة الشخصية',
    'إصدار بطاقة شخصية يمنية جديدة للمواطنين الذين بلغوا السن القانونية. البطاقة الشخصية هي وثيقة الهوية الرسمية المطلوبة لجميع المعاملات الحكومية.',
    '["بلوغ سن 16 عاماً", "الجنسية اليمنية", "عدم وجود بطاقة سابقة سارية", "الحضور الشخصي للتصوير والبصمة"]'::jsonb,
    '["شهادة الميلاد الأصلية", "4 صور شخصية حديثة مقاس 4×6 خلفية بيضاء", "إثبات محل الإقامة (فاتورة خدمات أو عقد إيجار)", "بطاقة ولي الأمر للقاصرين", "شهادة من المختار أو العاقل"]'::jsonb,
    '15,000 ريال يمني', 15000, 'يوم عمل واحد', 8,
    '[{"step":1,"text":"تقديم الطلب والوثائق المطلوبة"},{"step":2,"text":"التحقق من صحة الوثائق"},{"step":3,"text":"أخذ البصمات والتصوير"},{"step":4,"text":"دفع الرسوم المقررة"},{"step":5,"text":"استلام البطاقة"}]'::jsonb,
    c.id, true
FROM tenant_taiz.ticket_categories c WHERE c.name = 'استخراج البطاقة الشخصية' AND c.parent_id IS NOT NULL;

INSERT INTO tenant_taiz.service_catalog 
(section_code, section_name_ar, agency_name_ar, service_name_ar, description_ar, conditions, required_documents, fees_text, fees_amount, duration_text, duration_hours, workflow, category_id, is_active)
SELECT 'civil_id', 'الأحوال المدنية', 'مصلحة الأحوال المدنية والسجل المدني',
    'تجديد البطاقة الشخصية',
    'تجديد البطاقة الشخصية المنتهية الصلاحية أو التي على وشك الانتهاء. يمكن التقديم قبل 6 أشهر من تاريخ الانتهاء.',
    '["انتهاء صلاحية البطاقة أو قرب انتهائها", "الحضور الشخصي", "عدم وجود تغيير في البيانات الأساسية"]'::jsonb,
    '["البطاقة الشخصية القديمة", "صورتان شخصيتان حديثتان 4×6", "إثبات محل الإقامة الحالي"]'::jsonb,
    '10,000 ريال يمني', 10000, 'يوم عمل واحد', 8,
    '[{"step":1,"text":"تقديم البطاقة القديمة والوثائق"},{"step":2,"text":"التحقق من البيانات"},{"step":3,"text":"التصوير وأخذ البصمة الجديدة"},{"step":4,"text":"دفع رسوم التجديد"},{"step":5,"text":"استلام البطاقة الجديدة"}]'::jsonb,
    c.id, true
FROM tenant_taiz.ticket_categories c WHERE c.name = 'تجديد البطاقة الشخصية' AND c.parent_id IS NOT NULL;

INSERT INTO tenant_taiz.service_catalog 
(section_code, section_name_ar, agency_name_ar, service_name_ar, description_ar, conditions, required_documents, fees_text, fees_amount, duration_text, duration_hours, workflow, category_id, is_active)
SELECT 'civil_id', 'الأحوال المدنية', 'مصلحة الأحوال المدنية والسجل المدني',
    'استخراج شهادة ميلاد',
    'تسجيل المواليد الجدد واستخراج شهادة ميلاد رسمية. يجب التسجيل خلال 60 يوماً من تاريخ الولادة لتجنب الغرامات.',
    '["أن يكون المولود يمني الجنسية", "التسجيل خلال 60 يوماً من الولادة", "حضور أحد الوالدين أو الوكيل الشرعي"]'::jsonb,
    '["شهادة الولادة من المستشفى أو القابلة", "بطاقة الأب الشخصية", "بطاقة الأم الشخصية", "عقد الزواج الرسمي", "شهادة من المختار"]'::jsonb,
    '5,000 ريال يمني', 5000, '4 ساعات', 4,
    '[{"step":1,"text":"تقديم شهادة الولادة والوثائق"},{"step":2,"text":"تسجيل بيانات المولود"},{"step":3,"text":"التحقق من صحة البيانات"},{"step":4,"text":"دفع الرسوم"},{"step":5,"text":"استلام شهادة الميلاد"}]'::jsonb,
    c.id, true
FROM tenant_taiz.ticket_categories c WHERE c.name = 'شهادة ميلاد' AND c.parent_id IS NOT NULL;

INSERT INTO tenant_taiz.service_catalog 
(section_code, section_name_ar, agency_name_ar, service_name_ar, description_ar, conditions, required_documents, fees_text, fees_amount, duration_text, duration_hours, workflow, category_id, is_active)
SELECT 'civil_id', 'الأحوال المدنية', 'مصلحة الأحوال المدنية والسجل المدني',
    'استخراج شهادة وفاة',
    'تسجيل الوفيات واستخراج شهادة وفاة رسمية. خدمة عاجلة متاحة على مدار الساعة.',
    '["الإبلاغ خلال 24 ساعة من الوفاة", "وجود تقرير طبي أو شهادة من المستشفى", "حضور أحد أقارب المتوفى"]'::jsonb,
    '["تقرير الوفاة من المستشفى أو الطبيب", "بطاقة المتوفى الشخصية", "بطاقة مقدم الطلب", "شهادة من المختار", "تقرير الشرطة في حالات الوفاة غير الطبيعية"]'::jsonb,
    '3,000 ريال يمني', 3000, 'ساعتان', 2,
    '[{"step":1,"text":"تقديم تقرير الوفاة والوثائق"},{"step":2,"text":"تسجيل بيانات الوفاة"},{"step":3,"text":"التحقق والمراجعة"},{"step":4,"text":"إصدار الشهادة"},{"step":5,"text":"استلام الشهادة"}]'::jsonb,
    c.id, true
FROM tenant_taiz.ticket_categories c WHERE c.name = 'شهادة وفاة' AND c.parent_id IS NOT NULL;

INSERT INTO tenant_taiz.service_catalog 
(section_code, section_name_ar, agency_name_ar, service_name_ar, description_ar, conditions, required_documents, fees_text, fees_amount, duration_text, duration_hours, workflow, category_id, is_active)
SELECT 'civil_id', 'الأحوال المدنية', 'مصلحة الأحوال المدنية والسجل المدني',
    'توثيق عقد زواج',
    'توثيق عقد الزواج رسمياً في السجل المدني. يشترط حضور الطرفين والشهود والولي.',
    '["بلوغ السن القانونية للزواج", "موافقة الولي للفتاة", "عدم وجود موانع شرعية", "حضور شاهدين"]'::jsonb,
    '["بطاقات الطرفين الشخصية", "موافقة الولي موثقة", "شهادة الفحص الطبي قبل الزواج", "بطاقات الشهود", "صك عقد الزواج من المأذون"]'::jsonb,
    '20,000 ريال يمني', 20000, 'يوم عمل واحد', 8,
    '[{"step":1,"text":"تقديم الوثائق والتحقق منها"},{"step":2,"text":"مراجعة شروط الزواج"},{"step":3,"text":"حضور الطرفين والشهود"},{"step":4,"text":"توقيع العقد وتوثيقه"},{"step":5,"text":"دفع الرسوم واستلام الوثيقة"}]'::jsonb,
    c.id, true
FROM tenant_taiz.ticket_categories c WHERE c.name = 'توثيق عقد زواج' AND c.parent_id IS NOT NULL;

-- 7.2 TRAFFIC SERVICES (5)
INSERT INTO tenant_taiz.service_catalog 
(section_code, section_name_ar, agency_name_ar, service_name_ar, description_ar, conditions, required_documents, fees_text, fees_amount, duration_text, duration_hours, workflow, category_id, is_active)
SELECT 'traffic', 'المرور والنقل', 'الإدارة العامة للمرور',
    'إصدار رخصة قيادة جديدة',
    'استخراج رخصة قيادة خاصة أو عمومية لأول مرة بعد اجتياز الفحوصات والاختبارات المطلوبة.',
    '["بلوغ 18 سنة للرخصة الخاصة", "بلوغ 21 سنة للرخصة العمومية", "اجتياز الفحص الطبي", "اجتياز الاختبار النظري والعملي", "عدم وجود موانع صحية"]'::jsonb,
    '["البطاقة الشخصية الأصلية وصورة", "4 صور شخصية 4×6", "شهادة الفحص الطبي من مركز معتمد", "شهادة التدريب من مدرسة القيادة", "شهادة اجتياز الاختبار"]'::jsonb,
    '25,000 ريال يمني', 25000, 'يوم عمل واحد', 8,
    '[{"step":1,"text":"تقديم الطلب والوثائق"},{"step":2,"text":"إجراء الفحص الطبي"},{"step":3,"text":"اجتياز الاختبار النظري"},{"step":4,"text":"اجتياز اختبار القيادة العملي"},{"step":5,"text":"دفع الرسوم واستلام الرخصة"}]'::jsonb,
    c.id, true
FROM tenant_taiz.ticket_categories c WHERE c.name = 'إصدار رخصة قيادة جديدة' AND c.parent_id IS NOT NULL;

INSERT INTO tenant_taiz.service_catalog 
(section_code, section_name_ar, agency_name_ar, service_name_ar, description_ar, conditions, required_documents, fees_text, fees_amount, duration_text, duration_hours, workflow, category_id, is_active)
SELECT 'traffic', 'المرور والنقل', 'الإدارة العامة للمرور',
    'تجديد رخصة قيادة',
    'تجديد رخصة القيادة المنتهية. يمكن التجديد قبل 3 أشهر من تاريخ الانتهاء.',
    '["انتهاء الرخصة أو قرب انتهائها", "سداد أي مخالفات مرورية", "صلاحية الفحص الطبي"]'::jsonb,
    '["الرخصة القديمة", "البطاقة الشخصية", "صورتان شخصيتان", "شهادة فحص طبي حديثة"]'::jsonb,
    '15,000 ريال يمني', 15000, '4 ساعات', 4,
    '[{"step":1,"text":"تقديم الرخصة والوثائق"},{"step":2,"text":"التحقق من سداد المخالفات"},{"step":3,"text":"دفع رسوم التجديد"},{"step":4,"text":"استلام الرخصة الجديدة"}]'::jsonb,
    c.id, true
FROM tenant_taiz.ticket_categories c WHERE c.name = 'تجديد رخصة قيادة' AND c.parent_id IS NOT NULL;

INSERT INTO tenant_taiz.service_catalog 
(section_code, section_name_ar, agency_name_ar, service_name_ar, description_ar, conditions, required_documents, fees_text, fees_amount, duration_text, duration_hours, workflow, category_id, is_active)
SELECT 'traffic', 'المرور والنقل', 'الإدارة العامة للمرور',
    'ترقيم مركبة جديدة',
    'تسجيل وترقيم مركبة جديدة مستوردة أو مجمعة محلياً.',
    '["ملكية المركبة للمتقدم", "سلامة المركبة فنياً", "وجود تأمين ساري", "سداد الرسوم الجمركية"]'::jsonb,
    '["فاتورة شراء المركبة أو البيان الجمركي", "البطاقة الشخصية", "شهادة الفحص الفني", "بوليصة التأمين", "إثبات سداد الجمارك"]'::jsonb,
    '50,000 ريال يمني', 50000, 'يومان عمل', 16,
    '[{"step":1,"text":"تقديم وثائق الملكية"},{"step":2,"text":"الفحص الفني للمركبة"},{"step":3,"text":"التحقق من البيانات"},{"step":4,"text":"دفع رسوم الترقيم"},{"step":5,"text":"استلام اللوحات وكرت التسجيل"}]'::jsonb,
    c.id, true
FROM tenant_taiz.ticket_categories c WHERE c.name = 'ترقيم مركبة جديدة' AND c.parent_id IS NOT NULL;

INSERT INTO tenant_taiz.service_catalog 
(section_code, section_name_ar, agency_name_ar, service_name_ar, description_ar, conditions, required_documents, fees_text, fees_amount, duration_text, duration_hours, workflow, category_id, is_active)
SELECT 'traffic', 'المرور والنقل', 'الإدارة العامة للمرور',
    'نقل ملكية مركبة',
    'نقل ملكية مركبة من شخص لآخر بعد البيع أو الهبة أو الإرث.',
    '["موافقة المالك الحالي", "سداد جميع المخالفات", "صلاحية الفحص الفني", "حضور الطرفين أو وكلائهم"]'::jsonb,
    '["كرت تسجيل المركبة الأصلي", "بطاقات الطرفين", "عقد البيع أو الهبة موثق", "شهادة فحص فني حديثة", "توكيل رسمي إن وجد"]'::jsonb,
    '30,000 ريال يمني', 30000, 'يوم عمل واحد', 8,
    '[{"step":1,"text":"تقديم وثائق نقل الملكية"},{"step":2,"text":"التحقق من البيانات والمخالفات"},{"step":3,"text":"توقيع الطرفين"},{"step":4,"text":"دفع رسوم النقل"},{"step":5,"text":"إصدار كرت جديد باسم المالك الجديد"}]'::jsonb,
    c.id, true
FROM tenant_taiz.ticket_categories c WHERE c.name = 'نقل ملكية مركبة' AND c.parent_id IS NOT NULL;

INSERT INTO tenant_taiz.service_catalog 
(section_code, section_name_ar, agency_name_ar, service_name_ar, description_ar, conditions, required_documents, fees_text, fees_amount, duration_text, duration_hours, workflow, category_id, is_active)
SELECT 'traffic', 'المرور والنقل', 'الإدارة العامة للمرور',
    'استعلام عن مخالفات مرورية',
    'الاستعلام عن المخالفات المرورية المسجلة على رخصة القيادة أو المركبة وسدادها.',
    '["وجود رخصة قيادة أو كرت مركبة"]'::jsonb,
    '["البطاقة الشخصية", "رخصة القيادة أو كرت المركبة"]'::jsonb,
    'مجاني للاستعلام', 0, 'فوري', 1,
    '[{"step":1,"text":"تقديم رقم الرخصة أو المركبة"},{"step":2,"text":"عرض المخالفات المسجلة"},{"step":3,"text":"سداد المخالفات إن وجدت"},{"step":4,"text":"طباعة إيصال السداد"}]'::jsonb,
    c.id, true
FROM tenant_taiz.ticket_categories c WHERE c.name = 'استعلام عن مخالفات' AND c.parent_id IS NOT NULL;

-- 7.3 PASSPORT SERVICES (4)
INSERT INTO tenant_taiz.service_catalog 
(section_code, section_name_ar, agency_name_ar, service_name_ar, description_ar, conditions, required_documents, fees_text, fees_amount, duration_text, duration_hours, workflow, category_id, is_active)
SELECT 'passport', 'الجوازات والهجرة', 'مصلحة الجوازات والجنسية',
    'إصدار جواز سفر جديد',
    'إصدار جواز سفر يمني جديد لأول مرة أو بدل جواز منتهي أكثر من سنة.',
    '["الجنسية اليمنية", "بلوغ 16 سنة أو موافقة الولي", "عدم وجود منع سفر", "الحضور الشخصي"]'::jsonb,
    '["البطاقة الشخصية الأصلية وصورتان", "شهادة الميلاد", "6 صور شخصية 4×6 خلفية بيضاء", "موافقة ولي الأمر للقاصرين", "الجواز القديم إن وجد"]'::jsonb,
    '80,000 ريال يمني', 80000, '3-5 أيام عمل', 72,
    '[{"step":1,"text":"تقديم الطلب والوثائق"},{"step":2,"text":"التحقق من الهوية والبيانات"},{"step":3,"text":"أخذ البصمات والتصوير"},{"step":4,"text":"دفع الرسوم"},{"step":5,"text":"انتظار الطباعة"},{"step":6,"text":"استلام الجواز"}]'::jsonb,
    c.id, true
FROM tenant_taiz.ticket_categories c WHERE c.name = 'إصدار جواز سفر جديد' AND c.parent_id IS NOT NULL;

INSERT INTO tenant_taiz.service_catalog 
(section_code, section_name_ar, agency_name_ar, service_name_ar, description_ar, conditions, required_documents, fees_text, fees_amount, duration_text, duration_hours, workflow, category_id, is_active)
SELECT 'passport', 'الجوازات والهجرة', 'مصلحة الجوازات والجنسية',
    'تجديد جواز سفر',
    'تجديد جواز السفر المنتهي الصلاحية أو الذي على وشك الانتهاء.',
    '["انتهاء الجواز أو قرب انتهائه (6 أشهر)", "عدم تلف الجواز", "الحضور الشخصي"]'::jsonb,
    '["الجواز القديم", "البطاقة الشخصية", "4 صور شخصية حديثة", "إثبات العنوان"]'::jsonb,
    '60,000 ريال يمني', 60000, '2-3 أيام عمل', 48,
    '[{"step":1,"text":"تقديم الجواز القديم والوثائق"},{"step":2,"text":"التحقق من البيانات"},{"step":3,"text":"التصوير والبصمة"},{"step":4,"text":"دفع الرسوم"},{"step":5,"text":"استلام الجواز الجديد"}]'::jsonb,
    c.id, true
FROM tenant_taiz.ticket_categories c WHERE c.name = 'تجديد جواز سفر' AND c.parent_id IS NOT NULL;

INSERT INTO tenant_taiz.service_catalog 
(section_code, section_name_ar, agency_name_ar, service_name_ar, description_ar, conditions, required_documents, fees_text, fees_amount, duration_text, duration_hours, workflow, category_id, is_active)
SELECT 'passport', 'الجوازات والهجرة', 'مصلحة الجوازات والجنسية',
    'بدل فاقد أو تالف',
    'إصدار جواز سفر بدل الجواز المفقود أو التالف. يتطلب تحقيقات أمنية إضافية.',
    '["تقرير شرطة عن الفقدان", "عدم تكرار الفقدان أكثر من مرتين", "الحضور الشخصي"]'::jsonb,
    '["تقرير الشرطة الأصلي", "البطاقة الشخصية", "شهادة الميلاد", "6 صور شخصية", "الجواز التالف إن كان موجوداً", "أي وثائق سفر سابقة"]'::jsonb,
    '120,000 ريال يمني', 120000, '5-7 أيام عمل', 96,
    '[{"step":1,"text":"تقديم بلاغ الفقدان للشرطة"},{"step":2,"text":"تقديم الطلب والوثائق"},{"step":3,"text":"التحقيق الأمني"},{"step":4,"text":"التصوير والبصمة"},{"step":5,"text":"دفع الرسوم"},{"step":6,"text":"استلام الجواز البديل"}]'::jsonb,
    c.id, true
FROM tenant_taiz.ticket_categories c WHERE c.name = 'بدل فاقد أو تالف' AND c.parent_id IS NOT NULL;

INSERT INTO tenant_taiz.service_catalog 
(section_code, section_name_ar, agency_name_ar, service_name_ar, description_ar, conditions, required_documents, fees_text, fees_amount, duration_text, duration_hours, workflow, category_id, is_active)
SELECT 'passport', 'الجوازات والهجرة', 'مصلحة الجوازات والجنسية',
    'تصريح سفر عاجل',
    'إصدار تصريح سفر مؤقت للحالات الطارئة والإنسانية.',
    '["وجود ظرف طارئ مثبت", "حجز سفر مؤكد", "موافقة مدير المصلحة"]'::jsonb,
    '["البطاقة الشخصية", "وثيقة تثبت الحالة الطارئة", "حجز الطيران", "صورتان شخصيتان"]'::jsonb,
    '50,000 ريال يمني', 50000, 'نفس اليوم', 8,
    '[{"step":1,"text":"تقديم طلب عاجل مع الوثائق"},{"step":2,"text":"مراجعة الحالة الطارئة"},{"step":3,"text":"موافقة المدير"},{"step":4,"text":"إصدار التصريح"},{"step":5,"text":"دفع الرسوم والاستلام"}]'::jsonb,
    c.id, true
FROM tenant_taiz.ticket_categories c WHERE c.name = 'تصريح سفر' AND c.parent_id IS NOT NULL;

-- 7.4 TAX SERVICES (4)
INSERT INTO tenant_taiz.service_catalog 
(section_code, section_name_ar, agency_name_ar, service_name_ar, description_ar, conditions, required_documents, fees_text, fees_amount, duration_text, duration_hours, workflow, category_id, is_active)
SELECT 'tax', 'الضرائب والجمارك', 'مصلحة الضرائب',
    'استخراج البطاقة الضريبية',
    'إصدار بطاقة ضريبية للمنشآت التجارية والمهنية. مطلوبة لفتح حساب بنكي تجاري.',
    '["وجود سجل تجاري ساري", "وجود مقر للنشاط", "عدم وجود مديونيات ضريبية سابقة"]'::jsonb,
    '["السجل التجاري", "عقد إيجار أو ملكية المقر", "البطاقة الشخصية للمالك", "صورة من الرخصة المهنية"]'::jsonb,
    '10,000 ريال يمني', 10000, 'يوم عمل واحد', 8,
    '[{"step":1,"text":"تقديم الطلب والوثائق"},{"step":2,"text":"المعاينة الميدانية"},{"step":3,"text":"تسجيل البيانات"},{"step":4,"text":"دفع الرسوم"},{"step":5,"text":"استلام البطاقة"}]'::jsonb,
    c.id, true
FROM tenant_taiz.ticket_categories c WHERE c.name = 'استخراج البطاقة الضريبية' AND c.parent_id IS NOT NULL;

INSERT INTO tenant_taiz.service_catalog 
(section_code, section_name_ar, agency_name_ar, service_name_ar, description_ar, conditions, required_documents, fees_text, fees_amount, duration_text, duration_hours, workflow, category_id, is_active)
SELECT 'tax', 'الضرائب والجمارك', 'مصلحة الضرائب',
    'تقديم الإقرار الضريبي',
    'تقديم الإقرار الضريبي السنوي أو الربعي للمنشآت. يجب التقديم قبل نهاية الموعد المحدد.',
    '["وجود بطاقة ضريبية سارية", "إعداد الميزانية والحسابات", "سداد أي مستحقات سابقة"]'::jsonb,
    '["البطاقة الضريبية", "الميزانية السنوية", "كشف الحسابات", "فواتير المشتريات والمبيعات"]'::jsonb,
    'حسب الدخل', 0, 'يوم عمل واحد', 8,
    '[{"step":1,"text":"تجهيز الميزانية والحسابات"},{"step":2,"text":"تعبئة نموذج الإقرار"},{"step":3,"text":"مراجعة الموظف المختص"},{"step":4,"text":"احتساب الضريبة المستحقة"},{"step":5,"text":"سداد الضريبة"},{"step":6,"text":"استلام إيصال السداد"}]'::jsonb,
    c.id, true
FROM tenant_taiz.ticket_categories c WHERE c.name = 'تقديم الإقرار الضريبي' AND c.parent_id IS NOT NULL;

INSERT INTO tenant_taiz.service_catalog 
(section_code, section_name_ar, agency_name_ar, service_name_ar, description_ar, conditions, required_documents, fees_text, fees_amount, duration_text, duration_hours, workflow, category_id, is_active)
SELECT 'tax', 'الضرائب والجمارك', 'مصلحة الجمارك',
    'التخليص الجمركي',
    'تخليص البضائع المستوردة من المنافذ الجمركية.',
    '["وجود بطاقة استيرادية", "سداد الرسوم الجمركية", "مطابقة البضائع للمواصفات"]'::jsonb,
    '["بوليصة الشحن", "الفاتورة التجارية", "شهادة المنشأ", "بطاقة الاستيراد", "قائمة التعبئة"]'::jsonb,
    'حسب قيمة البضاعة', 0, '2-3 أيام عمل', 48,
    '[{"step":1,"text":"تقديم مستندات الشحن"},{"step":2,"text":"فحص البضائع"},{"step":3,"text":"تثمين البضائع"},{"step":4,"text":"احتساب الرسوم الجمركية"},{"step":5,"text":"سداد الرسوم"},{"step":6,"text":"الإفراج عن البضائع"}]'::jsonb,
    c.id, true
FROM tenant_taiz.ticket_categories c WHERE c.name = 'التخليص الجمركي' AND c.parent_id IS NOT NULL;

INSERT INTO tenant_taiz.service_catalog 
(section_code, section_name_ar, agency_name_ar, service_name_ar, description_ar, conditions, required_documents, fees_text, fees_amount, duration_text, duration_hours, workflow, category_id, is_active)
SELECT 'tax', 'الضرائب والجمارك', 'مصلحة الضرائب',
    'طلب إعفاء ضريبي',
    'التقدم بطلب إعفاء ضريبي للمشاريع الاستثمارية أو الخيرية.',
    '["مشروع استثماري مؤهل للإعفاء", "موافقة الهيئة العامة للاستثمار", "استيفاء شروط الإعفاء"]'::jsonb,
    '["طلب الإعفاء", "دراسة جدوى المشروع", "موافقة الاستثمار", "السجل التجاري", "عقد التأسيس"]'::jsonb,
    'مجاني', 0, '2-4 أسابيع', 336,
    '[{"step":1,"text":"تقديم طلب الإعفاء"},{"step":2,"text":"دراسة الملف"},{"step":3,"text":"المعاينة الميدانية"},{"step":4,"text":"عرض على اللجنة"},{"step":5,"text":"إصدار قرار الإعفاء"}]'::jsonb,
    c.id, true
FROM tenant_taiz.ticket_categories c WHERE c.name = 'طلب إعفاء ضريبي' AND c.parent_id IS NOT NULL;

-- 7.5 UTILITIES SERVICES (5)
INSERT INTO tenant_taiz.service_catalog 
(section_code, section_name_ar, agency_name_ar, service_name_ar, description_ar, conditions, required_documents, fees_text, fees_amount, duration_text, duration_hours, workflow, category_id, is_active)
SELECT 'utilities', 'الخدمات العامة', 'المؤسسة العامة للكهرباء',
    'اشتراك كهرباء جديد',
    'طلب توصيل خدمة الكهرباء لمنزل أو منشأة جديدة.',
    '["وجود عداد قريب أو إمكانية التمديد", "ملكية أو استئجار العقار", "سداد تكاليف التوصيل"]'::jsonb,
    '["البطاقة الشخصية", "عقد ملكية أو إيجار العقار", "رخصة البناء أو السكن", "طلب الاشتراك", "شهادة من المختار"]'::jsonb,
    '50,000-200,000 ريال حسب المسافة', 100000, '1-2 أسبوع', 168,
    '[{"step":1,"text":"تقديم طلب الاشتراك"},{"step":2,"text":"المعاينة الفنية"},{"step":3,"text":"تحديد التكلفة"},{"step":4,"text":"سداد الرسوم"},{"step":5,"text":"تركيب العداد"},{"step":6,"text":"تفعيل الخدمة"}]'::jsonb,
    c.id, true
FROM tenant_taiz.ticket_categories c WHERE c.name = 'اشتراك كهرباء جديد' AND c.parent_id IS NOT NULL;

INSERT INTO tenant_taiz.service_catalog 
(section_code, section_name_ar, agency_name_ar, service_name_ar, description_ar, conditions, required_documents, fees_text, fees_amount, duration_text, duration_hours, workflow, category_id, is_active)
SELECT 'utilities', 'الخدمات العامة', 'المؤسسة المحلية للمياه والصرف',
    'اشتراك مياه جديد',
    'طلب توصيل خدمة المياه للمنازل والمنشآت.',
    '["وجود شبكة مياه في المنطقة", "ملكية أو استئجار العقار"]'::jsonb,
    '["البطاقة الشخصية", "عقد ملكية أو إيجار", "رخصة البناء", "طلب الاشتراك"]'::jsonb,
    '30,000-80,000 ريال', 50000, '1-2 أسبوع', 168,
    '[{"step":1,"text":"تقديم طلب الاشتراك"},{"step":2,"text":"المعاينة الفنية"},{"step":3,"text":"تحديد التكلفة"},{"step":4,"text":"سداد الرسوم"},{"step":5,"text":"تركيب العداد"},{"step":6,"text":"تفعيل الخدمة"}]'::jsonb,
    c.id, true
FROM tenant_taiz.ticket_categories c WHERE c.name = 'اشتراك مياه جديد' AND c.parent_id IS NOT NULL;

INSERT INTO tenant_taiz.service_catalog 
(section_code, section_name_ar, agency_name_ar, service_name_ar, description_ar, conditions, required_documents, fees_text, fees_amount, duration_text, duration_hours, workflow, category_id, is_active)
SELECT 'utilities', 'الخدمات العامة', 'شركة الاتصالات',
    'خط هاتف ثابت أو إنترنت',
    'طلب خط هاتف ثابت أو اشتراك إنترنت منزلي.',
    '["وجود تغطية في المنطقة", "ملكية أو استئجار العقار"]'::jsonb,
    '["البطاقة الشخصية", "عقد ملكية أو إيجار", "طلب الاشتراك"]'::jsonb,
    '15,000-30,000 ريال', 20000, '3-7 أيام', 72,
    '[{"step":1,"text":"تقديم طلب الاشتراك"},{"step":2,"text":"التحقق من التغطية"},{"step":3,"text":"سداد رسوم التركيب"},{"step":4,"text":"التركيب والتفعيل"}]'::jsonb,
    c.id, true
FROM tenant_taiz.ticket_categories c WHERE c.name = 'خط هاتف أو إنترنت' AND c.parent_id IS NOT NULL;

INSERT INTO tenant_taiz.service_catalog 
(section_code, section_name_ar, agency_name_ar, service_name_ar, description_ar, conditions, required_documents, fees_text, fees_amount, duration_text, duration_hours, workflow, category_id, is_active)
SELECT 'utilities', 'الخدمات العامة', 'الجهات المختلفة',
    'شكوى فاتورة خدمات',
    'تقديم شكوى أو اعتراض على فاتورة كهرباء أو مياه أو اتصالات.',
    '["وجود فاتورة مستحقة", "تقديم الشكوى خلال شهر من صدور الفاتورة"]'::jsonb,
    '["الفاتورة المعترض عليها", "البطاقة الشخصية", "إيصالات سداد سابقة", "طلب الاعتراض"]'::jsonb,
    'مجاني', 0, '3-7 أيام', 72,
    '[{"step":1,"text":"تقديم طلب الاعتراض"},{"step":2,"text":"مراجعة القراءات"},{"step":3,"text":"المعاينة إن لزم"},{"step":4,"text":"إصدار القرار"},{"step":5,"text":"تعديل الفاتورة أو رفض الاعتراض"}]'::jsonb,
    c.id, true
FROM tenant_taiz.ticket_categories c WHERE c.name = 'شكوى فاتورة' AND c.parent_id IS NOT NULL;

INSERT INTO tenant_taiz.service_catalog 
(section_code, section_name_ar, agency_name_ar, service_name_ar, description_ar, conditions, required_documents, fees_text, fees_amount, duration_text, duration_hours, workflow, category_id, is_active)
SELECT 'utilities', 'الخدمات العامة', 'هيئة البريد',
    'صندوق بريد',
    'استئجار صندوق بريد في مكتب البريد.',
    '["توفر صناديق شاغرة", "سداد الإيجار السنوي"]'::jsonb,
    '["البطاقة الشخصية", "طلب الاستئجار"]'::jsonb,
    '5,000-15,000 ريال سنوياً', 10000, 'نفس اليوم', 4,
    '[{"step":1,"text":"تقديم الطلب"},{"step":2,"text":"اختيار الصندوق"},{"step":3,"text":"سداد الإيجار"},{"step":4,"text":"استلام المفتاح"}]'::jsonb,
    c.id, true
FROM tenant_taiz.ticket_categories c WHERE c.name = 'خدمات بريدية' AND c.parent_id IS NOT NULL;

-- 7.6 SOCIAL SERVICES (4)
INSERT INTO tenant_taiz.service_catalog 
(section_code, section_name_ar, agency_name_ar, service_name_ar, description_ar, conditions, required_documents, fees_text, fees_amount, duration_text, duration_hours, workflow, category_id, is_active)
SELECT 'social', 'الخدمات الاجتماعية', 'وزارة التعليم العالي',
    'توثيق شهادة جامعية',
    'توثيق الشهادات الجامعية والدبلومات من وزارة التعليم العالي.',
    '["شهادة من جامعة معترف بها", "اجتياز الخدمة الوطنية للذكور"]'::jsonb,
    '["الشهادة الأصلية", "كشف الدرجات", "البطاقة الشخصية", "شهادة الخدمة الوطنية للذكور", "صورتان شخصيتان"]'::jsonb,
    '5,000 ريال يمني', 5000, '3-5 أيام', 72,
    '[{"step":1,"text":"تقديم الشهادة للتوثيق"},{"step":2,"text":"التحقق من الجامعة"},{"step":3,"text":"دفع الرسوم"},{"step":4,"text":"ختم الشهادة"},{"step":5,"text":"استلام الشهادة الموثقة"}]'::jsonb,
    c.id, true
FROM tenant_taiz.ticket_categories c WHERE c.name = 'توثيق شهادة تعليمية' AND c.parent_id IS NOT NULL;

INSERT INTO tenant_taiz.service_catalog 
(section_code, section_name_ar, agency_name_ar, service_name_ar, description_ar, conditions, required_documents, fees_text, fees_amount, duration_text, duration_hours, workflow, category_id, is_active)
SELECT 'social', 'الخدمات الاجتماعية', 'وزارة الصحة',
    'ترخيص منشأة صحية',
    'ترخيص عيادة طبية أو صيدلية أو مختبر أو مستشفى.',
    '["مؤهل طبي معترف به", "مكان مناسب للنشاط", "استيفاء الاشتراطات الصحية"]'::jsonb,
    '["شهادة التخصص الطبي", "ترخيص مزاولة المهنة", "عقد إيجار أو ملكية", "رسم هندسي للمنشأة", "قائمة المعدات", "البطاقة الشخصية"]'::jsonb,
    '100,000-500,000 ريال حسب النوع', 200000, '2-4 أسابيع', 336,
    '[{"step":1,"text":"تقديم الطلب والوثائق"},{"step":2,"text":"المعاينة الميدانية"},{"step":3,"text":"فحص الاشتراطات"},{"step":4,"text":"موافقة اللجنة"},{"step":5,"text":"دفع الرسوم"},{"step":6,"text":"إصدار الترخيص"}]'::jsonb,
    c.id, true
FROM tenant_taiz.ticket_categories c WHERE c.name = 'ترخيص منشأة صحية' AND c.parent_id IS NOT NULL;

INSERT INTO tenant_taiz.service_catalog 
(section_code, section_name_ar, agency_name_ar, service_name_ar, description_ar, conditions, required_documents, fees_text, fees_amount, duration_text, duration_hours, workflow, category_id, is_active)
SELECT 'social', 'الخدمات الاجتماعية', 'وزارة الشؤون الاجتماعية',
    'تسجيل جمعية أهلية',
    'تسجيل جمعية خيرية أو منظمة مجتمع مدني.',
    '["10 أعضاء مؤسسين على الأقل", "نظام أساسي معتمد", "مقر للجمعية", "عدم تعارض الأهداف مع القانون"]'::jsonb,
    '["طلب التسجيل", "النظام الأساسي", "محضر التأسيس", "قائمة الأعضاء المؤسسين", "بطاقات الأعضاء", "إثبات المقر"]'::jsonb,
    '50,000 ريال يمني', 50000, '1-2 شهر', 720,
    '[{"step":1,"text":"تقديم طلب التسجيل"},{"step":2,"text":"مراجعة النظام الأساسي"},{"step":3,"text":"التحقق من الأعضاء"},{"step":4,"text":"موافقة الوزارة"},{"step":5,"text":"إشهار الجمعية"},{"step":6,"text":"استلام شهادة التسجيل"}]'::jsonb,
    c.id, true
FROM tenant_taiz.ticket_categories c WHERE c.name = 'تسجيل جمعية أهلية' AND c.parent_id IS NOT NULL;

INSERT INTO tenant_taiz.service_catalog 
(section_code, section_name_ar, agency_name_ar, service_name_ar, description_ar, conditions, required_documents, fees_text, fees_amount, duration_text, duration_hours, workflow, category_id, is_active)
SELECT 'social', 'الخدمات الاجتماعية', 'وزارة التعليم العالي',
    'معادلة شهادة من الخارج',
    'معادلة شهادة جامعية صادرة من جامعة أجنبية.',
    '["شهادة من جامعة معترف بها دولياً", "توثيق السفارة اليمنية", "ترجمة معتمدة"]'::jsonb,
    '["الشهادة الأصلية مصدقة من السفارة", "كشف الدرجات", "الترجمة المعتمدة", "جواز السفر", "البطاقة الشخصية"]'::jsonb,
    '20,000 ريال يمني', 20000, '2-4 أسابيع', 480,
    '[{"step":1,"text":"تقديم الطلب والوثائق"},{"step":2,"text":"التحقق من الجامعة"},{"step":3,"text":"مراجعة المنهج الدراسي"},{"step":4,"text":"قرار لجنة المعادلات"},{"step":5,"text":"إصدار شهادة المعادلة"}]'::jsonb,
    c.id, true
FROM tenant_taiz.ticket_categories c WHERE c.name = 'معادلة شهادة' AND c.parent_id IS NOT NULL;

-- 7.7 COMMERCIAL REGISTRATION SERVICES (5)
INSERT INTO tenant_taiz.service_catalog 
(section_code, section_name_ar, agency_name_ar, service_name_ar, description_ar, conditions, required_documents, fees_text, fees_amount, duration_text, duration_hours, workflow, category_id, is_active)
SELECT 'commercial', 'السجل التجاري', 'وزارة الصناعة والتجارة',
    'تسجيل مؤسسة فردية',
    'تسجيل منشأة فردية جديدة في السجل التجاري.',
    '["بلوغ 21 سنة", "عدم العمل في القطاع الحكومي", "وجود مقر للنشاط"]'::jsonb,
    '["البطاقة الشخصية", "عقد إيجار أو ملكية المقر", "رخصة مزاولة النشاط", "صورتان شخصيتان", "إفادة بعدم العمل الحكومي"]'::jsonb,
    '25,000 ريال يمني', 25000, '2-3 أيام', 48,
    '[{"step":1,"text":"تقديم الطلب والوثائق"},{"step":2,"text":"التحقق من الاسم التجاري"},{"step":3,"text":"مراجعة المستندات"},{"step":4,"text":"دفع الرسوم"},{"step":5,"text":"إصدار السجل التجاري"}]'::jsonb,
    c.id, true
FROM tenant_taiz.ticket_categories c WHERE c.name = 'تسجيل منشأة فردية' AND c.parent_id IS NOT NULL;

INSERT INTO tenant_taiz.service_catalog 
(section_code, section_name_ar, agency_name_ar, service_name_ar, description_ar, conditions, required_documents, fees_text, fees_amount, duration_text, duration_hours, workflow, category_id, is_active)
SELECT 'commercial', 'السجل التجاري', 'وزارة الصناعة والتجارة',
    'تسجيل شركة ذات مسؤولية محدودة',
    'تأسيس وتسجيل شركة ذات مسؤولية محدودة.',
    '["شريكان على الأقل", "رأس مال لا يقل عن 500,000 ريال", "عقد تأسيس موثق"]'::jsonb,
    '["عقد التأسيس الموثق", "النظام الأساسي", "بطاقات الشركاء", "إثبات إيداع رأس المال", "عقد إيجار المقر", "موافقة الجهات المختصة للأنشطة المقيدة"]'::jsonb,
    '100,000 ريال يمني', 100000, '1-2 أسبوع', 168,
    '[{"step":1,"text":"توثيق عقد التأسيس"},{"step":2,"text":"إيداع رأس المال"},{"step":3,"text":"تقديم طلب التسجيل"},{"step":4,"text":"مراجعة المستندات"},{"step":5,"text":"دفع الرسوم"},{"step":6,"text":"إصدار السجل التجاري"}]'::jsonb,
    c.id, true
FROM tenant_taiz.ticket_categories c WHERE c.name = 'تسجيل شركة محدودة' AND c.parent_id IS NOT NULL;

INSERT INTO tenant_taiz.service_catalog 
(section_code, section_name_ar, agency_name_ar, service_name_ar, description_ar, conditions, required_documents, fees_text, fees_amount, duration_text, duration_hours, workflow, category_id, is_active)
SELECT 'commercial', 'السجل التجاري', 'وزارة الصناعة والتجارة',
    'تسجيل شركة مساهمة',
    'تأسيس وتسجيل شركة مساهمة عامة أو خاصة.',
    '["5 مؤسسين على الأقل للعامة", "رأس مال لا يقل عن 10 مليون ريال للعامة", "موافقة الجهات الرقابية"]'::jsonb,
    '["عقد التأسيس الموثق", "النظام الأساسي", "نشرة الاكتتاب", "إثبات رأس المال", "بطاقات المؤسسين", "دراسة الجدوى"]'::jsonb,
    '500,000 ريال يمني', 500000, '1-2 شهر', 720,
    '[{"step":1,"text":"إعداد عقد التأسيس والنظام"},{"step":2,"text":"الحصول على الموافقات"},{"step":3,"text":"الاكتتاب في رأس المال"},{"step":4,"text":"تقديم طلب التسجيل"},{"step":5,"text":"مراجعة شاملة"},{"step":6,"text":"إصدار السجل والإشهار"}]'::jsonb,
    c.id, true
FROM tenant_taiz.ticket_categories c WHERE c.name = 'تسجيل شركة مساهمة' AND c.parent_id IS NOT NULL;

INSERT INTO tenant_taiz.service_catalog 
(section_code, section_name_ar, agency_name_ar, service_name_ar, description_ar, conditions, required_documents, fees_text, fees_amount, duration_text, duration_hours, workflow, category_id, is_active)
SELECT 'commercial', 'السجل التجاري', 'وزارة الصناعة والتجارة',
    'تجديد السجل التجاري',
    'تجديد السجل التجاري السنوي قبل انتهاء الصلاحية.',
    '["سداد الرسوم السابقة", "استمرار النشاط", "صلاحية المستندات"]'::jsonb,
    '["السجل التجاري السابق", "البطاقة الضريبية", "عقد إيجار المقر الساري", "البطاقة الشخصية"]'::jsonb,
    '15,000 ريال يمني', 15000, 'يوم عمل واحد', 8,
    '[{"step":1,"text":"تقديم طلب التجديد"},{"step":2,"text":"مراجعة المستندات"},{"step":3,"text":"دفع رسوم التجديد"},{"step":4,"text":"إصدار السجل المجدد"}]'::jsonb,
    c.id, true
FROM tenant_taiz.ticket_categories c WHERE c.name = 'تجديد سجل تجاري' AND c.parent_id IS NOT NULL;

INSERT INTO tenant_taiz.service_catalog 
(section_code, section_name_ar, agency_name_ar, service_name_ar, description_ar, conditions, required_documents, fees_text, fees_amount, duration_text, duration_hours, workflow, category_id, is_active)
SELECT 'commercial', 'السجل التجاري', 'وزارة الصناعة والتجارة',
    'تعديل بيانات السجل التجاري',
    'تعديل بيانات السجل التجاري مثل العنوان أو النشاط أو الشركاء.',
    '["سجل تجاري ساري", "مستندات التعديل المطلوبة"]'::jsonb,
    '["السجل التجاري الحالي", "طلب التعديل", "المستندات الداعمة للتعديل", "البطاقة الشخصية"]'::jsonb,
    '10,000 ريال يمني', 10000, '2-3 أيام', 48,
    '[{"step":1,"text":"تقديم طلب التعديل"},{"step":2,"text":"مراجعة المستندات"},{"step":3,"text":"الموافقة على التعديل"},{"step":4,"text":"دفع الرسوم"},{"step":5,"text":"إصدار السجل المعدل"}]'::jsonb,
    c.id, true
FROM tenant_taiz.ticket_categories c WHERE c.name = 'تعديل بيانات سجل' AND c.parent_id IS NOT NULL;

-- 7.8 LOCAL GOVERNMENT SERVICES (5)
INSERT INTO tenant_taiz.service_catalog 
(section_code, section_name_ar, agency_name_ar, service_name_ar, description_ar, conditions, required_documents, fees_text, fees_amount, duration_text, duration_hours, workflow, category_id, is_active)
SELECT 'local_gov', 'الحكم المحلي', 'مكتب الشكاوى - المحافظة',
    'تقديم شكوى أو تظلم',
    'تقديم شكوى ضد جهة حكومية أو موظف أو تظلم من قرار إداري.',
    '["وجود موضوع محدد للشكوى", "عدم تقديم شكوى سابقة في نفس الموضوع"]'::jsonb,
    '["البطاقة الشخصية", "طلب الشكوى مكتوب", "المستندات الداعمة", "صورة من القرار المتظلم منه"]'::jsonb,
    'مجاني', 0, '1-2 أسبوع للرد', 168,
    '[{"step":1,"text":"تقديم الشكوى"},{"step":2,"text":"تسجيل الشكوى"},{"step":3,"text":"إحالة للجهة المختصة"},{"step":4,"text":"التحقيق والمتابعة"},{"step":5,"text":"إصدار القرار"},{"step":6,"text":"إبلاغ المشتكي"}]'::jsonb,
    c.id, true
FROM tenant_taiz.ticket_categories c WHERE c.name = 'تقديم شكوى أو تظلم' AND c.parent_id IS NOT NULL;

INSERT INTO tenant_taiz.service_catalog 
(section_code, section_name_ar, agency_name_ar, service_name_ar, description_ar, conditions, required_documents, fees_text, fees_amount, duration_text, duration_hours, workflow, category_id, is_active)
SELECT 'local_gov', 'الحكم المحلي', 'مكتب الأشغال العامة',
    'رخصة بناء',
    'استخراج رخصة بناء سكني أو تجاري أو صناعي.',
    '["ملكية الأرض", "مخطط هندسي معتمد", "موافقة الجهات المختصة"]'::jsonb,
    '["صك ملكية الأرض", "المخطط الهندسي", "تقرير التربة", "موافقة البلدية", "موافقة الكهرباء والمياه", "البطاقة الشخصية"]'::jsonb,
    '50,000-200,000 ريال حسب المساحة', 100000, '2-4 أسابيع', 480,
    '[{"step":1,"text":"تقديم الطلب والمخططات"},{"step":2,"text":"مراجعة المخططات"},{"step":3,"text":"المعاينة الميدانية"},{"step":4,"text":"الحصول على الموافقات"},{"step":5,"text":"دفع الرسوم"},{"step":6,"text":"إصدار الرخصة"}]'::jsonb,
    c.id, true
FROM tenant_taiz.ticket_categories c WHERE c.name = 'رخصة بناء' AND c.parent_id IS NOT NULL;

INSERT INTO tenant_taiz.service_catalog 
(section_code, section_name_ar, agency_name_ar, service_name_ar, description_ar, conditions, required_documents, fees_text, fees_amount, duration_text, duration_hours, workflow, category_id, is_active)
SELECT 'local_gov', 'الحكم المحلي', 'مكتب الصناعة والتجارة',
    'رخصة مزاولة مهنة',
    'استخراج أو تجديد رخصة مزاولة مهنة أو حرفة.',
    '["مؤهل أو خبرة في المهنة", "مكان مناسب للنشاط", "سداد الرسوم"]'::jsonb,
    '["البطاقة الشخصية", "شهادة المؤهل أو الخبرة", "عقد إيجار المحل", "صورتان شخصيتان"]'::jsonb,
    '20,000 ريال يمني', 20000, '1-3 أيام', 48,
    '[{"step":1,"text":"تقديم الطلب والوثائق"},{"step":2,"text":"المعاينة الميدانية"},{"step":3,"text":"دفع الرسوم"},{"step":4,"text":"إصدار الرخصة"}]'::jsonb,
    c.id, true
FROM tenant_taiz.ticket_categories c WHERE c.name = 'رخصة مهنة' AND c.parent_id IS NOT NULL;

INSERT INTO tenant_taiz.service_catalog 
(section_code, section_name_ar, agency_name_ar, service_name_ar, description_ar, conditions, required_documents, fees_text, fees_amount, duration_text, duration_hours, workflow, category_id, is_active)
SELECT 'local_gov', 'الحكم المحلي', 'المجلس المحلي',
    'طلب مشروع تنموي',
    'التقدم بطلب تنفيذ مشروع تنموي للمنطقة (طريق، مدرسة، مركز صحي).',
    '["احتياج فعلي للمشروع", "دعم مجتمعي", "توفر الأرض إن لزم"]'::jsonb,
    '["طلب رسمي من المجتمع", "توقيعات السكان", "دراسة الاحتياج", "صور للموقع", "خريطة المنطقة"]'::jsonb,
    'مجاني', 0, 'حسب الموازنة', 720,
    '[{"step":1,"text":"تقديم طلب المشروع"},{"step":2,"text":"دراسة الاحتياج"},{"step":3,"text":"المعاينة الميدانية"},{"step":4,"text":"إدراج في خطة التنمية"},{"step":5,"text":"الموافقة والتمويل"},{"step":6,"text":"التنفيذ"}]'::jsonb,
    c.id, true
FROM tenant_taiz.ticket_categories c WHERE c.name = 'طلب مشروع تنموي' AND c.parent_id IS NOT NULL;

INSERT INTO tenant_taiz.service_catalog 
(section_code, section_name_ar, agency_name_ar, service_name_ar, description_ar, conditions, required_documents, fees_text, fees_amount, duration_text, duration_hours, workflow, category_id, is_active)
SELECT 'local_gov', 'الحكم المحلي', 'مكتب الاستقبال',
    'استفسار عن الخدمات',
    'الاستفسار عن أي خدمة حكومية ومتطلباتها وإجراءاتها.',
    '["لا توجد شروط"]'::jsonb,
    '["البطاقة الشخصية (اختياري)"]'::jsonb,
    'مجاني', 0, 'فوري', 1,
    '[{"step":1,"text":"التوجه لمكتب الاستعلامات"},{"step":2,"text":"طرح الاستفسار"},{"step":3,"text":"الحصول على المعلومات"},{"step":4,"text":"توجيه للجهة المختصة"}]'::jsonb,
    c.id, true
FROM tenant_taiz.ticket_categories c WHERE c.name = 'استفسار عام' AND c.parent_id IS NOT NULL;

-- =====================================================
-- STEP 8: VERIFICATION
-- =====================================================
DO $$
DECLARE
    v_districts INTEGER;
    v_priorities INTEGER;
    v_teams INTEGER;
    v_parent_cats INTEGER;
    v_sub_cats INTEGER;
    v_services INTEGER;
BEGIN
    SELECT COUNT(*) INTO v_districts FROM tenant_taiz.districts;
    SELECT COUNT(*) INTO v_priorities FROM tenant_taiz.ticket_priorities;
    SELECT COUNT(*) INTO v_teams FROM tenant_taiz.teams;
    SELECT COUNT(*) INTO v_parent_cats FROM tenant_taiz.ticket_categories WHERE parent_id IS NULL;
    SELECT COUNT(*) INTO v_sub_cats FROM tenant_taiz.ticket_categories WHERE parent_id IS NOT NULL;
    SELECT COUNT(*) INTO v_services FROM tenant_taiz.service_catalog;
    
    RAISE NOTICE '';
    RAISE NOTICE '=====================================================';
    RAISE NOTICE '✅ TENANT_TAIZ SEED DATA COMPLETE';
    RAISE NOTICE '=====================================================';
    RAISE NOTICE 'Districts:          % records', v_districts;
    RAISE NOTICE 'Priorities:         % records', v_priorities;
    RAISE NOTICE 'Teams:              % records', v_teams;
    RAISE NOTICE 'Parent Categories:  % records', v_parent_cats;
    RAISE NOTICE 'Subcategories:      % records', v_sub_cats;
    RAISE NOTICE 'Service Catalog:    % records', v_services;
    RAISE NOTICE '=====================================================';
END $$;
