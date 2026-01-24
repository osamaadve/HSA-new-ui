-- ============================================
-- Complete Service Catalog Seed Data
-- Target: tenant_taiz
-- Total: 29 Services across 8 Sections
-- ============================================

-- Run AFTER categories are created (Migration 8.5)

-- ===== TRAFFIC SERVICES (4) =====

INSERT INTO tenant_taiz.service_catalog 
(section_code, section_name_ar, agency_name_ar, service_name_ar, description_ar, 
 conditions, required_documents, fees_text, fees_amount, duration_text, duration_hours, 
 workflow, category_id, is_active)
SELECT 'traffic', 'المرور والنقل', 'الإدارة العامة للمرور',
    'إصدار رخصة قيادة جديدة', 'استخراج رخصة قيادة جديدة للمركبات',
    '["بلوغ 18 سنة", "اجتياز الفحص الطبي", "اجتياز الامتحان النظري", "اجتياز الامتحان العملي"]'::jsonb,
    '["البطاقة الشخصية", "4 صور مقاس 4×6", "شهادة فحص النظر", "شهادة صحية"]'::jsonb,
    '2,050 ريال', 2050, 'يوم واحد', 8,
    '[{"step":1,"text":"تقديم الطلب والوثائق"},{"step":2,"text":"الفحص الطبي"},{"step":3,"text":"الامتحان النظري"},{"step":4,"text":"التدريب والامتحان العملي"},{"step":5,"text":"دفع الرسوم"},{"step":6,"text":"استلام الرخصة"}]'::jsonb,
    c.id, true
FROM tenant_taiz.ticket_categories c WHERE c.name = 'إصدار رخصة قيادة جديدة';

INSERT INTO tenant_taiz.service_catalog 
(section_code, section_name_ar, agency_name_ar, service_name_ar, description_ar, 
 conditions, required_documents, fees_text, fees_amount, duration_text, duration_hours, 
 workflow, category_id, is_active)
SELECT 'traffic', 'المرور والنقل', 'الإدارة العامة للمرور',
    'تجديد رخصة قيادة', 'تجديد رخصة قيادة منتهية الصلاحية',
    '["رخصة قيادة سارية أو منتهية حديثاً", "عدم وجود مخالفات مرورية معلقة"]'::jsonb,
    '["الرخصة القديمة", "البطاقة الشخصية", "صورتان 4×6"]'::jsonb,
    '1,050 ريال', 1050, 'ساعة واحدة', 1,
    '[{"step":1,"text":"تقديم الطلب"},{"step":2,"text":"مراجعة السجل"},{"step":3,"text":"دفع الرسوم"},{"step":4,"text":"استلام الرخصة الجديدة"}]'::jsonb,
    c.id, true
FROM tenant_taiz.ticket_categories c WHERE c.name = 'تجديد رخصة قيادة';

INSERT INTO tenant_taiz.service_catalog 
(section_code, section_name_ar, agency_name_ar, service_name_ar, description_ar, 
 conditions, required_documents, fees_text, fees_amount, duration_text, duration_hours, 
 workflow, category_id, is_active)
SELECT 'traffic', 'المرور والنقل', 'الإدارة العامة للمرور',
    'ترقيم مركبة جديدة', 'تسجيل وترقيم مركبة جديدة أو مستوردة',
    '["ملكية المركبة", "رخصة قيادة سارية", "عدم وجود مخالفات"]'::jsonb,
    '["فاتورة الشراء أو البيان الجمركي", "شهادة الفحص الفني", "البطاقة الشخصية", "رخصة القيادة"]'::jsonb,
    '8,050 ريال', 8050, '1-2 يوم', 16,
    '[{"step":1,"text":"تقديم الوثائق"},{"step":2,"text":"الفحص الفني"},{"step":3,"text":"التأمين"},{"step":4,"text":"دفع الرسوم"},{"step":5,"text":"استلام اللوحات والبطاقة"}]'::jsonb,
    c.id, true
FROM tenant_taiz.ticket_categories c WHERE c.name = 'ترقيم مركبة جديدة';

INSERT INTO tenant_taiz.service_catalog 
(section_code, section_name_ar, agency_name_ar, service_name_ar, description_ar, 
 conditions, required_documents, fees_text, fees_amount, duration_text, duration_hours, 
 workflow, category_id, is_active)
