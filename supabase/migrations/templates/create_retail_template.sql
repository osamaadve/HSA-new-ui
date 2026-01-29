-- =====================================================
-- إنشاء قالب صناعة التجزئة
-- تاريخ الإنشاء: 2026-01-29
-- =====================================================

DO $$
DECLARE
    v_template_slug TEXT := 'retail';
    v_template_name TEXT := 'قالب دعم التجزئة';
    v_industry TEXT := 'retail';
    v_description TEXT := 'قالب دعم شامل للمتاجر والتجارة الإلكترونية.';
    v_icon TEXT := 'shopping-cart';
    v_is_default BOOLEAN := false;
    
    v_schema_name TEXT;
    v_template_id UUID;
    v_team_count INT;
    v_priority_count INT;
    v_category_count INT;
    clone_result JSONB;
    
    v_customer_id UUID; v_orders_id UUID; v_returns_id UUID; v_shipping_id UUID;
    v_products_id UUID; v_payments_id UUID; v_store_id UUID; v_tech_id UUID;
    v_urgent_id UUID; v_high_id UUID; v_medium_id UUID; v_low_id UUID;
    v_cat_orders UUID; v_cat_returns UUID; v_cat_shipping UUID; v_cat_products UUID;
    v_cat_payments UUID; v_cat_account UUID; v_cat_store UUID; v_cat_tech UUID;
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
        ('عاجل', 1, 1, 4, '#DC2626', false),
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
        ('خدمة العملاء', 'دعم العملاء والاستفسارات', true, '{"auto_assign": true, "distribution_method": "round_robin", "max_tickets_per_agent": 20}'::jsonb),
        ('الطلبات', 'إدارة الطلبات والتتبع', true, '{"auto_assign": true, "distribution_method": "round_robin", "max_tickets_per_agent": 25}'::jsonb),
        ('المرتجعات', 'الإرجاع والاستبدال', true, '{"auto_assign": true, "distribution_method": "round_robin", "max_tickets_per_agent": 15}'::jsonb),
        ('الشحن', 'التوصيل والشحن', true, '{"auto_assign": true, "distribution_method": "round_robin", "max_tickets_per_agent": 20}'::jsonb),
        ('المنتجات', 'استفسارات المنتجات', true, '{"auto_assign": true, "distribution_method": "round_robin", "max_tickets_per_agent": 15}'::jsonb),
        ('المدفوعات', 'الفواتير والمدفوعات', true, '{"auto_assign": true, "distribution_method": "round_robin", "max_tickets_per_agent": 15}'::jsonb),
        ('المتاجر', 'دعم الفروع', true, '{"auto_assign": true, "distribution_method": "round_robin", "max_tickets_per_agent": 10}'::jsonb),
        ('الدعم التقني', 'الموقع والتطبيق', true, '{"auto_assign": true, "distribution_method": "round_robin", "max_tickets_per_agent": 12}'::jsonb)
    $sql$, v_schema_name);
    
    EXECUTE format('SELECT id FROM %I.teams WHERE name LIKE $1', v_schema_name) INTO v_customer_id USING '%%العملاء%%';
    EXECUTE format('SELECT id FROM %I.teams WHERE name LIKE $1', v_schema_name) INTO v_orders_id USING '%%الطلبات%%';
    EXECUTE format('SELECT id FROM %I.teams WHERE name LIKE $1', v_schema_name) INTO v_returns_id USING '%%المرتجعات%%';
    EXECUTE format('SELECT id FROM %I.teams WHERE name LIKE $1', v_schema_name) INTO v_shipping_id USING '%%الشحن%%';
    EXECUTE format('SELECT id FROM %I.teams WHERE name LIKE $1', v_schema_name) INTO v_products_id USING '%%المنتجات%%';
    EXECUTE format('SELECT id FROM %I.teams WHERE name LIKE $1', v_schema_name) INTO v_payments_id USING '%%المدفوعات%%';
    EXECUTE format('SELECT id FROM %I.teams WHERE name LIKE $1', v_schema_name) INTO v_store_id USING '%%المتاجر%%';
    EXECUTE format('SELECT id FROM %I.teams WHERE name LIKE $1', v_schema_name) INTO v_tech_id USING '%%التقني%%';
    
    EXECUTE format($sql$
        INSERT INTO %I.ticket_categories (name, description, icon, section_code, is_active) VALUES
        ('الطلبات', 'إدارة الطلبات', '📦', 'orders', true),
        ('المرتجعات', 'الإرجاع والاستبدال', '↩️', 'returns', true),
        ('الشحن والتوصيل', 'تتبع الشحنات', '🚚', 'shipping', true),
        ('المنتجات', 'استفسارات المنتجات', '🏷️', 'products', true),
        ('المدفوعات', 'الفواتير والدفع', '💳', 'payments', true),
        ('الحساب', 'إدارة الحساب', '👤', 'account', true),
        ('الفروع', 'المتاجر والفروع', '🏪', 'store', true),
        ('الموقع والتطبيق', 'الدعم التقني', '📱', 'tech', true)
    $sql$, v_schema_name);
    
    EXECUTE format('SELECT id FROM %I.ticket_categories WHERE section_code = $1', v_schema_name) INTO v_cat_orders USING 'orders';
    EXECUTE format('SELECT id FROM %I.ticket_categories WHERE section_code = $1', v_schema_name) INTO v_cat_returns USING 'returns';
    EXECUTE format('SELECT id FROM %I.ticket_categories WHERE section_code = $1', v_schema_name) INTO v_cat_shipping USING 'shipping';
    EXECUTE format('SELECT id FROM %I.ticket_categories WHERE section_code = $1', v_schema_name) INTO v_cat_products USING 'products';
    EXECUTE format('SELECT id FROM %I.ticket_categories WHERE section_code = $1', v_schema_name) INTO v_cat_payments USING 'payments';
    EXECUTE format('SELECT id FROM %I.ticket_categories WHERE section_code = $1', v_schema_name) INTO v_cat_account USING 'account';
    EXECUTE format('SELECT id FROM %I.ticket_categories WHERE section_code = $1', v_schema_name) INTO v_cat_store USING 'store';
    EXECUTE format('SELECT id FROM %I.ticket_categories WHERE section_code = $1', v_schema_name) INTO v_cat_tech USING 'tech';
    
    -- فئات فرعية للطلبات
    EXECUTE format($sql$
        INSERT INTO %I.ticket_categories (name, description, parent_id, default_team_id, default_priority_id, sla_response_hours, sla_resolution_hours, section_code) VALUES
        ('حالة الطلب', 'استفسار عن حالة الطلب', $1, $2, $3, 2, 8, 'orders'),
        ('تعديل الطلب', 'تغيير في الطلب', $1, $2, $4, 4, 24, 'orders'),
        ('إلغاء الطلب', 'طلب إلغاء', $1, $2, $4, 2, 8, 'orders'),
        ('طلب مفقود', 'الطلب لم يصل', $1, $2, $5, 1, 4, 'orders')
    $sql$, v_schema_name) USING v_cat_orders, v_orders_id, v_medium_id, v_high_id, v_urgent_id;
    
    -- فئات فرعية للمرتجعات
    EXECUTE format($sql$
        INSERT INTO %I.ticket_categories (name, description, parent_id, default_team_id, default_priority_id, sla_response_hours, sla_resolution_hours, section_code) VALUES
        ('طلب إرجاع', 'إرجاع منتج', $1, $2, $3, 4, 24, 'returns'),
        ('طلب استبدال', 'استبدال منتج', $1, $2, $3, 4, 24, 'returns'),
        ('حالة الإرجاع', 'متابعة الإرجاع', $1, $2, $4, 4, 24, 'returns'),
        ('منتج تالف', 'استلام منتج تالف', $1, $2, $5, 2, 8, 'returns')
    $sql$, v_schema_name) USING v_cat_returns, v_returns_id, v_medium_id, v_low_id, v_high_id;
    
    -- فئات فرعية للشحن
    EXECUTE format($sql$
        INSERT INTO %I.ticket_categories (name, description, parent_id, default_team_id, default_priority_id, sla_response_hours, sla_resolution_hours, section_code) VALUES
        ('تتبع الشحنة', 'أين شحنتي', $1, $2, $3, 2, 8, 'shipping'),
        ('تأخر التوصيل', 'الشحنة متأخرة', $1, $2, $4, 2, 8, 'shipping'),
        ('تغيير العنوان', 'تحديث عنوان التوصيل', $1, $2, $4, 2, 8, 'shipping'),
        ('شحنة خاطئة', 'استلام منتج خاطئ', $1, $2, $5, 2, 8, 'shipping')
    $sql$, v_schema_name) USING v_cat_shipping, v_shipping_id, v_medium_id, v_high_id, v_urgent_id;
    
    -- فئات فرعية للمنتجات
    EXECUTE format($sql$
        INSERT INTO %I.ticket_categories (name, description, parent_id, default_team_id, default_priority_id, sla_response_hours, sla_resolution_hours, section_code) VALUES
        ('استفسار عن منتج', 'أسئلة عن المنتجات', $1, $2, $3, 4, 24, 'products'),
        ('توفر المنتج', 'هل المنتج متوفر', $1, $2, $4, 4, 24, 'products'),
        ('مقارنة منتجات', 'المساعدة في الاختيار', $1, $2, $4, 4, 24, 'products'),
        ('منتج معيب', 'مشكلة في جودة المنتج', $1, $2, $5, 4, 24, 'products')
    $sql$, v_schema_name) USING v_cat_products, v_products_id, v_medium_id, v_low_id, v_high_id;
    
    -- فئات فرعية للمدفوعات
    EXECUTE format($sql$
        INSERT INTO %I.ticket_categories (name, description, parent_id, default_team_id, default_priority_id, sla_response_hours, sla_resolution_hours, section_code) VALUES
        ('فشل الدفع', 'مشكلة في عملية الدفع', $1, $2, $3, 2, 8, 'payments'),
        ('استفسار فاتورة', 'أسئلة عن الفاتورة', $1, $2, $4, 4, 24, 'payments'),
        ('استرداد', 'طلب استرداد مبلغ', $1, $2, $3, 8, 48, 'payments'),
        ('قسيمة خصم', 'مشكلة في كود الخصم', $1, $2, $4, 2, 8, 'payments')
    $sql$, v_schema_name) USING v_cat_payments, v_payments_id, v_high_id, v_medium_id, v_low_id;
    
    -- فئات فرعية للحساب
    EXECUTE format($sql$
        INSERT INTO %I.ticket_categories (name, description, parent_id, default_team_id, default_priority_id, sla_response_hours, sla_resolution_hours, section_code) VALUES
        ('مشكلة تسجيل دخول', 'لا أستطيع الدخول', $1, $2, $3, 2, 8, 'account'),
        ('تحديث البيانات', 'تغيير بيانات الحساب', $1, $2, $4, 4, 24, 'account'),
        ('حذف الحساب', 'طلب حذف الحساب', $1, $2, $4, 8, 48, 'account'),
        ('برنامج الولاء', 'استفسار عن النقاط', $1, $2, $4, 4, 24, 'account')
    $sql$, v_schema_name) USING v_cat_account, v_customer_id, v_high_id, v_medium_id, v_low_id;
    
    -- فئات فرعية للفروع
    EXECUTE format($sql$
        INSERT INTO %I.ticket_categories (name, description, parent_id, default_team_id, default_priority_id, sla_response_hours, sla_resolution_hours, section_code) VALUES
        ('مواعيد الفرع', 'ساعات العمل', $1, $2, $3, 2, 8, 'store'),
        ('شكوى فرع', 'شكوى عن فرع', $1, $2, $4, 4, 24, 'store'),
        ('استلام من الفرع', 'الاستلام من المتجر', $1, $2, $3, 2, 8, 'store')
    $sql$, v_schema_name) USING v_cat_store, v_store_id, v_medium_id, v_high_id;
    
    -- فئات فرعية للدعم التقني
    EXECUTE format($sql$
        INSERT INTO %I.ticket_categories (name, description, parent_id, default_team_id, default_priority_id, sla_response_hours, sla_resolution_hours, section_code) VALUES
        ('مشكلة في الموقع', 'الموقع لا يعمل', $1, $2, $3, 2, 8, 'tech'),
        ('مشكلة في التطبيق', 'خلل في التطبيق', $1, $2, $3, 2, 8, 'tech'),
        ('مشكلة في الدفع', 'صفحة الدفع لا تعمل', $1, $2, $4, 1, 4, 'tech')
    $sql$, v_schema_name) USING v_cat_tech, v_tech_id, v_high_id, v_urgent_id;
    
    EXECUTE format('SELECT COUNT(*) FROM %I.teams', v_schema_name) INTO v_team_count;
    EXECUTE format('SELECT COUNT(*) FROM %I.ticket_priorities', v_schema_name) INTO v_priority_count;
    EXECUTE format('SELECT COUNT(*) FROM %I.ticket_categories', v_schema_name) INTO v_category_count;
    
    DELETE FROM public.tenant_templates WHERE slug = v_template_slug;
    
    INSERT INTO public.tenant_templates (name, slug, schema_name, description, industry, icon, is_default, is_active, seed_data_tables, metadata)
    VALUES (v_template_name, v_template_slug, v_schema_name, v_description, v_industry, v_icon, v_is_default, true,
        ARRAY['teams', 'ticket_priorities', 'ticket_categories'],
        jsonb_build_object('created_at', NOW(), 'version', '1.0.0',
            'seed_data', jsonb_build_object('teams', v_team_count, 'priorities', v_priority_count, 'categories', v_category_count),
            'recommended_for', ARRAY['stores', 'ecommerce', 'retail_chains']
        )) RETURNING id INTO v_template_id;
    
    RAISE NOTICE 'تم إنشاء قالب التجزئة - المعرف: %', v_template_id;
END $$;
