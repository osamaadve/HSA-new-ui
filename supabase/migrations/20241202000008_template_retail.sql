-- =====================================================
-- RETAIL TEMPLATE SCHEMA
-- مخطط قالب التجزئة والتجارة الإلكترونية
-- =====================================================
-- Creates a retail-specific template for stores,
-- e-commerce, and retail businesses.
-- ينشئ قالباً خاصاً بالتجزئة للمتاجر والتجارة الإلكترونية وأعمال التجزئة.
-- =====================================================

CREATE SCHEMA IF NOT EXISTS template_retail;

COMMENT ON SCHEMA template_retail IS 'مخطط قالب التجزئة مع بيانات تلقيم لدعم التجارة الإلكترونية والمتاجر';

-- =====================================================
-- TABLES (Same structure as base template)
-- الجداول (نفس هيكل القالب الأساسي)
-- =====================================================

-- TEAMS TABLE (جدول الفِرَق)
CREATE TABLE template_retail.teams (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(255) NOT NULL,
    description TEXT,
    settings JSONB DEFAULT '{
        "distribution_method": "round_robin",
        "max_tickets_per_agent": 20,
        "auto_assign": true
    }' NOT NULL,
    is_active BOOLEAN DEFAULT true NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

-- USERS TABLE (جدول المستخدمين)
CREATE TABLE template_retail.users (
    id UUID PRIMARY KEY,
    email VARCHAR(255) NOT NULL UNIQUE,
    full_name VARCHAR(255) NOT NULL,
    role VARCHAR(50) NOT NULL DEFAULT 'customer' CHECK (role IN ('support_manager', 'support_agent', 'customer')),
    team_id UUID REFERENCES template_retail.teams(id),
    avatar_url TEXT,
    phone VARCHAR(50),
    is_active BOOLEAN DEFAULT true NOT NULL,
    settings JSONB DEFAULT '{}' NOT NULL,
    last_login_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

-- TICKET PRIORITIES TABLE (جدول أولويات التذاكر)
CREATE TABLE template_retail.ticket_priorities (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(100) NOT NULL,
    level INTEGER NOT NULL UNIQUE,
    color VARCHAR(7) NOT NULL DEFAULT '#6b7280',
    response_time_hours INTEGER NOT NULL DEFAULT 24,
    is_default BOOLEAN DEFAULT false NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

-- TICKET CATEGORIES TABLE (جدول فئات التذاكر)
CREATE TABLE template_retail.ticket_categories (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(100) NOT NULL,
    description TEXT,
    parent_id UUID REFERENCES template_retail.ticket_categories(id),
    is_active BOOLEAN DEFAULT true NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

-- TICKETS TABLE (جدول التذاكر)
CREATE TABLE template_retail.tickets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    ticket_number SERIAL,
    subject VARCHAR(500) NOT NULL,
    description TEXT,
    status VARCHAR(50) NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_progress', 'pending', 'resolved', 'closed')),
    priority_id UUID REFERENCES template_retail.ticket_priorities(id),
    category_id UUID REFERENCES template_retail.ticket_categories(id),
    assigned_to UUID REFERENCES template_retail.users(id),
    created_by UUID NOT NULL REFERENCES template_retail.users(id),
    team_id UUID REFERENCES template_retail.teams(id),
    due_date TIMESTAMPTZ,
    resolved_at TIMESTAMPTZ,
    closed_at TIMESTAMPTZ,
    tags TEXT[] DEFAULT '{}',
    metadata JSONB DEFAULT '{}' NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

-- TICKET MESSAGES TABLE (جدول رسائل التذاكر)
CREATE TABLE template_retail.ticket_messages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    ticket_id UUID NOT NULL REFERENCES template_retail.tickets(id) ON DELETE CASCADE,
    sender_id UUID NOT NULL REFERENCES template_retail.users(id),
    content TEXT NOT NULL,
    is_internal BOOLEAN DEFAULT false NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

-- ATTACHMENTS TABLE (جدول المرفقات)
CREATE TABLE template_retail.attachments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    ticket_id UUID REFERENCES template_retail.tickets(id) ON DELETE CASCADE,
    message_id UUID REFERENCES template_retail.ticket_messages(id) ON DELETE CASCADE,
    file_name VARCHAR(255) NOT NULL,
    file_size INTEGER NOT NULL,
    file_type VARCHAR(100) NOT NULL,
    storage_path TEXT NOT NULL,
    uploaded_by UUID NOT NULL REFERENCES template_retail.users(id),
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

-- =====================================================
-- SEED DATA - RETAIL SPECIFIC
-- بيانات التلقيم - خاصة بالتجزئة
-- =====================================================

-- Teams for Retail (فِرق التجزئة)
INSERT INTO template_retail.teams (id, name, description, settings) VALUES
    ('b2000000-0000-0000-0000-000000000001'::UUID, 'خدمة العملاء العامة', 'الاستفسارات والدعم العام للعملاء', '{"distribution_method": "round_robin", "max_tickets_per_agent": 30, "auto_assign": true}'),
    ('b2000000-0000-0000-0000-000000000002'::UUID, 'دعم الطلبات', 'تتبع الطلبات وتغييرها وإلغائها', '{"distribution_method": "load_balanced", "max_tickets_per_agent": 25, "auto_assign": true}'),
    ('b2000000-0000-0000-0000-000000000003'::UUID, 'الإرجاع واسترداد الأموال', 'معالجة طلبات الإرجاع واسترداد الأموال', '{"distribution_method": "round_robin", "max_tickets_per_agent": 20, "auto_assign": true}'),
    ('b2000000-0000-0000-0000-000000000004'::UUID, 'دعم المنتجات', 'أسئلة حول المنتجات واستكشاف الأخطاء وإصلاحها', '{"distribution_method": "skill_based", "max_tickets_per_agent": 20, "auto_assign": true}'),
    ('b2000000-0000-0000-0000-000000000005'::UUID, 'فريق الفواتير والدفع', 'مشاكل الدفع والاستفسارات المتعلقة بالفواتير', '{"distribution_method": "round_robin", "max_tickets_per_agent": 20, "auto_assign": true}'),
    ('b2000000-0000-0000-0000-000000000006'::UUID, 'برنامج الولاء', 'دعم نقاط المكافآت والعضوية', '{"distribution_method": "round_robin", "max_tickets_per_agent": 25, "auto_assign": true}'),
    ('b2000000-0000-0000-0000-000000000007'::UUID, 'دعم المتجر', 'الاستلام داخل المتجر والاستفسارات عن الموقع', '{"distribution_method": "manual", "max_tickets_per_agent": 15, "auto_assign": false}'),
    ('b2000000-0000-0000-0000-000000000008'::UUID, 'عملاء VIP', 'دعم مخصص للعملاء المميزين', '{"distribution_method": "priority", "max_tickets_per_agent": 10, "auto_assign": true}');

-- Priorities for Retail (أولويات التجزئة)
INSERT INTO template_retail.ticket_priorities (id, name, level, color, response_time_hours, is_default) VALUES
    ('b2000000-0000-0000-0000-000000000101'::UUID, 'عاجل VIP', 1, '#dc2626', 1, false),
    ('b2000000-0000-0000-0000-000000000102'::UUID, 'مرتفع', 2, '#ea580c', 4, false),
    ('b2000000-0000-0000-0000-000000000103'::UUID, 'قياسي', 3, '#3b82f6', 12, true),
    ('b2000000-0000-0000-0000-000000000104'::UUID, 'عادي', 4, '#22c55e', 24, false),
    ('b2000000-0000-0000-0000-000000000105'::UUID, 'منخفض', 5, '#6b7280', 48, false);

-- Categories for Retail (فئات التجزئة)
INSERT INTO template_retail.ticket_categories (id, name, description, parent_id) VALUES
    -- Orders (الطلبات)
    ('b2000000-0000-0000-0000-000000000201'::UUID, 'الطلبات', 'الاستفسارات المتعلقة بالطلبات', NULL),
    ('b2000000-0000-0000-0000-000000000202'::UUID, 'حالة الطلب', 'أين طلبي؟', 'b2000000-0000-0000-0000-000000000201'::UUID),
    ('b2000000-0000-0000-0000-000000000203'::UUID, 'تعديل الطلب', 'تغيير أو إلغاء الطلب', 'b2000000-0000-0000-0000-000000000201'::UUID),
    ('b2000000-0000-0000-0000-000000000204'::UUID, 'عناصر مفقودة', 'عناصر مفقودة من الطلب', 'b2000000-0000-0000-0000-000000000201'::UUID),
    ('b2000000-0000-0000-0000-000000000205'::UUID, 'منتج خاطئ', 'تم استلام منتج غير صحيح', 'b2000000-0000-0000-0000-000000000201'::UUID),
    -- Shipping (الشحن)
    ('b2000000-0000-0000-0000-000000000210'::UUID, 'الشحن والتوصيل', 'مشاكل التسليم والشحن', NULL),
    ('b2000000-0000-0000-0000-000000000211'::UUID, 'مشاكل التوصيل', 'الطرود لم يتم تسليمها', 'b2000000-0000-0000-0000-000000000210'::UUID),
    ('b2000000-0000-0000-0000-000000000212'::UUID, 'طرد تالف', 'وصول المنتج تالفاً', 'b2000000-0000-0000-0000-000000000210'::UUID),
    ('b2000000-0000-0000-0000-000000000213'::UUID, 'عنوان الشحن', 'تغيير عنوان التسليم', 'b2000000-0000-0000-0000-000000000210'::UUID),
    ('b2000000-0000-0000-0000-000000000214'::UUID, 'الشحن السريع', 'طلبات التسليم المعجل', 'b2000000-0000-0000-0000-000000000210'::UUID),
    -- Returns (الإرجاع)
    ('b2000000-0000-0000-0000-000000000220'::UUID, 'الإرجاع والاستبدال', 'طلبات الإرجاع والاستبدال', NULL),
    ('b2000000-0000-0000-0000-000000000221'::UUID, 'طلب إرجاع', 'بدء عملية الإرجاع', 'b2000000-0000-0000-0000-000000000220'::UUID),
    ('b2000000-0000-0000-0000-000000000222'::UUID, 'استبدال', 'استبدال بمنتج مختلف', 'b2000000-0000-0000-0000-000000000220'::UUID),
    ('b2000000-0000-0000-0000-000000000223'::UUID, 'حالة استرداد الأموال', 'التحقق من حالة استرداد المبلغ', 'b2000000-0000-0000-0000-000000000220'::UUID),
    ('b2000000-0000-0000-0000-000000000224'::UUID, 'ملصق الإرجاع', 'طلب ملصق شحن الإرجاع', 'b2000000-0000-0000-0000-000000000220'::UUID),
    -- Payment (الدفع)
    ('b2000000-0000-0000-0000-000000000230'::UUID, 'الدفع والفواتير', 'المشاكل المتعلقة بالدفع', NULL),
    ('b2000000-0000-0000-0000-000000000231'::UUID, 'فشل الدفع', 'رفض المعاملة', 'b2000000-0000-0000-0000-000000000230'::UUID),
    ('b2000000-0000-0000-0000-000000000232'::UUID, 'رسوم مزدوجة', 'تم فرض رسوم مرتين', 'b2000000-0000-0000-0000-000000000230'::UUID),
    ('b2000000-0000-0000-0000-000000000233'::UUID, 'رمز ترويجي', 'مشاكل رمز الخصم', 'b2000000-0000-0000-0000-000000000230'::UUID),
    ('b2000000-0000-0000-0000-000000000234'::UUID, 'بطاقة الهدايا', 'رصيد بطاقة الهدايا أو استردادها', 'b2000000-0000-0000-0000-000000000230'::UUID),
    -- Product (المنتجات)
    ('b2000000-0000-0000-0000-000000000240'::UUID, 'المنتجات', 'معلومات ودعم المنتجات', NULL),
    ('b2000000-0000-0000-0000-000000000241'::UUID, 'سؤال عن المنتج', 'أسئلة حول المنتجات', 'b2000000-0000-0000-0000-000000000240'::UUID),
    ('b2000000-0000-0000-0000-000000000242'::UUID, 'استفسار عن المخزون', 'توفر المنتج', 'b2000000-0000-0000-0000-000000000240'::UUID),
    ('b2000000-0000-0000-0000-000000000243'::UUID, 'عيب في المنتج', 'الإبلاغ عن منتج معيب', 'b2000000-0000-0000-0000-000000000240'::UUID),
    ('b2000000-0000-0000-0000-000000000244'::UUID, 'الضمان', 'مطالبات الضمان', 'b2000000-0000-0000-0000-000000000240'::UUID),
    -- Account (الحساب)
    ('b2000000-0000-0000-0000-000000000250'::UUID, 'الحساب', 'الحساب والعضوية', NULL),
    ('b2000000-0000-0000-0000-000000000251'::UUID, 'مشاكل تسجيل الدخول', 'لا يمكن الوصول إلى الحساب', 'b2000000-0000-0000-0000-000000000250'::UUID),
    ('b2000000-0000-0000-0000-000000000252'::UUID, 'نقاط المكافآت', 'استفسار عن نقاط الولاء', 'b2000000-0000-0000-0000-000000000250'::UUID),
    ('b2000000-0000-0000-0000-000000000253'::UUID, 'الاشتراك', 'إدارة الاشتراكات', 'b2000000-0000-0000-0000-000000000250'::UUID),
    ('b2000000-0000-0000-0000-000000000254'::UUID, 'أمان الحساب', 'المخاوف الأمنية', 'b2000000-0000-0000-0000-000000000250'::UUID);

-- =====================================================
-- REGISTER TEMPLATE
-- تسجيل القالب
-- =====================================================

INSERT INTO public.tenant_templates (
    id, name, slug, schema_name, description, industry, icon, 
    is_default, is_active, seed_data_tables, metadata
) VALUES (
    'b2000000-0000-0000-0000-000000000100'::UUID,
    'التجزئة والتجارة الإلكترونية',
    'retail',
    'template_retail',
    'قالب دعم عملاء متكامل لمتاجر التجزئة وأعمال التجارة الإلكترونية. يشمل دعم إدارة الطلبات، والإرجاع، والفواتير، وبرنامج الولاء.',
    'retail',
    'shopping-cart',
    false,
    true,
    ARRAY['teams', 'ticket_priorities', 'ticket_categories']::TEXT[],
    jsonb_build_object(
        'version', '1.0',
        'created_by', 'system',
        'features', ARRAY['tickets', 'teams', 'categories', 'priorities', 'order_integration'],
        'target_audience', ARRAY['retail_stores', 'ecommerce', 'online_shops', 'marketplaces']
    )
) ON CONFLICT (slug) DO NOTHING;

-- Verification (التحقق)
DO $$ 
BEGIN 
    RAISE NOTICE '✅ تم إنشاء قالب التجزئة بنجاح ===';
END $$;