SELECT 'traffic', 'المرور والنقل', 'الإدارة العامة للمرور',
    'استعلام عن المخالفات المرورية', 'الاستعلام عن المخالفات المرورية المسجلة',
    '["رقم اللوحة أو رقم الرخصة"]'::jsonb,
    '["البطاقة الشخصية"]'::jsonb,
    'مجاني', 0, 'فوري', 1,
    '[{"step":1,"text":"تقديم رقم اللوحة أو الرخصة"},{"step":2,"text":"استعراض المخالفات"}]'::jsonb,
    c.id, true
FROM tenant_taiz.ticket_categories c WHERE c.name = 'استعلام عن مخالفات';


-- ===== CIVIL AFFAIRS SERVICES (4) =====

INSERT INTO tenant_taiz.service_catalog 
(section_code, section_name_ar, agency_name_ar, service_name_ar, description_ar, 
 conditions, required_documents, fees_text, fees_amount, duration_text, duration_hours, 
 workflow, category_id, is_active)
SELECT 'civil_id', 'الأحوال المدنية', 'مصلحة الأحوال المدنية والسجل المدني',
    'استخراج البطاقة الشخصية', 'إصدار بطاقة شخصية جديدة للمواطنين اليمنيين',
    '["بلوغ 16 سنة", "الجنسية اليمنية", "عدم وجود بطاقة سارية"]'::jsonb,
    '["شهادة الميلاد", "4 صور شخصية حديثة", "شهادة من العمدة أو الحارة"]'::jsonb,
    '15,000 ريال', 15000, 'يوم واحد', 8,
    '[{"step":1,"text":"تقديم الوثائق"},{"step":2,"text":"التحقق من البيانات"},{"step":3,"text":"أخذ البصمة والصورة"},{"step":4,"text":"دفع الرسوم"},{"step":5,"text":"استلام البطاقة"}]'::jsonb,
    c.id, true
FROM tenant_taiz.ticket_categories c WHERE c.name = 'استخراج البطاقة الشخصية';

INSERT INTO tenant_taiz.service_catalog 
(section_code, section_name_ar, agency_name_ar, service_name_ar, description_ar, 
 conditions, required_documents, fees_text, fees_amount, duration_text, duration_hours, 
 workflow, category_id, is_active)
SELECT 'civil_id', 'الأحوال المدنية', 'مصلحة الأحوال المدنية والسجل المدني',
    'استخراج شهادة ميلاد', 'إصدار شهادة ميلاد أصلية أو مستخرج رسمي',
    '["تسجيل الولادة خلال 60 يوماً (للأصلية)", "بيانات الوالدين"]'::jsonb,
    '["بطاقة الأب أو الأم", "شهادة من المستشفى أو القابلة"]'::jsonb,
    'مجاني (الأصلية) / 500 ريال (المستخرج)', 0, 'ساعة واحدة', 1,
    '[{"step":1,"text":"تقديم الطلب"},{"step":2,"text":"التحقق"},{"step":3,"text":"إصدار الشهادة"}]'::jsonb,
    c.id, true
FROM tenant_taiz.ticket_categories c WHERE c.name = 'شهادة ميلاد';

INSERT INTO tenant_taiz.service_catalog 
(section_code, section_name_ar, agency_name_ar, service_name_ar, description_ar, 
 conditions, required_documents, fees_text, fees_amount, duration_text, duration_hours, 
 workflow, category_id, is_active)
SELECT 'civil_id', 'الأحوال المدنية', 'مصلحة الأحوال المدنية والسجل المدني',
    'استخراج شهادة وفاة', 'إصدار شهادة وفاة رسمية',
    '["التبليغ خلال 24 ساعة من الوفاة", "وجود شاهدين"]'::jsonb,
    '["بطاقة المتوفى", "تقرير طبي أو شهادة من المستشفى", "بطاقة المبلغ"]'::jsonb,
    'مجاني', 0, 'ساعة واحدة', 1,
    '[{"step":1,"text":"التبليغ عن الوفاة"},{"step":2,"text":"تقديم الوثائق"},{"step":3,"text":"إصدار الشهادة"}]'::jsonb,
    c.id, true
FROM tenant_taiz.ticket_categories c WHERE c.name = 'شهادة وفاة';

