-- =====================================================
-- إنشاء قالب صناعة التكنولوجيا
-- تاريخ الإنشاء: 2026-01-29
-- =====================================================
-- قالب لشركات تقنية المعلومات والبرمجيات
-- =====================================================

DO $$
DECLARE
    v_template_slug TEXT := 'technology';
    v_template_name TEXT := 'قالب دعم التكنولوجيا';
    v_industry TEXT := 'technology';
    v_description TEXT := 'قالب دعم شامل لشركات تقنية المعلومات والبرمجيات. يشمل الدعم الفني والتطوير والبنية التحتية والأمان والمنتجات.';
    v_icon TEXT := 'code-2';
    v_is_default BOOLEAN := false;
    
    v_schema_name TEXT;
    v_template_id UUID;
    v_team_count INT;
    v_priority_count INT;
    v_category_count INT;
    v_service_count INT;
    clone_result JSONB;
    
    -- معرفات الفرق
    v_tech_support_id UUID;
    v_dev_id UUID;
    v_infrastructure_id UUID;
    v_security_id UUID;
    v_product_id UUID;
    v_sales_id UUID;
    v_billing_id UUID;
    v_hr_id UUID;
    
    -- معرفات الأولويات
    v_critical_id UUID;
    v_high_id UUID;
    v_medium_id UUID;
    v_low_id UUID;
    v_planned_id UUID;
    
    -- معرفات الفئات
    v_cat_technical UUID;
    v_cat_account UUID;
    v_cat_product UUID;
    v_cat_security UUID;
    v_cat_infrastructure UUID;
    v_cat_sales UUID;
    v_cat_billing UUID;
    v_cat_hr UUID;
