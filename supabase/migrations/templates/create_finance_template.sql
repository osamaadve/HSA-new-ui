-- =====================================================
-- إنشاء قالب صناعة المالية
-- تاريخ الإنشاء: 2026-01-29
-- =====================================================

DO $$
DECLARE
    v_template_slug TEXT := 'finance';
    v_template_name TEXT := 'قالب دعم المالية';
    v_industry TEXT := 'finance';
    v_description TEXT := 'قالب دعم شامل للبنوك وشركات التأمين والخدمات المالية.';
    v_icon TEXT := 'landmark';
    v_is_default BOOLEAN := false;
    
    v_schema_name TEXT;
    v_template_id UUID;
    v_team_count INT;
    v_priority_count INT;
    v_category_count INT;
    clone_result JSONB;
    
    v_accounts_id UUID; v_cards_id UUID; v_loans_id UUID; v_transfers_id UUID;
    v_insurance_id UUID; v_investments_id UUID; v_fraud_id UUID; v_support_id UUID;
    v_critical_id UUID; v_high_id UUID; v_medium_id UUID; v_low_id UUID;
    v_cat_accounts UUID; v_cat_cards UUID; v_cat_loans UUID; v_cat_transfers UUID;
    v_cat_insurance UUID; v_cat_investments UUID; v_cat_fraud UUID; v_cat_general UUID;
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
        ('حرج - احتيال', 1, 0.5, 2, '#DC2626', false),
        ('مرتفع', 2, 2, 8, '#EA580C', false),
        ('متوسط', 3, 4, 24, '#22C55E', true),
        ('منخفض', 4, 8, 48, '#6B7280', false)
    $sql$, v_schema_name);
    
    EXECUTE format('SELECT id FROM %I.ticket_priorities WHERE level = 1', v_schema_name) INTO v_critical_id;
    EXECUTE format('SELECT id FROM %I.ticket_priorities WHERE level = 2', v_schema_name) INTO v_high_id;
    EXECUTE format('SELECT id FROM %I.ticket_priorities WHERE level = 3', v_schema_name) INTO v_medium_id;
    EXECUTE format('SELECT id FROM %I.ticket_priorities WHERE level = 4', v_schema_name) INTO v_low_id;
    
    EXECUTE format($sql$
        INSERT INTO %I.teams (name, description, is_active, settings) VALUES
        ('الحسابات', 'إدارة الحسابات المصرفية', true, '{"auto_assign": true, "distribution_method": "round_robin", "max_tickets_per_agent": 15}'::jsonb),
        ('البطاقات', 'بطاقات الائتمان والخصم', true, '{"auto_assign": true, "distribution_method": "round_robin", "max_tickets_per_agent": 20}'::jsonb),
        ('القروض والتمويل', 'القروض والتمويل', true, '{"auto_assign": true, "distribution_method": "round_robin", "max_tickets_per_agent": 10}'::jsonb),
        ('التحويلات', 'التحويلات المالية', true, '{"auto_assign": true, "distribution_method": "round_robin", "max_tickets_per_agent": 25}'::jsonb),
        ('التأمين', 'خدمات التأمين', true, '{"auto_assign": true, "distribution_method": "round_robin", "max_tickets_per_agent": 15}'::jsonb),
        ('الاستثمار', 'خدمات الاستثمار', true, '{"auto_assign": true, "distribution_method": "round_robin", "max_tickets_per_agent": 10}'::jsonb),
        ('مكافحة الاحتيال', 'رصد ومكافحة الاحتيال', true, '{"auto_assign": true, "distribution_method": "round_robin", "max_tickets_per_agent": 8}'::jsonb),
        ('الدعم العام', 'الاستفسارات العامة', true, '{"auto_assign": true, "distribution_method": "round_robin", "max_tickets_per_agent": 20}'::jsonb)
    $sql$, v_schema_name);
    
    EXECUTE format('SELECT id FROM %I.teams WHERE name = $1', v_schema_name) INTO v_accounts_id USING 'الحسابات';
    EXECUTE format('SELECT id FROM %I.teams WHERE name = $1', v_schema_name) INTO v_cards_id USING 'البطاقات';
    EXECUTE format('SELECT id FROM %I.teams WHERE name LIKE $1', v_schema_name) INTO v_loans_id USING '%%القروض%%';
    EXECUTE format('SELECT id FROM %I.teams WHERE name = $1', v_schema_name) INTO v_transfers_id USING 'التحويلات';
    EXECUTE format('SELECT id FROM %I.teams WHERE name = $1', v_schema_name) INTO v_insurance_id USING 'التأمين';
    EXECUTE format('SELECT id FROM %I.teams WHERE name = $1', v_schema_name) INTO v_investments_id USING 'الاستثمار';
    EXECUTE format('SELECT id FROM %I.teams WHERE name LIKE $1', v_schema_name) INTO v_fraud_id USING '%%الاحتيال%%';
    EXECUTE format('SELECT id FROM %I.teams WHERE name LIKE $1', v_schema_name) INTO v_support_id USING '%%العام%%';
    
    EXECUTE format($sql$
        INSERT INTO %I.ticket_categories (name, description, icon, section_code, is_active) VALUES
        ('الحسابات', 'إدارة الحسابات', '🏦', 'accounts', true),
        ('البطاقات', 'بطاقات الائتمان والخصم', '💳', 'cards', true),
        ('القروض والتمويل', 'التمويل والقروض', '💰', 'loans', true),
        ('التحويلات', 'التحويلات المالية', '🔄', 'transfers', true),
        ('التأمين', 'خدمات التأمين', '🛡️', 'insurance', true),
        ('الاستثمار', 'الاستثمار والادخار', '📈', 'investments', true),
        ('الاحتيال والأمان', 'الأمان والاحتيال', '🚨', 'fraud', true),
        ('عام', 'استفسارات عامة', '❓', 'general', true)
    $sql$, v_schema_name);
    
    EXECUTE format('SELECT id FROM %I.ticket_categories WHERE section_code = $1', v_schema_name) INTO v_cat_accounts USING 'accounts';
    EXECUTE format('SELECT id FROM %I.ticket_categories WHERE section_code = $1', v_schema_name) INTO v_cat_cards USING 'cards';
    EXECUTE format('SELECT id FROM %I.ticket_categories WHERE section_code = $1', v_schema_name) INTO v_cat_loans USING 'loans';
    EXECUTE format('SELECT id FROM %I.ticket_categories WHERE section_code = $1', v_schema_name) INTO v_cat_transfers USING 'transfers';
    EXECUTE format('SELECT id FROM %I.ticket_categories WHERE section_code = $1', v_schema_name) INTO v_cat_insurance USING 'insurance';
    EXECUTE format('SELECT id FROM %I.ticket_categories WHERE section_code = $1', v_schema_name) INTO v_cat_investments USING 'investments';
    EXECUTE format('SELECT id FROM %I.ticket_categories WHERE section_code = $1', v_schema_name) INTO v_cat_fraud USING 'fraud';
    EXECUTE format('SELECT id FROM %I.ticket_categories WHERE section_code = $1', v_schema_name) INTO v_cat_general USING 'general';
    
    -- فئات فرعية للحسابات
    EXECUTE format($sql$
        INSERT INTO %I.ticket_categories (name, description, parent_id, default_team_id, default_priority_id, sla_response_hours, sla_resolution_hours, section_code) VALUES
        ('فتح حساب', 'طلب فتح حساب جديد', $1, $2, $3, 4, 24, 'accounts'),
        ('إغلاق حساب', 'طلب إغلاق حساب', $1, $2, $3, 4, 48, 'accounts'),
        ('كشف حساب', 'طلب كشف حساب', $1, $2, $4, 4, 24, 'accounts'),
        ('تحديث البيانات', 'تحديث بيانات الحساب', $1, $2, $3, 2, 8, 'accounts'),
        ('مشكلة في الحساب', 'مشكلة تقنية', $1, $2, $5, 2, 8, 'accounts')
    $sql$, v_schema_name) USING v_cat_accounts, v_accounts_id, v_medium_id, v_low_id, v_high_id;
    
    -- فئات فرعية للبطاقات
    EXECUTE format($sql$
        INSERT INTO %I.ticket_categories (name, description, parent_id, default_team_id, default_priority_id, sla_response_hours, sla_resolution_hours, section_code) VALUES
        ('طلب بطاقة جديدة', 'إصدار بطاقة جديدة', $1, $2, $3, 4, 72, 'cards'),
        ('بطاقة مفقودة', 'الإبلاغ عن فقدان البطاقة', $1, $2, $4, 0.5, 2, 'cards'),
        ('تفعيل بطاقة', 'تفعيل بطاقة جديدة', $1, $2, $3, 2, 8, 'cards'),
        ('زيادة الحد', 'طلب زيادة الحد الائتماني', $1, $2, $5, 8, 72, 'cards'),
        ('رفض معاملة', 'معاملة مرفوضة', $1, $2, $4, 2, 8, 'cards')
    $sql$, v_schema_name) USING v_cat_cards, v_cards_id, v_medium_id, v_critical_id, v_low_id, v_high_id;
    
    -- فئات فرعية للقروض
    EXECUTE format($sql$
        INSERT INTO %I.ticket_categories (name, description, parent_id, default_team_id, default_priority_id, sla_response_hours, sla_resolution_hours, section_code) VALUES
        ('طلب قرض', 'التقديم على قرض', $1, $2, $3, 8, 72, 'loans'),
        ('حالة الطلب', 'متابعة طلب القرض', $1, $2, $4, 4, 24, 'loans'),
        ('جدولة السداد', 'إعادة جدولة الأقساط', $1, $2, $3, 8, 48, 'loans'),
        ('سداد مبكر', 'طلب سداد مبكر', $1, $2, $4, 8, 48, 'loans')
    $sql$, v_schema_name) USING v_cat_loans, v_loans_id, v_medium_id, v_low_id;
    
    -- فئات فرعية للتحويلات
    EXECUTE format($sql$
        INSERT INTO %I.ticket_categories (name, description, parent_id, default_team_id, default_priority_id, sla_response_hours, sla_resolution_hours, section_code) VALUES
        ('تحويل محلي', 'تحويل داخل البنك', $1, $2, $3, 2, 8, 'transfers'),
        ('تحويل دولي', 'تحويل خارجي', $1, $2, $3, 4, 24, 'transfers'),
        ('تحويل متأخر', 'التحويل لم يصل', $1, $2, $4, 2, 8, 'transfers'),
        ('إلغاء تحويل', 'طلب إلغاء تحويل', $1, $2, $4, 1, 4, 'transfers')
    $sql$, v_schema_name) USING v_cat_transfers, v_transfers_id, v_medium_id, v_high_id;
    
    -- فئات فرعية للتأمين
    EXECUTE format($sql$
        INSERT INTO %I.ticket_categories (name, description, parent_id, default_team_id, default_priority_id, sla_response_hours, sla_resolution_hours, section_code) VALUES
        ('طلب بوليصة', 'التقديم على تأمين', $1, $2, $3, 8, 72, 'insurance'),
        ('تجديد بوليصة', 'تجديد التأمين', $1, $2, $3, 8, 72, 'insurance'),
        ('طلب تعويض', 'تقديم مطالبة', $1, $2, $4, 4, 24, 'insurance'),
        ('حالة المطالبة', 'متابعة المطالبة', $1, $2, $3, 4, 24, 'insurance')
    $sql$, v_schema_name) USING v_cat_insurance, v_insurance_id, v_medium_id, v_high_id;
    
    -- فئات فرعية للاستثمار
    EXECUTE format($sql$
        INSERT INTO %I.ticket_categories (name, description, parent_id, default_team_id, default_priority_id, sla_response_hours, sla_resolution_hours, section_code) VALUES
        ('فتح محفظة', 'فتح حساب استثماري', $1, $2, $3, 8, 72, 'investments'),
        ('أمر شراء/بيع', 'استفسار عن أمر', $1, $2, $4, 2, 8, 'investments'),
        ('أداء المحفظة', 'استفسار عن الأداء', $1, $2, $5, 8, 48, 'investments')
    $sql$, v_schema_name) USING v_cat_investments, v_investments_id, v_medium_id, v_high_id, v_low_id;
    
    -- فئات فرعية للاحتيال
    EXECUTE format($sql$
        INSERT INTO %I.ticket_categories (name, description, parent_id, default_team_id, default_priority_id, sla_response_hours, sla_resolution_hours, section_code) VALUES
        ('معاملة مشبوهة', 'الإبلاغ عن عملية مشبوهة', $1, $2, $3, 0.5, 2, 'fraud'),
        ('سرقة بطاقة', 'سرقة أو استخدام غير مصرح', $1, $2, $3, 0.5, 2, 'fraud'),
        ('تصيد احتيالي', 'الإبلاغ عن محاولة تصيد', $1, $2, $4, 1, 4, 'fraud'),
        ('حساب مخترق', 'اختراق الحساب', $1, $2, $3, 0.5, 2, 'fraud')
    $sql$, v_schema_name) USING v_cat_fraud, v_fraud_id, v_critical_id, v_high_id;
    
    -- فئات فرعية عامة
    EXECUTE format($sql$
        INSERT INTO %I.ticket_categories (name, description, parent_id, default_team_id, default_priority_id, sla_response_hours, sla_resolution_hours, section_code) VALUES
        ('مواقع الفروع', 'استفسار عن الفروع', $1, $2, $3, 4, 24, 'general'),
        ('أسعار العملات', 'استفسار عن الأسعار', $1, $2, $4, 2, 8, 'general'),
        ('شكوى', 'تقديم شكوى', $1, $2, $5, 4, 24, 'general'),
        ('اقتراح', 'اقتراح أو ملاحظة', $1, $2, $4, 8, 72, 'general')
    $sql$, v_schema_name) USING v_cat_general, v_support_id, v_medium_id, v_low_id, v_high_id;
    
    EXECUTE format('SELECT COUNT(*) FROM %I.teams', v_schema_name) INTO v_team_count;
    EXECUTE format('SELECT COUNT(*) FROM %I.ticket_priorities', v_schema_name) INTO v_priority_count;
    EXECUTE format('SELECT COUNT(*) FROM %I.ticket_categories', v_schema_name) INTO v_category_count;
    
    DELETE FROM public.tenant_templates WHERE slug = v_template_slug;
    
    INSERT INTO public.tenant_templates (name, slug, schema_name, description, industry, icon, is_default, is_active, seed_data_tables, metadata)
    VALUES (v_template_name, v_template_slug, v_schema_name, v_description, v_industry, v_icon, v_is_default, true,
        ARRAY['teams', 'ticket_priorities', 'ticket_categories'],
        jsonb_build_object('created_at', NOW(), 'version', '1.0.0',
            'seed_data', jsonb_build_object('teams', v_team_count, 'priorities', v_priority_count, 'categories', v_category_count),
            'recommended_for', ARRAY['banks', 'insurance', 'finance_companies']
        )) RETURNING id INTO v_template_id;
    
    RAISE NOTICE 'تم إنشاء قالب المالية - المعرف: %', v_template_id;
END $$;