INSERT INTO tenant_taiz.service_catalog 
(section_code, section_name_ar, agency_name_ar, service_name_ar, description_ar, 
 conditions, required_documents, fees_text, fees_amount, duration_text, duration_hours, 
 workflow, category_id, is_active)
SELECT 'civil_id', 'الأحوال المدنية', 'مصلحة الأحوال المدنية والسجل المدني',
    'توثيق عقد زواج', 'توثيق عقد زواج رسمي في السجل المدني',
    '["بلوغ السن القانوني", "موافقة الولي (للمرأة)", "عدم وجود موانع شرعية"]'::jsonb,
    '["بطاقة الزوج", "بطاقة الزوجة", "إثبات الولاية", "شهادة صحية", "شاهدين"]'::jsonb,
    '5,000 - 10,000 ريال', 7500, 'يوم واحد', 8,
    '[{"step":1,"text":"تقديم الوثائق"},{"step":2,"text":"التحقق من الشروط"},{"step":3,"text":"عقد القران"},{"step":4,"text":"التوثيق"},{"step":5,"text":"استلام العقد الموثق"}]'::jsonb,
    c.id, true
FROM tenant_taiz.ticket_categories c WHERE c.name = 'توثيق عقد زواج';


-- ===== PASSPORT SERVICES (3) =====

INSERT INTO tenant_taiz.service_catalog 
(section_code, section_name_ar, agency_name_ar, service_name_ar, description_ar, 
 conditions, required_documents, fees_text, fees_amount, duration_text, duration_hours, 
 workflow, category_id, is_active)
SELECT 'passport', 'الجوازات والهجرة', 'مصلحة الهجرة والجوازات',
    'إصدار جواز سفر جديد', 'إصدار جواز سفر يمني لأول مرة',
    '["الجنسية اليمنية", "بطاقة شخصية سارية", "عدم وجود منع سفر"]'::jsonb,
    '["البطاقة الشخصية", "شهادة الميلاد", "6 صور مقاس 4×6", "نموذج الطلب"]'::jsonb,
    '6,500 ريال', 6500, '3-7 أيام', 56,
    '[{"step":1,"text":"تعبئة النموذج"},{"step":2,"text":"تقديم الوثائق"},{"step":3,"text":"دفع الرسوم"},{"step":4,"text":"البصمة والصورة"},{"step":5,"text":"استلام الجواز"}]'::jsonb,
    c.id, true
FROM tenant_taiz.ticket_categories c WHERE c.name = 'إصدار جواز سفر جديد';

INSERT INTO tenant_taiz.service_catalog 
(section_code, section_name_ar, agency_name_ar, service_name_ar, description_ar, 
 conditions, required_documents, fees_text, fees_amount, duration_text, duration_hours, 
 workflow, category_id, is_active)
SELECT 'passport', 'الجوازات والهجرة', 'مصلحة الهجرة والجوازات',
    'تجديد جواز سفر', 'تجديد جواز سفر منتهي الصلاحية',
    '["جواز سابق", "بطاقة شخصية سارية"]'::jsonb,
    '["الجواز القديم", "البطاقة الشخصية", "6 صور مقاس 4×6"]'::jsonb,
    '6,500 ريال', 6500, '3-7 أيام', 56,
    '[{"step":1,"text":"تقديم الجواز القديم"},{"step":2,"text":"تعبئة النموذج"},{"step":3,"text":"دفع الرسوم"},{"step":4,"text":"استلام الجواز الجديد"}]'::jsonb,
    c.id, true
FROM tenant_taiz.ticket_categories c WHERE c.name = 'تجديد جواز سفر';

INSERT INTO tenant_taiz.service_catalog 
(section_code, section_name_ar, agency_name_ar, service_name_ar, description_ar, 
 conditions, required_documents, fees_text, fees_amount, duration_text, duration_hours, 
 workflow, category_id, is_active)
SELECT 'passport', 'الجوازات والهجرة', 'مصلحة الهجرة والجوازات',
    'بدل فاقد أو تالف', 'إصدار جواز سفر بدل فاقد أو تالف',
    '["إثبات فقدان أو تلف الجواز", "بلاغ للشرطة (للفاقد)"]'::jsonb,
    '["البطاقة الشخصية", "محضر شرطة (للفاقد)", "الجواز التالف (للتالف)", "6 صور"]'::jsonb,
    '6,500 ريال + غرامة', 10000, '7-15 يوم', 120,
    '[{"step":1,"text":"تقديم البلاغ"},{"step":2,"text":"التحقيق"},{"step":3,"text":"تقديم الوثائق"},{"step":4,"text":"دفع الرسوم والغرامة"},{"step":5,"text":"استلام الجواز"}]'::jsonb,
    c.id, true