BEGIN
    v_schema_name := 'template_' || v_template_slug;
    
    -- حذف المخطط الموجود إن وجد
    IF EXISTS (SELECT 1 FROM information_schema.schemata WHERE schema_name = v_schema_name) THEN
        EXECUTE format('DROP SCHEMA %I CASCADE', v_schema_name);
    END IF;
    
    -- استنساخ مخطط القالب الأساسي
    IF NOT EXISTS (SELECT 1 FROM information_schema.schemata WHERE schema_name = 'template') THEN
        RAISE EXCEPTION 'مخطط القالب الأساسي غير موجود';
    END IF;
    
    clone_result := public.clone_schema('template', v_schema_name, false, ARRAY[]::TEXT[]);
    IF NOT (clone_result->>'success')::boolean THEN
        RAISE EXCEPTION 'فشل الاستنساخ: %', clone_result->>'message';
    END IF;
    
    -- مسح البيانات الأولية
    EXECUTE format('DELETE FROM %I.service_catalog', v_schema_name);
    EXECUTE format('DELETE FROM %I.ticket_categories WHERE parent_id IS NOT NULL', v_schema_name);
    EXECUTE format('DELETE FROM %I.ticket_categories WHERE parent_id IS NULL', v_schema_name);
    EXECUTE format('DELETE FROM %I.teams', v_schema_name);
    EXECUTE format('DELETE FROM %I.ticket_priorities', v_schema_name);
    EXECUTE format('DELETE FROM %I.districts', v_schema_name);

    -- إدراج الأولويات
    EXECUTE format($sql$
        INSERT INTO %I.ticket_priorities (name, level, response_time_hours, resolution_time_hours, color, is_default) VALUES
        ('حرج - النظام معطل', 1, 0.5, 4, '#DC2626', false),
        ('مرتفع - خلل رئيسي', 2, 2, 8, '#EA580C', false),
        ('متوسط', 3, 4, 24, '#F59E0B', true),
        ('منخفض', 4, 8, 48, '#22C55E', false),
        ('مخطط', 5, 24, 168, '#3B82F6', false)
    $sql$, v_schema_name);
    
    EXECUTE format('SELECT id FROM %I.ticket_priorities WHERE level = 1', v_schema_name) INTO v_critical_id;
    EXECUTE format('SELECT id FROM %I.ticket_priorities WHERE level = 2', v_schema_name) INTO v_high_id;
    EXECUTE format('SELECT id FROM %I.ticket_priorities WHERE level = 3', v_schema_name) INTO v_medium_id;
    EXECUTE format('SELECT id FROM %I.ticket_priorities WHERE level = 4', v_schema_name) INTO v_low_id;
    EXECUTE format('SELECT id FROM %I.ticket_priorities WHERE level = 5', v_schema_name) INTO v_planned_id;
    
    -- إدراج الفرق
    EXECUTE format($sql$
        INSERT INTO %I.teams (name, description, is_active, settings) VALUES
        ('الدعم الفني', 'دعم العملاء والمستخدمين النهائيين واستكشاف الأخطاء', true, 
            '{"auto_assign": true, "distribution_method": "round_robin", "max_tickets_per_agent": 15}'::jsonb),
        ('فريق التطوير', 'تطوير البرمجيات وإصلاح الأخطاء والتحسينات', true,
            '{"auto_assign": true, "distribution_method": "least_busy", "max_tickets_per_agent": 8}'::jsonb),
        ('البنية التحتية', 'الخوادم والشبكات والبنية السحابية', true,
            '{"auto_assign": true, "distribution_method": "round_robin", "max_tickets_per_agent": 10}'::jsonb),
        ('أمن المعلومات', 'الأمان السيبراني والحماية والامتثال', true,
            '{"auto_assign": true, "distribution_method": "round_robin", "max_tickets_per_agent": 8}'::jsonb),
        ('إدارة المنتج', 'طلبات الميزات وخارطة الطريق والتحسينات', true,
            '{"auto_assign": false, "distribution_method": "manual", "max_tickets_per_agent": 20}'::jsonb),
        ('المبيعات', 'استفسارات المبيعات والعروض والشراكات', true,
            '{"auto_assign": true, "distribution_method": "round_robin", "max_tickets_per_agent": 15}'::jsonb),
        ('الفوترة', 'الاشتراكات والفواتير والمدفوعات', true,
            '{"auto_assign": true, "distribution_method": "round_robin", "max_tickets_per_agent": 15}'::jsonb),
        ('الموارد البشرية', 'شؤون الموظفين والتوظيف والتدريب', true,
            '{"auto_assign": true, "distribution_method": "round_robin", "max_tickets_per_agent": 12}'::jsonb)
    $sql$, v_schema_name);
    
    EXECUTE format('SELECT id FROM %I.teams WHERE name LIKE $1', v_schema_name) INTO v_tech_support_id USING '%%الدعم الفني%%';
    EXECUTE format('SELECT id FROM %I.teams WHERE name LIKE $1', v_schema_name) INTO v_dev_id USING '%%التطوير%%';
    EXECUTE format('SELECT id FROM %I.teams WHERE name LIKE $1', v_schema_name) INTO v_infrastructure_id USING '%%البنية%%';
    EXECUTE format('SELECT id FROM %I.teams WHERE name LIKE $1', v_schema_name) INTO v_security_id USING '%%أمن%%';
    EXECUTE format('SELECT id FROM %I.teams WHERE name LIKE $1', v_schema_name) INTO v_product_id USING '%%المنتج%%';
    EXECUTE format('SELECT id FROM %I.teams WHERE name LIKE $1', v_schema_name) INTO v_sales_id USING '%%المبيعات%%';
    EXECUTE format('SELECT id FROM %I.teams WHERE name LIKE $1', v_schema_name) INTO v_billing_id USING '%%الفوترة%%';
    EXECUTE format('SELECT id FROM %I.teams WHERE name LIKE $1', v_schema_name) INTO v_hr_id USING '%%الموارد%%';
    
    -- إدراج الفئات الرئيسية
    EXECUTE format($sql$
        INSERT INTO %I.ticket_categories (name, description, icon, section_code, is_active) VALUES
        ('الدعم الفني', 'مشاكل تقنية ودعم المستخدمين', '🛠️', 'technical', true),
        ('الحساب والوصول', 'إدارة الحسابات والصلاحيات', '🔐', 'account', true),
        ('المنتج والميزات', 'طلبات الميزات والتحسينات', '💡', 'product', true),
        ('الأمان', 'مشاكل الأمان والخصوصية', '🛡️', 'security', true),
        ('البنية التحتية', 'الخوادم والشبكات والأداء', '🖥️', 'infrastructure', true),
        ('المبيعات', 'استفسارات البيع والشراكات', '💼', 'sales', true),
        ('الفوترة والاشتراكات', 'الفواتير والمدفوعات', '💳', 'billing', true),
        ('الموارد البشرية', 'شؤون الموظفين', '👥', 'hr', true)
    $sql$, v_schema_name);
    
    EXECUTE format('SELECT id FROM %I.ticket_categories WHERE section_code = $1 AND parent_id IS NULL', v_schema_name) INTO v_cat_technical USING 'technical';
    EXECUTE format('SELECT id FROM %I.ticket_categories WHERE section_code = $1 AND parent_id IS NULL', v_schema_name) INTO v_cat_account USING 'account';
    EXECUTE format('SELECT id FROM %I.ticket_categories WHERE section_code = $1 AND parent_id IS NULL', v_schema_name) INTO v_cat_product USING 'product';
    EXECUTE format('SELECT id FROM %I.ticket_categories WHERE section_code = $1 AND parent_id IS NULL', v_schema_name) INTO v_cat_security USING 'security';
    EXECUTE format('SELECT id FROM %I.ticket_categories WHERE section_code = $1 AND parent_id IS NULL', v_schema_name) INTO v_cat_infrastructure USING 'infrastructure';
    EXECUTE format('SELECT id FROM %I.ticket_categories WHERE section_code = $1 AND parent_id IS NULL', v_schema_name) INTO v_cat_sales USING 'sales';
    EXECUTE format('SELECT id FROM %I.ticket_categories WHERE section_code = $1 AND parent_id IS NULL', v_schema_name) INTO v_cat_billing USING 'billing';
    EXECUTE format('SELECT id FROM %I.ticket_categories WHERE section_code = $1 AND parent_id IS NULL', v_schema_name) INTO v_cat_hr USING 'hr';
    
    -- الفئات الفرعية للدعم الفني
    EXECUTE format($sql$
        INSERT INTO %I.ticket_categories (name, description, parent_id, default_team_id, default_priority_id, sla_response_hours, sla_resolution_hours, section_code) VALUES
        ('خطأ في التطبيق', 'أخطاء وأعطال في البرنامج', $1, $2, $3, 2, 8, 'technical'),
        ('مشكلة في الأداء', 'بطء أو تأخر في النظام', $1, $2, $3, 2, 8, 'technical'),
        ('كيفية الاستخدام', 'أسئلة عن كيفية استخدام الميزات', $1, $4, $5, 4, 24, 'technical'),
        ('مشكلة في التكامل', 'مشاكل API والتكامل مع أنظمة أخرى', $1, $6, $3, 4, 24, 'technical'),
        ('طلب تدريب', 'طلب تدريب على المنتج', $1, $4, $7, 8, 72, 'technical')
    $sql$, v_schema_name) USING v_cat_technical, v_tech_support_id, v_high_id, v_tech_support_id, v_medium_id, v_dev_id, v_low_id;
    
    -- الفئات الفرعية للحساب
    EXECUTE format($sql$
        INSERT INTO %I.ticket_categories (name, description, parent_id, default_team_id, default_priority_id, sla_response_hours, sla_resolution_hours, section_code) VALUES
        ('إعادة تعيين كلمة المرور', 'نسيان أو تغيير كلمة المرور', $1, $2, $3, 1, 4, 'account'),
        ('إنشاء حساب', 'طلب حساب جديد', $1, $2, $3, 2, 8, 'account'),
        ('صلاحيات المستخدم', 'تعديل الصلاحيات والأدوار', $1, $2, $4, 2, 8, 'account'),
        ('مشكلة تسجيل دخول', 'عدم القدرة على الدخول للنظام', $1, $2, $5, 1, 4, 'account'),
        ('إلغاء حساب', 'طلب حذف أو تعطيل حساب', $1, $2, $3, 4, 24, 'account')
    $sql$, v_schema_name) USING v_cat_account, v_tech_support_id, v_medium_id, v_medium_id, v_high_id;
    
    -- الفئات الفرعية للمنتج
    EXECUTE format($sql$
        INSERT INTO %I.ticket_categories (name, description, parent_id, default_team_id, default_priority_id, sla_response_hours, sla_resolution_hours, section_code) VALUES
        ('طلب ميزة جديدة', 'اقتراح ميزة جديدة للمنتج', $1, $2, $3, 8, 168, 'product'),
        ('تحسين موجود', 'اقتراح تحسين لميزة موجودة', $1, $2, $3, 8, 168, 'product'),
        ('ملاحظات المنتج', 'ملاحظات عامة عن المنتج', $1, $2, $3, 8, 72, 'product'),
        ('وثائق المنتج', 'طلب أو تحديث الوثائق', $1, $2, $3, 4, 48, 'product')
    $sql$, v_schema_name) USING v_cat_product, v_product_id, v_low_id;
    
    -- الفئات الفرعية للأمان
    EXECUTE format($sql$
        INSERT INTO %I.ticket_categories (name, description, parent_id, default_team_id, default_priority_id, sla_response_hours, sla_resolution_hours, section_code) VALUES
        ('حادثة أمنية', 'الإبلاغ عن اختراق أو تهديد', $1, $2, $3, 0.5, 4, 'security'),
        ('ثغرة أمنية', 'الإبلاغ عن ثغرة في النظام', $1, $2, $3, 1, 8, 'security'),
        ('طلب تدقيق', 'طلب تدقيق أمني أو امتثال', $1, $2, $4, 24, 168, 'security'),
        ('خصوصية البيانات', 'استفسارات عن الخصوصية وGDPR', $1, $2, $5, 8, 72, 'security')
    $sql$, v_schema_name) USING v_cat_security, v_security_id, v_critical_id, v_planned_id, v_medium_id;
    
    -- الفئات الفرعية للبنية التحتية
    EXECUTE format($sql$
        INSERT INTO %I.ticket_categories (name, description, parent_id, default_team_id, default_priority_id, sla_response_hours, sla_resolution_hours, section_code) VALUES
        ('انقطاع الخدمة', 'توقف النظام عن العمل', $1, $2, $3, 0.25, 2, 'infrastructure'),
        ('مشكلة شبكة', 'مشاكل الاتصال والشبكة', $1, $2, $4, 1, 4, 'infrastructure'),
        ('طلب موارد', 'طلب زيادة الموارد أو الخوادم', $1, $2, $5, 8, 72, 'infrastructure'),
        ('نسخ احتياطي', 'مشاكل أو طلبات النسخ الاحتياطي', $1, $2, $4, 4, 24, 'infrastructure')
    $sql$, v_schema_name) USING v_cat_infrastructure, v_infrastructure_id, v_critical_id, v_high_id, v_medium_id;
    
    -- الفئات الفرعية للمبيعات
    EXECUTE format($sql$
        INSERT INTO %I.ticket_categories (name, description, parent_id, default_team_id, default_priority_id, sla_response_hours, sla_resolution_hours, section_code) VALUES
        ('استفسار أسعار', 'طلب عرض أسعار', $1, $2, $3, 4, 24, 'sales'),
        ('نسخة تجريبية', 'طلب نسخة تجريبية', $1, $2, $3, 2, 8, 'sales'),
        ('ترقية الباقة', 'طلب ترقية الاشتراك', $1, $2, $4, 4, 24, 'sales'),
        ('شراكة', 'استفسار عن الشراكات', $1, $2, $3, 8, 72, 'sales')
    $sql$, v_schema_name) USING v_cat_sales, v_sales_id, v_medium_id, v_high_id;
    
    -- الفئات الفرعية للفوترة
    EXECUTE format($sql$
        INSERT INTO %I.ticket_categories (name, description, parent_id, default_team_id, default_priority_id, sla_response_hours, sla_resolution_hours, section_code) VALUES
        ('استفسار فاتورة', 'أسئلة عن الفواتير', $1, $2, $3, 4, 24, 'billing'),
        ('مشكلة دفع', 'فشل في عملية الدفع', $1, $2, $4, 2, 8, 'billing'),
        ('استرداد', 'طلب استرداد مبلغ', $1, $2, $3, 8, 72, 'billing'),
        ('تغيير طريقة الدفع', 'تحديث بيانات الدفع', $1, $2, $5, 4, 24, 'billing'),
        ('إلغاء الاشتراك', 'طلب إلغاء الاشتراك', $1, $2, $4, 4, 24, 'billing')
    $sql$, v_schema_name) USING v_cat_billing, v_billing_id, v_medium_id, v_high_id, v_low_id;
    
    -- الفئات الفرعية للموارد البشرية
    EXECUTE format($sql$
        INSERT INTO %I.ticket_categories (name, description, parent_id, default_team_id, default_priority_id, sla_response_hours, sla_resolution_hours, section_code) VALUES
        ('طلب إجازة', 'طلب إجازة أو غياب', $1, $2, $3, 8, 48, 'hr'),
        ('استفسار راتب', 'أسئلة عن الراتب والمزايا', $1, $2, $3, 8, 48, 'hr'),
        ('مشكلة موظف', 'شكوى أو مشكلة مع موظف', $1, $2, $4, 4, 24, 'hr'),
        ('طلب تدريب', 'طلب دورة تدريبية', $1, $2, $5, 8, 168, 'hr'),
        ('طلب توظيف', 'طلب فتح وظيفة جديدة', $1, $2, $5, 24, 168, 'hr')
    $sql$, v_schema_name) USING v_cat_hr, v_hr_id, v_medium_id, v_high_id, v_low_id;
    
    -- الحصول على الأعداد
    EXECUTE format('SELECT COUNT(*) FROM %I.teams', v_schema_name) INTO v_team_count;
    EXECUTE format('SELECT COUNT(*) FROM %I.ticket_priorities', v_schema_name) INTO v_priority_count;
    EXECUTE format('SELECT COUNT(*) FROM %I.ticket_categories', v_schema_name) INTO v_category_count;
    EXECUTE format('SELECT COUNT(*) FROM %I.service_catalog', v_schema_name) INTO v_service_count;
    
    -- التسجيل في tenant_templates
    DELETE FROM public.tenant_templates WHERE slug = v_template_slug;
    
    INSERT INTO public.tenant_templates (
        name, slug, schema_name, description, industry, icon,
        is_default, is_active, seed_data_tables, metadata
    ) VALUES (
        v_template_name, v_template_slug, v_schema_name, v_description, v_industry, v_icon,
        v_is_default, true,
        ARRAY['teams', 'ticket_priorities', 'ticket_categories', 'service_catalog'],
        jsonb_build_object(
            'created_at', NOW(), 'version', '1.0.0',
            'seed_data', jsonb_build_object('teams', v_team_count, 'priorities', v_priority_count, 'categories', v_category_count, 'services', v_service_count),
            'features', ARRAY['ticketing', 'sla_management', 'api_support', 'integrations'],
            'recommended_for', ARRAY['software_companies', 'it_services', 'saas', 'tech_startups']
        )
    ) RETURNING id INTO v_template_id;
    
    RAISE NOTICE 'تم إنشاء قالب التكنولوجيا بنجاح - المعرف: %', v_template_id;
END $$;
