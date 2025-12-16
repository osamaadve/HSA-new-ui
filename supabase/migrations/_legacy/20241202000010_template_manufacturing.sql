-- =====================================================
-- MANUFACTURING TEMPLATE SCHEMA
-- مخطط قالب التصنيع
-- =====================================================
-- Creates a manufacturing-specific template for
-- factories, production facilities, and industrial support.
-- ينشئ قالباً خاصاً بالتصنيع للمصانع ومرافق الإنتاج والدعم الصناعي.
-- =====================================================

CREATE SCHEMA IF NOT EXISTS template_manufacturing;

COMMENT ON SCHEMA template_manufacturing IS 'مخطط قالب التصنيع مع بيانات تلقيم للدعم الصناعي';

-- =====================================================
-- TABLES (Same structure as base template)
-- الجداول (نفس هيكل القالب الأساسي)
-- =====================================================

-- TEAMS TABLE (جدول الفِرَق)
CREATE TABLE template_manufacturing.teams (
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
CREATE TABLE template_manufacturing.users (
    id UUID PRIMARY KEY,
    email VARCHAR(255) NOT NULL UNIQUE,
    full_name VARCHAR(255) NOT NULL,
    role VARCHAR(50) NOT NULL DEFAULT 'customer' CHECK (role IN ('support_manager', 'support_agent', 'customer')),
    team_id UUID REFERENCES template_manufacturing.teams(id),
    avatar_url TEXT,
    phone VARCHAR(50),
    is_active BOOLEAN DEFAULT true NOT NULL,
    settings JSONB DEFAULT '{}' NOT NULL,
    last_login_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

-- TICKET PRIORITIES TABLE (جدول أولويات التذاكر)
CREATE TABLE template_manufacturing.ticket_priorities (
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
CREATE TABLE template_manufacturing.ticket_categories (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(100) NOT NULL,
    description TEXT,
    parent_id UUID REFERENCES template_manufacturing.ticket_categories(id),
    is_active BOOLEAN DEFAULT true NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

-- TICKETS TABLE (جدول التذاكر)
CREATE TABLE template_manufacturing.tickets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    ticket_number SERIAL,
    subject VARCHAR(500) NOT NULL,
    description TEXT,
    status VARCHAR(50) NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_progress', 'pending', 'resolved', 'closed')),
    priority_id UUID REFERENCES template_manufacturing.ticket_priorities(id),
    category_id UUID REFERENCES template_manufacturing.ticket_categories(id),
    assigned_to UUID REFERENCES template_manufacturing.users(id),
    created_by UUID NOT NULL REFERENCES template_manufacturing.users(id),
    team_id UUID REFERENCES template_manufacturing.teams(id),
    due_date TIMESTAMPTZ,
    resolved_at TIMESTAMPTZ,
    closed_at TIMESTAMPTZ,
    tags TEXT[] DEFAULT '{}',
    metadata JSONB DEFAULT '{}' NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

-- TICKET MESSAGES TABLE (جدول رسائل التذاكر)
CREATE TABLE template_manufacturing.ticket_messages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    ticket_id UUID NOT NULL REFERENCES template_manufacturing.tickets(id) ON DELETE CASCADE,
    sender_id UUID NOT NULL REFERENCES template_manufacturing.users(id),
    content TEXT NOT NULL,
    is_internal BOOLEAN DEFAULT false NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

-- ATTACHMENTS TABLE (جدول المرفقات)
CREATE TABLE template_manufacturing.attachments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    ticket_id UUID REFERENCES template_manufacturing.tickets(id) ON DELETE CASCADE,
    message_id UUID REFERENCES template_manufacturing.ticket_messages(id) ON DELETE CASCADE,
    file_name VARCHAR(255) NOT NULL,
    file_size INTEGER NOT NULL,
    file_type VARCHAR(100) NOT NULL,
    storage_path TEXT NOT NULL,
    uploaded_by UUID NOT NULL REFERENCES template_manufacturing.users(id),
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

-- =====================================================
-- SEED DATA - MANUFACTURING SPECIFIC
-- بيانات التلقيم - خاصة بالتصنيع
-- =====================================================

-- Teams for Manufacturing (فِرق التصنيع)
INSERT INTO template_manufacturing.teams (id, name, description, settings) VALUES
    ('b4000000-0000-0000-0000-000000000001'::UUID, 'دعم الإنتاج', 'مشاكل ودعم خط الإنتاج', '{"distribution_method": "priority", "max_tickets_per_agent": 10, "auto_assign": true}'),
    ('b4000000-0000-0000-0000-000000000002'::UUID, 'صيانة المعدات', 'إصلاح الآلات والمعدات', '{"distribution_method": "skill_based", "max_tickets_per_agent": 8, "auto_assign": true}'),
    ('b4000000-0000-0000-0000-000000000003'::UUID, 'مراقبة الجودة', 'قضايا الجودة وتقارير العيوب', '{"distribution_method": "round_robin", "max_tickets_per_agent": 15, "auto_assign": true}'),
    ('b4000000-0000-0000-0000-000000000004'::UUID, 'السلامة والامتثال', 'حوادث السلامة والامتثال للمعايير', '{"distribution_method": "priority", "max_tickets_per_agent": 5, "auto_assign": true}'),
    ('b4000000-0000-0000-0000-000000000005'::UUID, 'سلسلة الإمداد', 'قضايا المخزون والموردين', '{"distribution_method": "round_robin", "max_tickets_per_agent": 20, "auto_assign": true}'),
    ('b4000000-0000-0000-0000-000000000006'::UUID, 'دعم تكنولوجيا المعلومات/التشغيل', 'أنظمة تكنولوجيا المعلومات والأتمتة الصناعية', '{"distribution_method": "skill_based", "max_tickets_per_agent": 12, "auto_assign": true}'),
    ('b4000000-0000-0000-0000-000000000007'::UUID, 'المرافق', 'إدارة المباني والمرافق', '{"distribution_method": "round_robin", "max_tickets_per_agent": 15, "auto_assign": true}'),
    ('b4000000-0000-0000-0000-000000000008'::UUID, 'دعم الموارد البشرية', 'قضايا الموظفين والقوى العاملة', '{"distribution_method": "manual", "max_tickets_per_agent": 20, "auto_assign": false}');

-- Priorities for Manufacturing (أولويات التصنيع)
INSERT INTO template_manufacturing.ticket_priorities (id, name, level, color, response_time_hours, is_default) VALUES
    ('b4000000-0000-0000-0000-000000000101'::UUID, 'توقف الإنتاج', 1, '#dc2626', 0.5, false),
    ('b4000000-0000-0000-0000-000000000102'::UUID, 'حرج للسلامة', 2, '#ea580c', 1, false),
    ('b4000000-0000-0000-0000-000000000103'::UUID, 'تأثير عالٍ', 3, '#f59e0b', 4, true),
    ('b4000000-0000-0000-0000-000000000104'::UUID, 'قياسي', 4, '#3b82f6', 24, false),
    ('b4000000-0000-0000-0000-000000000105'::UUID, 'مخطط له', 5, '#22c55e', 72, false);

-- Categories for Manufacturing (فئات التصنيع)
INSERT INTO template_manufacturing.ticket_categories (id, name, description, parent_id) VALUES
    -- Equipment (المعدات)
    ('b4000000-0000-0000-0000-000000000201'::UUID, 'المعدات', 'مشاكل الآلات والمعدات', NULL),
    ('b4000000-0000-0000-0000-000000000202'::UUID, 'عطل', 'تعطل/فشل المعدات', 'b4000000-0000-0000-0000-000000000201'::UUID),
    ('b4000000-0000-0000-0000-000000000203'::UUID, 'الصيانة الوقائية', 'الصيانة المجدولة', 'b4000000-0000-0000-0000-000000000201'::UUID),
    ('b4000000-0000-0000-0000-000000000204'::UUID, 'المعايرة', 'المعدات بحاجة للمعايرة', 'b4000000-0000-0000-0000-000000000201'::UUID),
    ('b4000000-0000-0000-0000-000000000205'::UUID, 'قطع الغيار', 'طلب/شراء قطع الغيار', 'b4000000-0000-0000-0000-000000000201'::UUID),
    ('b4000000-0000-0000-0000-000000000206'::UUID, 'طلب أدوات', 'طلبات الأدوات والمعدات', 'b4000000-0000-0000-0000-000000000201'::UUID),
    -- Quality (الجودة)
    ('b4000000-0000-0000-0000-000000000210'::UUID, 'الجودة', 'مراقبة الجودة والضمان', NULL),
    ('b4000000-0000-0000-0000-000000000211'::UUID, 'تقرير عيب', 'تم تحديد عيب في المنتج', 'b4000000-0000-0000-0000-000000000210'::UUID),
    ('b4000000-0000-0000-0000-000000000212'::UUID, 'تقرير عدم مطابقة (NCR)', 'تقرير عدم مطابقة', 'b4000000-0000-0000-0000-000000000210'::UUID),
    ('b4000000-0000-0000-0000-000000000213'::UUID, 'شكوى عميل', 'شكاوى متعلقة بالجودة', 'b4000000-0000-0000-0000-000000000210'::UUID),
    ('b4000000-0000-0000-0000-000000000214'::UUID, 'طلب فحص', 'المطلوب فحص جودة', 'b4000000-0000-0000-0000-000000000210'::UUID),
    -- Safety (السلامة)
    ('b4000000-0000-0000-0000-000000000220'::UUID, 'السلامة', 'مسائل الصحة والسلامة', NULL),
    ('b4000000-0000-0000-0000-000000000221'::UUID, 'تقرير حادث', 'وقع حادث سلامة', 'b4000000-0000-0000-0000-000000000220'::UUID),
    ('b4000000-0000-0000-0000-000000000222'::UUID, 'كاد أن يقع', 'تقرير شبه حادث (Near Miss)', 'b4000000-0000-0000-0000-000000000220'::UUID),
    ('b4000000-0000-0000-0000-000000000223'::UUID, 'تقرير خطر', 'تم تحديد خطر على السلامة', 'b4000000-0000-0000-0000-000000000220'::UUID),
    ('b4000000-0000-0000-0000-000000000224'::UUID, 'طلب معدات حماية شخصية (PPE)', 'معدات الحماية الشخصية', 'b4000000-0000-0000-0000-000000000220'::UUID),
    ('b4000000-0000-0000-0000-000000000225'::UUID, 'بيئية', 'مخاوف بيئية', 'b4000000-0000-0000-0000-000000000220'::UUID),
    -- Production (الإنتاج)
    ('b4000000-0000-0000-0000-000000000230'::UUID, 'الإنتاج', 'مشاكل خط الإنتاج', NULL),
    ('b4000000-0000-0000-0000-000000000231'::UUID, 'توقف الخط', 'توقف خط الإنتاج', 'b4000000-0000-0000-0000-000000000230'::UUID),
    ('b4000000-0000-0000-0000-000000000232'::UUID, 'الجدولة', 'مشاكل جدولة الإنتاج', 'b4000000-0000-0000-0000-000000000230'::UUID),
    ('b4000000-0000-0000-0000-000000000233'::UUID, 'نقص المواد', 'نقص المواد الخام', 'b4000000-0000-0000-0000-000000000230'::UUID),
    ('b4000000-0000-0000-0000-000000000234'::UUID, 'مشكلة عملية', 'مشكلة في عملية التصنيع', 'b4000000-0000-0000-0000-000000000230'::UUID),
    -- Supply Chain (سلسلة الإمداد)
    ('b4000000-0000-0000-0000-000000000240'::UUID, 'سلسلة الإمداد', 'المخزون واللوجستيات', NULL),
    ('b4000000-0000-0000-0000-000000000241'::UUID, 'المخزون', 'مشاكل في مستويات المخزون', 'b4000000-0000-0000-0000-000000000240'::UUID),
    ('b4000000-0000-0000-0000-000000000242'::UUID, 'مشكلة مورد', 'مشاكل البائع/المورد', 'b4000000-0000-0000-0000-000000000240'::UUID),
    ('b4000000-0000-0000-0000-000000000243'::UUID, 'الشحن', 'مشاكل الشحن واللوجستيات', 'b4000000-0000-0000-0000-000000000240'::UUID),
    ('b4000000-0000-0000-0000-000000000244'::UUID, 'طلب شراء', 'المطلوب شراء مواد', 'b4000000-0000-0000-0000-000000000240'::UUID),
    -- IT/OT (تكنولوجيا المعلومات/التشغيل الصناعي)
    ('b4000000-0000-0000-0000-000000000250'::UUID, 'أنظمة IT/OT', 'التكنولوجيا الصناعية', NULL),
    ('b4000000-0000-0000-0000-000000000251'::UUID, 'PLC/SCADA', 'مشاكل نظام التحكم', 'b4000000-0000-0000-0000-000000000250'::UUID),
    ('b4000000-0000-0000-0000-000000000252'::UUID, 'MES/ERP', 'برامج التصنيع', 'b4000000-0000-0000-0000-000000000250'::UUID),
    ('b4000000-0000-0000-0000-000000000253'::UUID, 'الشبكة', 'مشاكل الشبكة الصناعية', 'b4000000-0000-0000-0000-000000000250'::UUID),
    ('b4000000-0000-0000-0000-000000000254'::UUID, 'أجهزة استشعار/إنترنت الأشياء', 'أجهزة الاستشعار وإنترنت الأشياء', 'b4000000-0000-0000-0000-000000000250'::UUID);

-- =====================================================
-- REGISTER TEMPLATE
-- تسجيل القالب
-- =====================================================

INSERT INTO public.tenant_templates (
    id, name, slug, schema_name, description, industry, icon, 
    is_default, is_active, seed_data_tables, metadata
) VALUES (
    'b4000000-0000-0000-0000-000000000100'::UUID,
    'التصنيع',
    'manufacturing',
    'template_manufacturing',
    'قالب دعم صناعي للمصانع ومرافق التصنيع. يشمل صيانة المعدات، ومراقبة الجودة، وإعداد تقارير السلامة، ودعم الإنتاج.',
    'manufacturing',
    'factory',
    false,
    true,
    ARRAY['teams', 'ticket_priorities', 'ticket_categories']::TEXT[],
    jsonb_build_object(
        'version', '1.0',
        'created_by', 'system',
        'features', ARRAY['tickets', 'teams', 'categories', 'priorities', 'cmms_integration'],
        'target_audience', ARRAY['factories', 'plants', 'industrial', 'production_facilities']
    )
) ON CONFLICT (slug) DO NOTHING;

-- Verification (التحقق)
DO $$ 
BEGIN 
    RAISE NOTICE '✅ تم إنشاء قالب التصنيع بنجاح ===';
END $$;