FROM tenant_taiz.ticket_categories c WHERE c.name = 'بدل فاقد أو تالف';


-- ===== TAX SERVICES (3) =====

INSERT INTO tenant_taiz.service_catalog 
(section_code, section_name_ar, agency_name_ar, service_name_ar, description_ar, 
 conditions, required_documents, fees_text, fees_amount, duration_text, duration_hours, 
 workflow, category_id, is_active)
SELECT 'tax', 'الضرائب والجمارك', 'مصلحة الضرائب',
    'استخراج البطاقة الضريبية', 'إصدار بطاقة ضريبية للأفراد والشركات',
    '["سجل تجاري ساري", "عنوان ثابت للنشاط"]'::jsonb,
    '["السجل التجاري", "البطاقة الشخصية", "عقد الإيجار أو ملكية المحل"]'::jsonb,
    'مجاني', 0, 'ساعة واحدة', 1,
    '[{"step":1,"text":"تقديم الوثائق"},{"step":2,"text":"فتح الملف الضريبي"},{"step":3,"text":"استلام البطاقة"}]'::jsonb,
    c.id, true
FROM tenant_taiz.ticket_categories c WHERE c.name = 'استخراج البطاقة الضريبية';

INSERT INTO tenant_taiz.service_catalog 
(section_code, section_name_ar, agency_name_ar, service_name_ar, description_ar, 
 conditions, required_documents, fees_text, fees_amount, duration_text, duration_hours, 
 workflow, category_id, is_active)
SELECT 'tax', 'الضرائب والجمارك', 'مصلحة الضرائب',
    'تقديم الإقرار الضريبي', 'تقديم الإقرار الضريبي السنوي',
    '["بطاقة ضريبية سارية", "نهاية السنة المالية"]'::jsonb,
    '["الميزانية العمومية", "كشف الأرباح والخسائر", "البطاقة الضريبية"]'::jsonb,
    'حسب حجم النشاط', 0, 'متغير', 24,
    '[{"step":1,"text":"إعداد الميزانية"},{"step":2,"text":"تقديم الإقرار"},{"step":3,"text":"المراجعة"},{"step":4,"text":"دفع الضريبة المستحقة"}]'::jsonb,
    c.id, true
FROM tenant_taiz.ticket_categories c WHERE c.name = 'تقديم الإقرار الضريبي';

INSERT INTO tenant_taiz.service_catalog 
(section_code, section_name_ar, agency_name_ar, service_name_ar, description_ar, 
 conditions, required_documents, fees_text, fees_amount, duration_text, duration_hours, 
 workflow, category_id, is_active)
SELECT 'tax', 'الضرائب والجمارك', 'مصلحة الجمارك',
    'التخليص الجمركي', 'إجراءات التخليص الجمركي للبضائع المستوردة',
    '["بيان جمركي صحيح", "وثائق الشحن كاملة"]'::jsonb,
    '["الفاتورة التجارية", "بوليصة الشحن", "شهادة المنشأ", "قائمة التعبئة"]'::jsonb,
    'حسب قيمة البضاعة ونوعها', 0, '1-3 أيام', 24,
    '[{"step":1,"text":"تقديم البيان الجمركي"},{"step":2,"text":"الفحص والتثمين"},{"step":3,"text":"دفع الرسوم"},{"step":4,"text":"الإفراج عن البضاعة"}]'::jsonb,
    c.id, true
FROM tenant_taiz.ticket_categories c WHERE c.name = 'التخليص الجمركي';


-- ===== UTILITIES SERVICES (4) =====

INSERT INTO tenant_taiz.service_catalog 
(section_code, section_name_ar, agency_name_ar, service_name_ar, description_ar, 
 conditions, required_documents, fees_text, fees_amount, duration_text, duration_hours, 
 workflow, category_id, is_active)
