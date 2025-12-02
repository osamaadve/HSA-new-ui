-- =====================================================
-- REAL ESTATE TEMPLATE SCHEMA
-- مخطط قالب العقارات
-- =====================================================
-- Creates a real estate-specific template for property
-- management, real estate agencies, and landlords.
-- ينشئ قالباً خاصاً بالعقارات لإدارة الممتلكات والوكالات العقارية والمؤجرين.
-- =====================================================

CREATE SCHEMA IF NOT EXISTS template_realestate;

COMMENT ON SCHEMA template_realestate IS 'مخطط قالب العقارات مع بيانات تلقيم لإدارة الممتلكات';

-- =====================================================
-- TABLES (Same structure as base template)
-- الجداول (نفس هيكل القالب الأساسي)
-- =====================================================

-- TEAMS TABLE (جدول الفِرَق)
CREATE TABLE template_realestate.teams (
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
CREATE TABLE template_realestate.users (
    id UUID PRIMARY KEY,
    email VARCHAR(255) NOT NULL UNIQUE,
    full_name VARCHAR(255) NOT NULL,
    role VARCHAR(50) NOT NULL DEFAULT 'customer' CHECK (role IN ('support_manager', 'support_agent', 'customer')),
    team_id UUID REFERENCES template_realestate.teams(id),
    avatar_url TEXT,
    phone VARCHAR(50),
    is_active BOOLEAN DEFAULT true NOT NULL,
    settings JSONB DEFAULT '{}' NOT NULL,
    last_login_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

-- TICKET PRIORITIES TABLE (جدول أولويات التذاكر)
CREATE TABLE template_realestate.ticket_priorities (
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
CREATE TABLE template_realestate.ticket_categories (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(100) NOT NULL,
    description TEXT,
    parent_id UUID REFERENCES template_realestate.ticket_categories(id),
    is_active BOOLEAN DEFAULT true NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

-- TICKETS TABLE (جدول التذاكر)
CREATE TABLE template_realestate.tickets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    ticket_number SERIAL,
    subject VARCHAR(500) NOT NULL,
    description TEXT,
    status VARCHAR(50) NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_progress', 'pending', 'resolved', 'closed')),
    priority_id UUID REFERENCES template_realestate.ticket_priorities(id),
    category_id UUID REFERENCES template_realestate.ticket_categories(id),
    assigned_to UUID REFERENCES template_realestate.users(id),
    created_by UUID NOT NULL REFERENCES template_realestate.users(id),
    team_id UUID REFERENCES template_realestate.teams(id),
    due_date TIMESTAMPTZ,
    resolved_at TIMESTAMPTZ,
    closed_at TIMESTAMPTZ,
    tags TEXT[] DEFAULT '{}',
    metadata JSONB DEFAULT '{}' NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

-- TICKET MESSAGES TABLE (جدول رسائل التذاكر)
CREATE TABLE template_realestate.ticket_messages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    ticket_id UUID NOT NULL REFERENCES template_realestate.tickets(id) ON DELETE CASCADE,
    sender_id UUID NOT NULL REFERENCES template_realestate.users(id),
    content TEXT NOT NULL,
    is_internal BOOLEAN DEFAULT false NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

-- ATTACHMENTS TABLE (جدول المرفقات)
CREATE TABLE template_realestate.attachments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    ticket_id UUID REFERENCES template_realestate.tickets(id) ON DELETE CASCADE,
    message_id UUID REFERENCES template_realestate.ticket_messages(id) ON DELETE CASCADE,
    file_name VARCHAR(255) NOT NULL,
    file_size INTEGER NOT NULL,
    file_type VARCHAR(100) NOT NULL,
    storage_path TEXT NOT NULL,
    uploaded_by UUID NOT NULL REFERENCES template_realestate.users(id),
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

-- =====================================================
-- SEED DATA - REAL ESTATE SPECIFIC
-- بيانات التلقيم - خاصة بالعقارات
-- =====================================================

-- Teams for Real Estate (فِرق العقارات)
INSERT INTO template_realestate.teams (id, name, description, settings) VALUES
    ('b3000000-0000-0000-0000-000000000001'::UUID, 'الصيانة', 'صيانة وإصلاح الممتلكات', '{"distribution_method": "skill_based", "max_tickets_per_agent": 15, "auto_assign": true}'),
    ('b3000000-0000-0000-0000-000000000002'::UUID, 'التأجير', 'استفسارات الإيجار وإدارة العقود', '{"distribution_method": "round_robin", "max_tickets_per_agent": 20, "auto_assign": true}'),
    ('b3000000-0000-0000-0000-000000000003'::UUID, 'الفواتير والإيجارات', 'مدفوعات الإيجار واستفسارات الفواتير', '{"distribution_method": "round_robin", "max_tickets_per_agent": 25, "auto_assign": true}'),
    ('b3000000-0000-0000-0000-000000000004'::UUID, 'الاستجابة للطوارئ', 'صيانة الطوارئ على مدار الساعة', '{"distribution_method": "priority", "max_tickets_per_agent": 5, "auto_assign": true}'),
    ('b3000000-0000-0000-0000-000000000005'::UUID, 'مبيعات العقارات', 'استفسارات المبيعات وعروض العقارات', '{"distribution_method": "round_robin", "max_tickets_per_agent": 15, "auto_assign": true}'),
    ('b3000000-0000-0000-0000-000000000006'::UUID, 'علاقات المستأجرين', 'الدعم العام للمستأجرين', '{"distribution_method": "load_balanced", "max_tickets_per_agent": 20, "auto_assign": true}'),
    ('b3000000-0000-0000-0000-000000000007'::UUID, 'دعم جمعية الملاك', 'مسائل جمعية مالكي المنازل', '{"distribution_method": "manual", "max_tickets_per_agent": 15, "auto_assign": false}');

-- Priorities for Real Estate (أولويات العقارات)
INSERT INTO template_realestate.ticket_priorities (id, name, level, color, response_time_hours, is_default) VALUES
    ('b3000000-0000-0000-0000-000000000101'::UUID, 'طوارئ', 1, '#dc2626', 1, false),
    ('b3000000-0000-0000-0000-000000000102'::UUID, 'عاجل', 2, '#ea580c', 4, false),
    ('b3000000-0000-0000-0000-000000000103'::UUID, 'مرتفع', 3, '#f59e0b', 24, true),
    ('b3000000-0000-0000-0000-000000000104'::UUID, 'عادي', 4, '#3b82f6', 48, false),
    ('b3000000-0000-0000-0000-000000000105'::UUID, 'مجُدْوَل', 5, '#22c55e', 168, false);

-- Categories for Real Estate (فئات العقارات)
INSERT INTO template_realestate.ticket_categories (id, name, description, parent_id) VALUES
    -- Maintenance (الصيانة)
    ('b3000000-0000-0000-0000-000000000201'::UUID, 'الصيانة', 'طلبات صيانة الممتلكات', NULL),
    ('b3000000-0000-0000-0000-000000000202'::UUID, 'السباكة', 'مشاكل وإصلاحات السباكة', 'b3000000-0000-0000-0000-000000000201'::UUID),
    ('b3000000-0000-0000-0000-000000000203'::UUID, 'الكهرباء', 'مشاكل الكهرباء', 'b3000000-0000-0000-0000-000000000201'::UUID),
    ('b3000000-0000-0000-0000-000000000204'::UUID, 'التكييف والتدفئة (HVAC)', 'مشاكل التدفئة والتبريد', 'b3000000-0000-0000-0000-000000000201'::UUID),
    ('b3000000-0000-0000-0000-000000000205'::UUID, 'الأجهزة المنزلية', 'إصلاحات الأجهزة', 'b3000000-0000-0000-0000-000000000201'::UUID),
    ('b3000000-0000-0000-0000-000000000206'::UUID, 'مكافحة الآفات', 'مشاكل الآفات والقوارض', 'b3000000-0000-0000-0000-000000000201'::UUID),
    ('b3000000-0000-0000-0000-000000000207'::UUID, 'تنسيق الحدائق', 'الأراضي والمناظر الطبيعية', 'b3000000-0000-0000-0000-000000000201'::UUID),
    -- Leasing (التأجير)
    ('b3000000-0000-0000-0000-000000000210'::UUID, 'التأجير', 'مسائل الإيجار وعقود الإيجار', NULL),
    ('b3000000-0000-0000-0000-000000000211'::UUID, 'استفسار عن الإيجار', 'أسئلة حول الوحدات المتاحة', 'b3000000-0000-0000-0000-000000000210'::UUID),
    ('b3000000-0000-0000-0000-000000000212'::UUID, 'تجديد العقد', 'طلبات تجديد عقد الإيجار', 'b3000000-0000-0000-0000-000000000210'::UUID),
    ('b3000000-0000-0000-0000-000000000213'::UUID, 'الانتقال للداخل/الخارج', 'تنسيق عمليات الانتقال', 'b3000000-0000-0000-0000-000000000210'::UUID),
    ('b3000000-0000-0000-0000-000000000214'::UUID, 'شروط العقد', 'أسئلة حول اتفاقية الإيجار', 'b3000000-0000-0000-0000-000000000210'::UUID),
    ('b3000000-0000-0000-0000-000000000215'::UUID, 'التأجير من الباطن', 'طلبات التأجير من الباطن', 'b3000000-0000-0000-0000-000000000210'::UUID),
    -- Billing (الفواتير)
    ('b3000000-0000-0000-0000-000000000220'::UUID, 'الفواتير والمدفوعات', 'المسائل المالية', NULL),
    ('b3000000-0000-0000-0000-000000000221'::UUID, 'دفع الإيجار', 'مشاكل الإيجار الشهري', 'b3000000-0000-0000-0000-000000000220'::UUID),
    ('b3000000-0000-0000-0000-000000000222'::UUID, 'رسوم التأخير', 'استفسارات الدفع المتأخر', 'b3000000-0000-0000-0000-000000000220'::UUID),
    ('b3000000-0000-0000-0000-000000000223'::UUID, 'الوديعة التأمينية', 'أسئلة الوديعة', 'b3000000-0000-0000-0000-000000000220'::UUID),
    ('b3000000-0000-0000-0000-000000000224'::UUID, 'فواتير المرافق', 'مشاكل فواتير الخدمات', 'b3000000-0000-0000-0000-000000000220'::UUID),
    -- Common Areas (المناطق المشتركة)
    ('b3000000-0000-0000-0000-000000000230'::UUID, 'المناطق المشتركة', 'المساحات المشتركة والمرافق', NULL),
    ('b3000000-0000-0000-0000-000000000231'::UUID, 'المسبح/الجمنازيوم', 'الوصول إلى المرافق والمشاكل المتعلقة بها', 'b3000000-0000-0000-0000-000000000230'::UUID),
    ('b3000000-0000-0000-0000-000000000232'::UUID, 'مواقف السيارات', 'أماكن وتصاريح وقوف السيارات', 'b3000000-0000-0000-0000-000000000230'::UUID),
    ('b3000000-0000-0000-0000-000000000233'::UUID, 'غرفة الغسيل', 'مرافق الغسيل', 'b3000000-0000-0000-0000-000000000230'::UUID),
    ('b3000000-0000-0000-0000-000000000234'::UUID, 'المصعد', 'مشاكل المصعد', 'b3000000-0000-0000-0000-000000000230'::UUID),
    -- Safety (السلامة)
    ('b3000000-0000-0000-0000-000000000240'::UUID, 'السلامة والأمن', 'المخاوف الأمنية', NULL),
    ('b3000000-0000-0000-0000-000000000241'::UUID, 'مشاكل الأقفال/المفاتيح', 'تغيير الأقفال والمفاتيح', 'b3000000-0000-0000-0000-000000000240'::UUID),
    ('b3000000-0000-0000-0000-000000000242'::UUID, 'النظام الأمني', 'مشاكل الإنذار والكاميرات', 'b3000000-0000-0000-0000-000000000240'::UUID),
    ('b3000000-0000-0000-0000-000000000243'::UUID, 'سلامة الحرائق', 'كاشفات الدخان وسلامة الحرائق', 'b3000000-0000-0000-0000-000000000240'::UUID),
    ('b3000000-0000-0000-0000-000000000244'::UUID, 'مشاكل الجيران', 'الضوضاء وشكاوى الجيران', 'b3000000-0000-0000-0000-000000000240'::UUID);

-- =====================================================
-- REGISTER TEMPLATE
-- تسجيل القالب
-- =====================================================

INSERT INTO public.tenant_templates (
    id, name, slug, schema_name, description, industry, icon, 
    is_default, is_active, seed_data_tables, metadata
) VALUES (
    'b3000000-0000-0000-0000-000000000100'::UUID,
    'العقارات وإدارة الممتلكات',
    'real-estate',
    'template_realestate',
    'قالب إدارة ممتلكات للوكالات العقارية والمؤجرين ومديري العقارات. يشمل طلبات الصيانة، والتأجير، والفواتير، وعلاقات المستأجرين.',
    'realestate',
    'home',
    false,
    true,
    ARRAY['teams', 'ticket_priorities', 'ticket_categories']::TEXT[],
    jsonb_build_object(
        'version', '1.0',
        'created_by', 'system',
        'features', ARRAY['tickets', 'teams', 'categories', 'priorities', 'maintenance_scheduling'],
        'target_audience', ARRAY['property_managers', 'landlords', 'real_estate_agencies', 'hoa']
    )
) ON CONFLICT (slug) DO NOTHING;

-- Verification (التحقق)
DO $$ 
BEGIN 
    RAISE NOTICE '✅ تم إنشاء قالب العقارات بنجاح ===';
END $$;