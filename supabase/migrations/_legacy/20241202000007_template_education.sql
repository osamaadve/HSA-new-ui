-- =====================================================
-- EDUCATION TEMPLATE SCHEMA
-- مخطط قالب التعليم
-- =====================================================
-- Creates an education-specific template for schools,
-- universities, and educational institutions.
-- ينشئ قالباً خاصاً بالتعليم للمدارس والجامعات والمؤسسات التعليمية.
-- =====================================================

CREATE SCHEMA IF NOT EXISTS template_education;

COMMENT ON SCHEMA template_education IS 'مخطط قالب التعليم مع بيانات تلقيم لدعم الشؤون الأكاديمية';

-- =====================================================
-- TABLES (Same structure as base template)
-- الجداول (نفس هيكل القالب الأساسي)
-- =====================================================

-- TEAMS TABLE (جدول الفِرَق)
CREATE TABLE template_education.teams (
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
CREATE TABLE template_education.users (
    id UUID PRIMARY KEY,
    email VARCHAR(255) NOT NULL UNIQUE,
    full_name VARCHAR(255) NOT NULL,
    role VARCHAR(50) NOT NULL DEFAULT 'customer' CHECK (role IN ('support_manager', 'support_agent', 'customer')),
    team_id UUID REFERENCES template_education.teams(id),
    avatar_url TEXT,
    phone VARCHAR(50),
    is_active BOOLEAN DEFAULT true NOT NULL,
    settings JSONB DEFAULT '{}' NOT NULL,
    last_login_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

-- TICKET PRIORITIES TABLE (جدول أولويات التذاكر)
CREATE TABLE template_education.ticket_priorities (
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
CREATE TABLE template_education.ticket_categories (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(100) NOT NULL,
    description TEXT,
    parent_id UUID REFERENCES template_education.ticket_categories(id),
    is_active BOOLEAN DEFAULT true NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

-- TICKETS TABLE (جدول التذاكر)
CREATE TABLE template_education.tickets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    ticket_number SERIAL,
    subject VARCHAR(500) NOT NULL,
    description TEXT,
    status VARCHAR(50) NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_progress', 'pending', 'resolved', 'closed')),
    priority_id UUID REFERENCES template_education.ticket_priorities(id),
    category_id UUID REFERENCES template_education.ticket_categories(id),
    assigned_to UUID REFERENCES template_education.users(id),
    created_by UUID NOT NULL REFERENCES template_education.users(id),
    team_id UUID REFERENCES template_education.teams(id),
    due_date TIMESTAMPTZ,
    resolved_at TIMESTAMPTZ,
    closed_at TIMESTAMPTZ,
    tags TEXT[] DEFAULT '{}',
    metadata JSONB DEFAULT '{}' NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

-- TICKET MESSAGES TABLE (جدول رسائل التذاكر)
CREATE TABLE template_education.ticket_messages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    ticket_id UUID NOT NULL REFERENCES template_education.tickets(id) ON DELETE CASCADE,
    sender_id UUID NOT NULL REFERENCES template_education.users(id),
    content TEXT NOT NULL,
    is_internal BOOLEAN DEFAULT false NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

-- ATTACHMENTS TABLE (جدول المرفقات)
CREATE TABLE template_education.attachments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    ticket_id UUID REFERENCES template_education.tickets(id) ON DELETE CASCADE,
    message_id UUID REFERENCES template_education.ticket_messages(id) ON DELETE CASCADE,
    file_name VARCHAR(255) NOT NULL,
    file_size INTEGER NOT NULL,
    file_type VARCHAR(100) NOT NULL,
    storage_path TEXT NOT NULL,
    uploaded_by UUID NOT NULL REFERENCES template_education.users(id),
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

-- =====================================================
-- SEED DATA - EDUCATION SPECIFIC
-- بيانات التلقيم - خاصة بالتعليم
-- =====================================================

-- Teams for Education (فِرق التعليم)
INSERT INTO template_education.teams (id, name, description, settings) VALUES
    ('b1000000-0000-0000-0000-000000000001'::UUID, 'مكتب مساعدة تقنية المعلومات', 'الدعم الفني للطلاب والموظفين', '{"distribution_method": "round_robin", "max_tickets_per_agent": 25, "auto_assign": true}'),
    ('b1000000-0000-0000-0000-000000000002'::UUID, 'دعم القبول والتسجيل', 'المساعدة في تقديم الطلبات والالتحاق', '{"distribution_method": "load_balanced", "max_tickets_per_agent": 20, "auto_assign": true}'),
    ('b1000000-0000-0000-0000-000000000003'::UUID, 'المساعدات المالية', 'دعم المنح الدراسية والمنح الأخرى والدفع', '{"distribution_method": "round_robin", "max_tickets_per_agent": 15, "auto_assign": true}'),
    ('b1000000-0000-0000-0000-000000000004'::UUID, 'الخدمات الأكاديمية', 'تسجيل المقررات والإرشاد الأكاديمي', '{"distribution_method": "manual", "max_tickets_per_agent": 20, "auto_assign": false}'),
    ('b1000000-0000-0000-0000-000000000005'::UUID, 'خدمات المكتبة', 'موارد المكتبة والمساعدة البحثية', '{"distribution_method": "round_robin", "max_tickets_per_agent": 30, "auto_assign": true}'),
    ('b1000000-0000-0000-0000-000000000006'::UUID, 'إسكان الطلاب', 'دعم السكن الجامعي والمشاكل المتعلقة به', '{"distribution_method": "load_balanced", "max_tickets_per_agent": 20, "auto_assign": true}'),
    ('b1000000-0000-0000-0000-000000000007'::UUID, 'سلامة الحرم الجامعي', 'المساعدة الأمنية وحالات الطوارئ', '{"distribution_method": "priority", "max_tickets_per_agent": 10, "auto_assign": true}');

-- Priorities for Education (أولويات التعليم)
INSERT INTO template_education.ticket_priorities (id, name, level, color, response_time_hours, is_default) VALUES
    ('b1000000-0000-0000-0000-000000000101'::UUID, 'طوارئ', 1, '#dc2626', 1, false),
    ('b1000000-0000-0000-0000-000000000102'::UUID, 'عاجل', 2, '#ea580c', 4, false),
    ('b1000000-0000-0000-0000-000000000103'::UUID, 'مرتفع', 3, '#f59e0b', 8, true),
    ('b1000000-0000-0000-0000-000000000104'::UUID, 'عادي', 4, '#3b82f6', 24, false),
    ('b1000000-0000-0000-0000-000000000105'::UUID, 'منخفض', 5, '#22c55e', 72, false);

-- Categories for Education (فئات التعليم)
INSERT INTO template_education.ticket_categories (id, name, description, parent_id) VALUES
    -- IT Support (دعم تقنية المعلومات)
    ('b1000000-0000-0000-0000-000000000201'::UUID, 'دعم تقنية المعلومات', 'مشاكل التكنولوجيا والحواسيب', NULL),
    ('b1000000-0000-0000-0000-000000000202'::UUID, 'شبكة/واي فاي', 'مشاكل الاتصال بشبكة الحرم الجامعي', 'b1000000-0000-0000-0000-000000000201'::UUID),
    ('b1000000-0000-0000-0000-000000000203'::UUID, 'الوصول إلى نظام إدارة التعلم (LMS)', 'مشاكل نظام إدارة التعلم', 'b1000000-0000-0000-0000-000000000201'::UUID),
    ('b1000000-0000-0000-0000-000000000204'::UUID, 'البريد الإلكتروني/الحسابات', 'مشاكل بريد الطلاب والوصول إلى الحسابات', 'b1000000-0000-0000-0000-000000000201'::UUID),
    ('b1000000-0000-0000-0000-000000000205'::UUID, 'معدات المعامل', 'مشاكل معمل الحاسوب والمعدات', 'b1000000-0000-0000-0000-000000000201'::UUID),
    -- Admissions (القبول)
    ('b1000000-0000-0000-0000-000000000210'::UUID, 'القبول والتسجيل', 'تقديم الطلبات والالتحاق', NULL),
    ('b1000000-0000-0000-0000-000000000211'::UUID, 'حالة الطلب', 'التحقق من حالة طلب الالتحاق', 'b1000000-0000-0000-0000-000000000210'::UUID),
    ('b1000000-0000-0000-0000-000000000212'::UUID, 'تقديم المستندات', 'تحميل السجلات الأكاديمية والمستندات', 'b1000000-0000-0000-0000-000000000210'::UUID),
    ('b1000000-0000-0000-0000-000000000213'::UUID, 'تحويل الرصيد', 'استفسارات تحويل الساعات الأكاديمية', 'b1000000-0000-0000-0000-000000000210'::UUID),
    -- Financial (المالية)
    ('b1000000-0000-0000-0000-000000000220'::UUID, 'المالية', 'الرسوم الدراسية والمساعدات المالية', NULL),
    ('b1000000-0000-0000-0000-000000000221'::UUID, 'دفع الرسوم الدراسية', 'خطط الدفع والفواتير', 'b1000000-0000-0000-0000-000000000220'::UUID),
    ('b1000000-0000-0000-0000-000000000222'::UUID, 'المنح الدراسية', 'طلبات المنح الدراسية', 'b1000000-0000-0000-0000-000000000220'::UUID),
    ('b1000000-0000-0000-0000-000000000223'::UUID, 'المساعدات المالية', 'حزم المساعدات المالية', 'b1000000-0000-0000-0000-000000000220'::UUID),
    ('b1000000-0000-0000-0000-000000000224'::UUID, 'المبالغ المستردة', 'طلبات وحالة استرداد الرسوم', 'b1000000-0000-0000-0000-000000000220'::UUID),
    -- Academic (الأكاديمية)
    ('b1000000-0000-0000-0000-000000000230'::UUID, 'الشؤون الأكاديمية', 'المقررات والمسائل الأكاديمية', NULL),
    ('b1000000-0000-0000-0000-000000000231'::UUID, 'تسجيل المقررات', 'إضافة/حذف المقررات', 'b1000000-0000-0000-0000-000000000230'::UUID),
    ('b1000000-0000-0000-0000-000000000232'::UUID, 'استفسار عن الدرجات', 'أسئلة واستئنافات الدرجات', 'b1000000-0000-0000-0000-000000000230'::UUID),
    ('b1000000-0000-0000-0000-000000000233'::UUID, 'الإرشاد الأكاديمي', 'المساعدة في خطة الدرجة العلمية', 'b1000000-0000-0000-0000-000000000230'::UUID),
    ('b1000000-0000-0000-0000-000000000234'::UUID, 'التخرج', 'متطلبات التخرج', 'b1000000-0000-0000-0000-000000000230'::UUID),
    -- Campus Life (الحياة الجامعية)
    ('b1000000-0000-0000-0000-000000000240'::UUID, 'الحياة الجامعية', 'السكن والخدمات الجامعية', NULL),
    ('b1000000-0000-0000-0000-000000000241'::UUID, 'السكن', 'تخصيص السكن الجامعي والمشاكل المتعلقة به', 'b1000000-0000-0000-0000-000000000240'::UUID),
    ('b1000000-0000-0000-0000-000000000242'::UUID, 'خدمات الطعام', 'خطط الوجبات والكافيتريا', 'b1000000-0000-0000-0000-000000000240'::UUID),
    ('b1000000-0000-0000-0000-000000000243'::UUID, 'مواقف السيارات', 'تصاريح ومخالفات مواقف السيارات', 'b1000000-0000-0000-0000-000000000240'::UUID),
    ('b1000000-0000-0000-0000-000000000244'::UUID, 'بطاقة الهوية الطلابية', 'مشاكل بطاقة الهوية واستبدالها', 'b1000000-0000-0000-0000-000000000240'::UUID);

-- =====================================================
-- REGISTER TEMPLATE
-- تسجيل القالب
-- =====================================================

INSERT INTO public.tenant_templates (
    id, name, slug, schema_name, description, industry, icon, 
    is_default, is_active, seed_data_tables, metadata
) VALUES (
    'b1000000-0000-0000-0000-000000000100'::UUID,
    'التعليم والمؤسسات الأكاديمية',
    'education',
    'template_education',
    'قالب دعم شامل للمدارس والجامعات والمؤسسات التعليمية. يضم مكتب مساعدة تقنية المعلومات، والقبول، والمساعدات المالية، والخدمات الأكاديمية.',
    'education',
    'graduation-cap',
    false,
    true,
    ARRAY['teams', 'ticket_priorities', 'ticket_categories']::TEXT[],
    jsonb_build_object(
        'version', '1.0',
        'created_by', 'system',
        'features', ARRAY['tickets', 'teams', 'categories', 'priorities', 'lms_integration'],
        'target_audience', ARRAY['schools', 'universities', 'colleges', 'training_centers']
    )
) ON CONFLICT (slug) DO NOTHING;

-- Verification (التحقق)
DO $$ 
BEGIN 
    RAISE NOTICE '✅ تم إنشاء قالب التعليم بنجاح ===';
END $$;