SELECT 'utilities', 'الخدمات العامة', 'المؤسسة العامة للكهرباء',
    'اشتراك كهرباء جديد', 'طلب توصيل كهرباء لمبنى جديد',
    '["ملكية أو إيجار العقار", "عدم وجود مخالفات سابقة"]'::jsonb,
    '["صك الملكية أو عقد الإيجار", "البطاقة الشخصية", "رخصة البناء"]'::jsonb,
    '5,000 - 15,000 ريال', 10000, '3-5 أيام', 40,
    '[{"step":1,"text":"تقديم الطلب"},{"step":2,"text":"المعاينة"},{"step":3,"text":"دفع الرسوم"},{"step":4,"text":"التركيب"},{"step":5,"text":"التشغيل"}]'::jsonb,
    c.id, true
FROM tenant_taiz.ticket_categories c WHERE c.name = 'اشتراك كهرباء جديد';

INSERT INTO tenant_taiz.service_catalog 
(section_code, section_name_ar, agency_name_ar, service_name_ar, description_ar, 
 conditions, required_documents, fees_text, fees_amount, duration_text, duration_hours, 
 workflow, category_id, is_active)
SELECT 'utilities', 'الخدمات العامة', 'المؤسسة المحلية للمياه والصرف الصحي',
    'اشتراك مياه جديد', 'طلب توصيل مياه لمبنى جديد',
    '["ملكية أو إيجار العقار", "وجود شبكة مياه في المنطقة"]'::jsonb,
    '["صك الملكية أو عقد الإيجار", "البطاقة الشخصية"]'::jsonb,
    '3,000 - 8,000 ريال', 5000, '2-3 أيام', 24,
    '[{"step":1,"text":"تقديم الطلب"},{"step":2,"text":"المعاينة"},{"step":3,"text":"دفع الرسوم"},{"step":4,"text":"التوصيل"}]'::jsonb,
    c.id, true
FROM tenant_taiz.ticket_categories c WHERE c.name = 'اشتراك مياه جديد';

INSERT INTO tenant_taiz.service_catalog 
(section_code, section_name_ar, agency_name_ar, service_name_ar, description_ar, 
 conditions, required_documents, fees_text, fees_amount, duration_text, duration_hours, 
 workflow, category_id, is_active)
SELECT 'utilities', 'الخدمات العامة', 'شركات الاتصالات',
    'خط هاتف أو إنترنت', 'طلب خط هاتف ثابت أو اشتراك إنترنت',
    '["عنوان ثابت", "تغطية الخدمة في المنطقة"]'::jsonb,
    '["البطاقة الشخصية", "إثبات العنوان"]'::jsonb,
    'متغير حسب الباقة', 0, '1-3 أيام', 24,
    '[{"step":1,"text":"اختيار الباقة"},{"step":2,"text":"تقديم الطلب"},{"step":3,"text":"دفع الرسوم"},{"step":4,"text":"التركيب والتفعيل"}]'::jsonb,
    c.id, true
FROM tenant_taiz.ticket_categories c WHERE c.name = 'خط هاتف أو إنترنت';

INSERT INTO tenant_taiz.service_catalog 
(section_code, section_name_ar, agency_name_ar, service_name_ar, description_ar, 
 conditions, required_documents, fees_text, fees_amount, duration_text, duration_hours, 
 workflow, category_id, is_active)
SELECT 'utilities', 'الخدمات العامة', 'الهيئة العامة للبريد',
    'خدمات بريدية', 'خدمات البريد والطرود المحلية والدولية',
    '["بيانات المرسل والمستلم كاملة"]'::jsonb,
    '["البطاقة الشخصية", "العنوان الكامل للمستلم"]'::jsonb,
    'حسب الوزن والوجهة', 0, 'حسب الوجهة', 24,
    '[{"step":1,"text":"تحضير الطرد"},{"step":2,"text":"التوجه للمكتب"},{"step":3,"text":"دفع الرسوم"},{"step":4,"text":"استلام الإيصال"}]'::jsonb,
    c.id, true
FROM tenant_taiz.ticket_categories c WHERE c.name = 'خدمات بريدية';


-- ===== SOCIAL SERVICES (3) =====

INSERT INTO tenant_taiz.service_catalog 
(section_code, section_name_ar, agency_name_ar, service_name_ar, description_ar, 
 conditions, required_documents, fees_text, fees_amount, duration_text, duration_hours, 
 workflow, category_id, is_active)
SELECT 'social', 'الخدمات الاجتماعية', 'وزارة التعليم العالي / التربية والتعليم',
    'توثيق شهادة تعليمية', 'توثيق الشهادات الثانوية والجامعية',
    '["شهادة أصلية", "صادرة من جهة معترف بها"]'::jsonb,
    '["الشهادة الأصلية", "البطاقة الشخصية", "صورة من الشهادة"]'::jsonb,
    '1,000 - 3,000 ريال', 2000, '3-5 أيام', 40,
    '[{"step":1,"text":"تقديم الشهادة"},{"step":2,"text":"التحقق"},{"step":3,"text":"دفع الرسوم"},{"step":4,"text":"استلام الشهادة الموثقة"}]'::jsonb,
    c.id, true
FROM tenant_taiz.ticket_categories c WHERE c.name = 'توثيق شهادة تعليمية';

INSERT INTO tenant_taiz.service_catalog 
(section_code, section_name_ar, agency_name_ar, service_name_ar, description_ar, 
 conditions, required_documents, fees_text, fees_amount, duration_text, duration_hours, 
 workflow, category_id, is_active)
SELECT 'social', 'الخدمات الاجتماعية', 'وزارة الصحة العامة والسكان',
    'ترخيص منشأة طبية', 'ترخيص عيادة أو مستشفى أو صيدلية',
    '["مؤهل طبي معترف به", "مكان مناسب", "معدات طبية"]'::jsonb,
    '["شهادة التخصص", "السجل التجاري", "عقد الإيجار", "تقرير الصحة البيئية"]'::jsonb,
    '50,000 - 200,000 ريال', 100000, '1-2 أسبوع', 80,
    '[{"step":1,"text":"تقديم الطلب"},{"step":2,"text":"المعاينة"},{"step":3,"text":"لجنة الترخيص"},{"step":4,"text":"دفع الرسوم"},{"step":5,"text":"استلام الترخيص"}]'::jsonb,
    c.id, true
FROM tenant_taiz.ticket_categories c WHERE c.name = 'ترخيص منشأة طبية';

INSERT INTO tenant_taiz.service_catalog 
(section_code, section_name_ar, agency_name_ar, service_name_ar, description_ar, 
 conditions, required_documents, fees_text, fees_amount, duration_text, duration_hours, 
 workflow, category_id, is_active)
SELECT 'social', 'الخدمات الاجتماعية', 'وزارة الشؤون الاجتماعية والعمل',
    'تسجيل جمعية أهلية', 'تسجيل جمعية أو منظمة مجتمع مدني',
    '["10 أعضاء مؤسسين على الأقل", "نظام أساسي", "مقر ثابت"]'::jsonb,
    '["النظام الأساسي", "محضر التأسيس", "بطاقات الأعضاء المؤسسين", "عقد إيجار المقر"]'::jsonb,
    '5,000 - 10,000 ريال', 7500, '2-4 أسابيع', 160,
    '[{"step":1,"text":"إعداد الوثائق"},{"step":2,"text":"تقديم الطلب"},{"step":3,"text":"المراجعة"},{"step":4,"text":"الموافقة"},{"step":5,"text":"التسجيل"}]'::jsonb,
    c.id, true
FROM tenant_taiz.ticket_categories c WHERE c.name = 'تسجيل جمعية أهلية';


-- ===== COMMERCIAL SERVICES (4) =====

INSERT INTO tenant_taiz.service_catalog 
(section_code, section_name_ar, agency_name_ar, service_name_ar, description_ar, 
 conditions, required_documents, fees_text, fees_amount, duration_text, duration_hours, 
 workflow, category_id, is_active)
SELECT 'commercial', 'السجل التجاري', 'وزارة الصناعة والتجارة',
    'تسجيل منشأة فردية', 'تسجيل سجل تجاري لمنشأة فردية',
    '["بلوغ 18 سنة", "رأس مال كافي", "مكان للنشاط"]'::jsonb,
    '["البطاقة الشخصية", "عقد إيجار أو ملكية المحل", "شهادة ضريبية"]'::jsonb,
    '15,000 - 30,000 ريال', 22500, '3 أيام', 24,
    '[{"step":1,"text":"تقديم الطلب"},{"step":2,"text":"تحديد النشاط"},{"step":3,"text":"دفع الرسوم"},{"step":4,"text":"استلام السجل"}]'::jsonb,
    c.id, true
FROM tenant_taiz.ticket_categories c WHERE c.name = 'تسجيل منشأة فردية';

INSERT INTO tenant_taiz.service_catalog 
(section_code, section_name_ar, agency_name_ar, service_name_ar, description_ar, 
 conditions, required_documents, fees_text, fees_amount, duration_text, duration_hours, 
 workflow, category_id, is_active)
SELECT 'commercial', 'السجل التجاري', 'وزارة الصناعة والتجارة',
    'تسجيل شركة ذات مسؤولية محدودة', 'تسجيل شركة ذات مسؤولية محدودة (ذ.م.م)',
    '["شريكان على الأقل", "رأس مال لا يقل عن مليون ريال", "عقد تأسيس"]'::jsonb,
    '["عقد التأسيس الموثق", "بطاقات الشركاء", "شهادة إيداع رأس المال", "عقد المقر"]'::jsonb,
    '40,000 - 60,000 ريال', 50000, '5-7 أيام', 56,
    '[{"step":1,"text":"إعداد عقد التأسيس"},{"step":2,"text":"التوثيق"},{"step":3,"text":"إيداع رأس المال"},{"step":4,"text":"تقديم الطلب"},{"step":5,"text":"استلام السجل"}]'::jsonb,
    c.id, true
FROM tenant_taiz.ticket_categories c WHERE c.name = 'تسجيل شركة محدودة';

INSERT INTO tenant_taiz.service_catalog 
(section_code, section_name_ar, agency_name_ar, service_name_ar, description_ar, 
 conditions, required_documents, fees_text, fees_amount, duration_text, duration_hours, 
 workflow, category_id, is_active)
SELECT 'commercial', 'السجل التجاري', 'وزارة الصناعة والتجارة',
    'تسجيل شركة مساهمة', 'تسجيل شركة مساهمة عامة أو خاصة',
    '["5 مؤسسين على الأقل", "رأس مال حسب النوع", "نظام أساسي"]'::jsonb,
    '["النظام الأساسي", "عقد التأسيس", "شهادة الإيداع", "موافقات الجهات المختصة"]'::jsonb,
    '100,000+ ريال', 150000, '2-4 أسابيع', 168,
    '[{"step":1,"text":"إعداد النظام الأساسي"},{"step":2,"text":"الحصول على الموافقات"},{"step":3,"text":"التأسيس"},{"step":4,"text":"التسجيل"}]'::jsonb,
    c.id, true
FROM tenant_taiz.ticket_categories c WHERE c.name = 'تسجيل شركة مساهمة';

INSERT INTO tenant_taiz.service_catalog 
(section_code, section_name_ar, agency_name_ar, service_name_ar, description_ar, 
 conditions, required_documents, fees_text, fees_amount, duration_text, duration_hours, 
 workflow, category_id, is_active)
SELECT 'commercial', 'السجل التجاري', 'وزارة الصناعة والتجارة',
    'تجديد سجل تجاري', 'تجديد السجل التجاري السنوي',
    '["سجل تجاري سابق", "عدم وجود مخالفات"]'::jsonb,
    '["السجل القديم", "البطاقة الشخصية", "إيصال دفع الضرائب"]'::jsonb,
    '10,000 ريال', 10000, 'يوم واحد', 8,
    '[{"step":1,"text":"تقديم الطلب"},{"step":2,"text":"مراجعة الملف"},{"step":3,"text":"دفع الرسوم"},{"step":4,"text":"استلام السجل المجدد"}]'::jsonb,
    c.id, true
FROM tenant_taiz.ticket_categories c WHERE c.name = 'تجديد سجل تجاري';


-- ===== LOCAL GOVERNANCE SERVICES (4) =====

INSERT INTO tenant_taiz.service_catalog 
(section_code, section_name_ar, agency_name_ar, service_name_ar, description_ar, 
 conditions, required_documents, fees_text, fees_amount, duration_text, duration_hours, 
 workflow, category_id, is_active)
SELECT 'local_gov', 'الحكم المحلي', 'مكتب المحافظة / المديرية',
    'تقديم شكوى أو تظلم', 'تقديم شكوى رسمية أو تظلم للجهات المختصة',
    '["موضوع واضح للشكوى", "أدلة داعمة إن وجدت"]'::jsonb,
    '["البطاقة الشخصية", "خطاب الشكوى", "المستندات الداعمة"]'::jsonb,
    'مجاني', 0, 'حسب نوع الشكوى', 24,
    '[{"step":1,"text":"كتابة الشكوى"},{"step":2,"text":"تقديم الطلب"},{"step":3,"text":"المتابعة"},{"step":4,"text":"الرد"}]'::jsonb,
    c.id, true
FROM tenant_taiz.ticket_categories c WHERE c.name = 'تقديم شكوى أو تظلم';

INSERT INTO tenant_taiz.service_catalog 
(section_code, section_name_ar, agency_name_ar, service_name_ar, description_ar, 
 conditions, required_documents, fees_text, fees_amount, duration_text, duration_hours, 
 workflow, category_id, is_active)
SELECT 'local_gov', 'الحكم المحلي', 'مكتب الأشغال العامة',
    'رخصة بناء', 'طلب رخصة بناء جديدة أو تجديد',
    '["ملكية الأرض", "مخطط هندسي معتمد", "عدم وجود مخالفات"]'::jsonb,
    '["صك الملكية", "المخطط الهندسي", "البطاقة الشخصية", "موافقة الجيران"]'::jsonb,
    '20,000 - 50,000 ريال', 35000, '3-5 أيام', 40,
    '[{"step":1,"text":"تقديم المخطط"},{"step":2,"text":"المراجعة الفنية"},{"step":3,"text":"المعاينة"},{"step":4,"text":"دفع الرسوم"},{"step":5,"text":"استلام الرخصة"}]'::jsonb,
    c.id, true
FROM tenant_taiz.ticket_categories c WHERE c.name = 'رخصة بناء';

INSERT INTO tenant_taiz.service_catalog 
(section_code, section_name_ar, agency_name_ar, service_name_ar, description_ar, 
 conditions, required_documents, fees_text, fees_amount, duration_text, duration_hours, 
 workflow, category_id, is_active)
SELECT 'local_gov', 'الحكم المحلي', 'مكتب المديرية',
    'رخصة مهنة', 'استخراج أو تجديد رخصة مهنة',
    '["سجل تجاري", "محل ثابت", "عدم وجود مخالفات"]'::jsonb,
    '["السجل التجاري", "عقد الإيجار", "البطاقة الشخصية"]'::jsonb,
    '5,000 - 15,000 ريال', 10000, 'يوم واحد', 8,
    '[{"step":1,"text":"تقديم الطلب"},{"step":2,"text":"المعاينة"},{"step":3,"text":"دفع الرسوم"},{"step":4,"text":"استلام الرخصة"}]'::jsonb,
    c.id, true
FROM tenant_taiz.ticket_categories c WHERE c.name = 'رخصة مهنة';

INSERT INTO tenant_taiz.service_catalog 
(section_code, section_name_ar, agency_name_ar, service_name_ar, description_ar, 
 conditions, required_documents, fees_text, fees_amount, duration_text, duration_hours, 
 workflow, category_id, is_active)
SELECT 'local_gov', 'الحكم المحلي', 'صندوق التنمية المحلية',
    'طلب مشروع تنموي', 'تقديم طلب مشروع تنموي محلي',
    '["مشروع يخدم المجتمع", "دراسة جدوى", "موافقة المجتمع المحلي"]'::jsonb,
    '["دراسة الجدوى", "خطاب الطلب", "توقيعات أهل المنطقة"]'::jsonb,
    'مجاني', 0, 'متغير', 72,
    '[{"step":1,"text":"إعداد الطلب"},{"step":2,"text":"تقديم دراسة الجدوى"},{"step":3,"text":"المراجعة"},{"step":4,"text":"الموافقة"},{"step":5,"text":"التنفيذ"}]'::jsonb,
    c.id, true
FROM tenant_taiz.ticket_categories c WHERE c.name = 'طلب مشروع تنموي';


-- ============================================
-- Verification
-- ============================================
SELECT 
    section_code,
    COUNT(*) as service_count
FROM tenant_taiz.service_catalog
GROUP BY section_code
ORDER BY section_code;

-- Expected output:
-- civil_id    | 4
-- commercial  | 4
-- local_gov   | 4
-- passport    | 3
-- social      | 3
-- tax         | 3
-- traffic     | 4
-- utilities   | 4
-- Total: 29 services
