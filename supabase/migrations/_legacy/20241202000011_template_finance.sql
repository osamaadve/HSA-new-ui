-- =====================================================
-- FINANCE TEMPLATE SCHEMA
-- مخطط قالب الخدمات المالية
-- =====================================================
-- Creates a finance-specific template for banks,
-- financial institutions, and fintech companies.
-- ينشئ قالباً خاصاً بالتمويل للبنوك والمؤسسات المالية وشركات التكنولوجيا المالية.
-- =====================================================

CREATE SCHEMA IF NOT EXISTS template_finance;

COMMENT ON SCHEMA template_finance IS 'مخطط قالب الخدمات المالية مع بيانات تلقيم للخدمات المصرفية والمالية';

-- =====================================================
-- TABLES (Same structure as base template)
-- الجداول (نفس هيكل القالب الأساسي)
-- =====================================================

-- TEAMS TABLE (جدول الفِرَق)
CREATE TABLE template_finance.teams (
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
CREATE TABLE template_finance.users (
    id UUID PRIMARY KEY,
    email VARCHAR(255) NOT NULL UNIQUE,
    full_name VARCHAR(255) NOT NULL,
    role VARCHAR(50) NOT NULL DEFAULT 'customer' CHECK (role IN ('support_manager', 'support_agent', 'customer')),
    team_id UUID REFERENCES template_finance.teams(id),
    avatar_url TEXT,
    phone VARCHAR(50),
    is_active BOOLEAN DEFAULT true NOT NULL,
    settings JSONB DEFAULT '{}' NOT NULL,
    last_login_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

-- TICKET PRIORITIES TABLE (جدول أولويات التذاكر)
CREATE TABLE template_finance.ticket_priorities (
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
CREATE TABLE template_finance.ticket_categories (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(100) NOT NULL,
    description TEXT,
    parent_id UUID REFERENCES template_finance.ticket_categories(id),
    is_active BOOLEAN DEFAULT true NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

-- TICKETS TABLE (جدول التذاكر)
CREATE TABLE template_finance.tickets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    ticket_number SERIAL,
    subject VARCHAR(500) NOT NULL,
    description TEXT,
    status VARCHAR(50) NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_progress', 'pending', 'resolved', 'closed')),
    priority_id UUID REFERENCES template_finance.ticket_priorities(id),
    category_id UUID REFERENCES template_finance.ticket_categories(id),
    assigned_to UUID REFERENCES template_finance.users(id),
    created_by UUID NOT NULL REFERENCES template_finance.users(id),
    team_id UUID REFERENCES template_finance.teams(id),
    due_date TIMESTAMPTZ,
    resolved_at TIMESTAMPTZ,
    closed_at TIMESTAMPTZ,
    tags TEXT[] DEFAULT '{}',
    metadata JSONB DEFAULT '{}' NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

-- TICKET MESSAGES TABLE (جدول رسائل التذاكر)
CREATE TABLE template_finance.ticket_messages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    ticket_id UUID NOT NULL REFERENCES template_finance.tickets(id) ON DELETE CASCADE,
    sender_id UUID NOT NULL REFERENCES template_finance.users(id),
    content TEXT NOT NULL,
    is_internal BOOLEAN DEFAULT false NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

-- ATTACHMENTS TABLE (جدول المرفقات)
CREATE TABLE template_finance.attachments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    ticket_id UUID REFERENCES template_finance.tickets(id) ON DELETE CASCADE,
    message_id UUID REFERENCES template_finance.ticket_messages(id) ON DELETE CASCADE,
    file_name VARCHAR(255) NOT NULL,
    file_size INTEGER NOT NULL,
    file_type VARCHAR(100) NOT NULL,
    storage_path TEXT NOT NULL,
    uploaded_by UUID NOT NULL REFERENCES template_finance.users(id),
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

-- =====================================================
-- SEED DATA - FINANCE SPECIFIC
-- بيانات التلقيم - خاصة بالخدمات المالية
-- =====================================================

-- Teams for Finance (فِرق الخدمات المالية)
INSERT INTO template_finance.teams (id, name, description, settings) VALUES
    ('b5000000-0000-0000-0000-000000000001'::UUID, 'خدمات الحسابات', 'الاستفسارات العامة للحسابات والدعم', '{"distribution_method": "round_robin", "max_tickets_per_agent": 25, "auto_assign": true}'),
    ('b5000000-0000-0000-0000-000000000002'::UUID, 'منع الاحتيال', 'تنبيهات الاحتيال ومشكلات الأمان', '{"distribution_method": "priority", "max_tickets_per_agent": 10, "auto_assign": true}'),
    ('b5000000-0000-0000-0000-000000000003'::UUID, 'خدمات القروض', 'طلبات القروض والاستفسارات', '{"distribution_method": "skill_based", "max_tickets_per_agent": 15, "auto_assign": true}'),
    ('b5000000-0000-0000-0000-000000000004'::UUID, 'خدمات البطاقات', 'دعم بطاقات الائتمان والخصم', '{"distribution_method": "round_robin", "max_tickets_per_agent": 20, "auto_assign": true}'),
    ('b5000000-0000-0000-0000-000000000005'::UUID, 'إدارة الثروات', 'دعم الاستثمار والمحافظ', '{"distribution_method": "manual", "max_tickets_per_agent": 10, "auto_assign": false}'),
    ('b5000000-0000-0000-0000-000000000006'::UUID, 'الخدمات المصرفية الرقمية', 'دعم الخدمات المصرفية عبر الإنترنت والجوال', '{"distribution_method": "round_robin", "max_tickets_per_agent": 30, "auto_assign": true}'),
    ('b5000000-0000-0000-0000-000000000007'::UUID, 'الخدمات المصرفية للشركات', 'الحسابات التجارية وحسابات الأعمال', '{"distribution_method": "load_balanced", "max_tickets_per_agent": 15, "auto_assign": true}'),
    ('b5000000-0000-0000-0000-000000000008'::UUID, 'الامتثال', 'المسائل التنظيمية والامتثال', '{"distribution_method": "manual", "max_tickets_per_agent": 10, "auto_assign": false}');

-- Priorities for Finance (أولويات الخدمات المالية)
INSERT INTO template_finance.ticket_priorities (id, name, level, color, response_time_hours, is_default) VALUES
    ('b5000000-0000-0000-0000-000000000101'::UUID, 'تنبيه احتيال', 1, '#dc2626', 0.5, false),
    ('b5000000-0000-0000-0000-000000000102'::UUID, 'حرج للأمان', 2, '#ea580c', 2, false),
    ('b5000000-0000-0000-0000-000000000103'::UUID, 'عالٍ', 3, '#f59e0b', 8, true),
    ('b5000000-0000-0000-0000-000000000104'::UUID, 'قياسي', 4, '#3b82f6', 24, false),
    ('b5000000-0000-0000-0000-000000000105'::UUID, 'استعلام', 5, '#22c55e', 48, false);

-- Categories for Finance (فئات الخدمات المالية)
INSERT INTO template_finance.ticket_categories (id, name, description, parent_id) VALUES
    -- Accounts (الحسابات)
    ('b5000000-0000-0000-0000-000000000201'::UUID, 'الحسابات', 'خدمات الحسابات المصرفية', NULL),
    ('b5000000-0000-0000-0000-000000000202'::UUID, 'فتح حساب', 'طلبات حساب جديد', 'b5000000-0000-0000-0000-000000000201'::UUID),
    ('b5000000-0000-0000-0000-000000000203'::UUID, 'إغلاق حساب', 'طلبات إغلاق الحساب', 'b5000000-0000-0000-0000-000000000201'::UUID),
    ('b5000000-0000-0000-0000-000000000204'::UUID, 'طلب كشف حساب', 'كشوفات الحساب', 'b5000000-0000-0000-0000-000000000201'::UUID),
    ('b5000000-0000-0000-0000-000000000205'::UUID, 'تحديث بيانات الحساب', 'تحديث تفاصيل الحساب', 'b5000000-0000-0000-0000-000000000201'::UUID),
    ('b5000000-0000-0000-0000-000000000206'::UUID, 'حساب مشترك', 'مسائل الحساب المشترك', 'b5000000-0000-0000-0000-000000000201'::UUID),
    -- Cards (البطاقات)
    ('b5000000-0000-0000-0000-000000000210'::UUID, 'البطاقات', 'بطاقات الائتمان والخصم', NULL),
    ('b5000000-0000-0000-0000-000000000211'::UUID, 'طلب بطاقة جديدة', 'طلبات بطاقة جديدة', 'b5000000-0000-0000-0000-000000000210'::UUID),
    ('b5000000-0000-0000-0000-000000000212'::UUID, 'بطاقة مفقودة/مسروقة', 'الإبلاغ عن بطاقة مفقودة أو مسروقة', 'b5000000-0000-0000-0000-000000000210'::UUID),
    ('b5000000-0000-0000-0000-000000000213'::UUID, 'تفعيل بطاقة', 'تفعيل بطاقة جديدة', 'b5000000-0000-0000-0000-000000000210'::UUID),
    ('b5000000-0000-0000-0000-000000000214'::UUID, 'حد الائتمان', 'تغييرات حد الائتمان', 'b5000000-0000-0000-0000-000000000210'::UUID),
    ('b5000000-0000-0000-0000-000000000215'::UUID, 'نزاع معاملة', 'النزاعات على المعاملات', 'b5000000-0000-0000-0000-000000000210'::UUID),
    ('b5000000-0000-0000-0000-000000000216'::UUID, 'مشاكل الرقم السري (PIN)', 'إعادة تعيين أو مشاكل الرقم السري', 'b5000000-0000-0000-0000-000000000210'::UUID),
    -- Loans (القروض)
    ('b5000000-0000-0000-0000-000000000220'::UUID, 'القروض', 'منتجات وخدمات القروض', NULL),
    ('b5000000-0000-0000-0000-000000000221'::UUID, 'طلب قرض', 'التقدم بطلب للحصول على قرض', 'b5000000-0000-0000-0000-000000000220'::UUID),
    ('b5000000-0000-0000-0000-000000000222'::UUID, 'حالة الطلب', 'التحقق من حالة طلب القرض', 'b5000000-0000-0000-0000-000000000220'::UUID),
    ('b5000000-0000-0000-0000-000000000223'::UUID, 'مشاكل الدفع', 'مشاكل سداد القرض', 'b5000000-0000-0000-0000-000000000220'::UUID),
    ('b5000000-0000-0000-0000-000000000224'::UUID, 'طلب سداد مبكر', 'استفسار عن سداد القرض بالكامل', 'b5000000-0000-0000-0000-000000000220'::UUID),
    ('b5000000-0000-0000-0000-000000000225'::UUID, 'رهن عقاري', 'استفسارات القروض العقارية', 'b5000000-0000-0000-0000-000000000220'::UUID),
    -- Security (الأمان)
    ('b5000000-0000-0000-0000-000000000230'::UUID, 'الأمان', 'مسائل أمان الحساب', NULL),
    ('b5000000-0000-0000-0000-000000000231'::UUID, 'الإبلاغ عن احتيال', 'الإبلاغ عن نشاط احتيالي', 'b5000000-0000-0000-0000-000000000230'::UUID),
    ('b5000000-0000-0000-0000-000000000232'::UUID, 'نشاط مشبوه', 'الإبلاغ عن معاملات مشبوهة', 'b5000000-0000-0000-0000-000000000230'::UUID),
    ('b5000000-0000-0000-0000-000000000233'::UUID, 'حساب مغلق', 'فتح حساب مجمد', 'b5000000-0000-0000-0000-000000000230'::UUID),
    ('b5000000-0000-0000-0000-000000000234'::UUID, 'إعادة تعيين كلمة المرور', 'بيانات اعتماد الخدمات المصرفية عبر الإنترنت', 'b5000000-0000-0000-0000-000000000230'::UUID),
    ('b5000000-0000-0000-0000-000000000235'::UUID, 'التحقق من الهوية', 'اعرف عميلك والتحقق', 'b5000000-0000-0000-0000-000000000230'::UUID),
    -- Transactions (المعاملات)
    ('b5000000-0000-0000-0000-000000000240'::UUID, 'المعاملات', 'مشاكل الدفع والتحويل', NULL),
    ('b5000000-0000-0000-0000-000000000241'::UUID, 'تحويل بنكي', 'استفسارات التحويلات البنكية (Wire)', 'b5000000-0000-0000-0000-000000000240'::UUID),
    ('b5000000-0000-0000-0000-000000000242'::UUID, 'فشل معاملة', 'لم تتم معالجة المعاملة', 'b5000000-0000-0000-0000-000000000240'::UUID),
    ('b5000000-0000-0000-0000-000000000243'::UUID, 'تحويل دولي', 'المدفوعات عبر الحدود', 'b5000000-0000-0000-0000-000000000240'::UUID),
    ('b5000000-0000-0000-0000-000000000244'::UUID, 'إيداع مباشر', 'إعداد الإيداع المباشر', 'b5000000-0000-0000-0000-000000000240'::UUID),
    ('b5000000-0000-0000-0000-000000000245'::UUID, 'سداد الفواتير', 'مشاكل دفع الفواتير', 'b5000000-0000-0000-0000-000000000240'::UUID),
    -- Digital Banking (الخدمات المصرفية الرقمية)
    ('b5000000-0000-0000-0000-000000000250'::UUID, 'الخدمات المصرفية الرقمية', 'خدمات الإنترنت والجوال', NULL),
    ('b5000000-0000-0000-0000-000000000251'::UUID, 'تطبيق الجوال', 'مشاكل تطبيق الخدمات المصرفية عبر الجوال', 'b5000000-0000-0000-0000-000000000250'::UUID),
    ('b5000000-0000-0000-0000-000000000252'::UUID, 'الخدمات المصرفية عبر الإنترنت', 'مشاكل الوصول إلى الموقع', 'b5000000-0000-0000-0000-000000000250'::UUID),
    ('b5000000-0000-0000-0000-000000000253'::UUID, 'تحويل الأفراد (P2P)', 'المدفوعات من نظير إلى نظير', 'b5000000-0000-0000-0000-000000000250'::UUID),
    ('b5000000-0000-0000-0000-000000000254'::UUID, 'تنبيهات', 'تنبيهات وإشعارات الحساب', 'b5000000-0000-0000-0000-000000000250'::UUID);

-- =====================================================
-- REGISTER TEMPLATE
-- تسجيل القالب
-- =====================================================

INSERT INTO public.tenant_templates (
    id, name, slug, schema_name, description, industry, icon, 
    is_default, is_active, seed_data_tables, metadata
) VALUES (
    'b5000000-0000-0000-0000-000000000100'::UUID,
    'الخدمات المالية والمصرفية',
    'finance',
    'template_finance',
    'قالب دعم مصرفي شامل للمؤسسات المالية. يشمل خدمات الحسابات، ودعم البطاقات، وخدمات القروض، ومنع الاحتيال، والخدمات المصرفية الرقمية.',
    'finance',
    'landmark',
    false,
    true,
    ARRAY['teams', 'ticket_priorities', 'ticket_categories']::TEXT[],
    jsonb_build_object(
        'version', '1.0',
        'created_by', 'system',
        'features', ARRAY['tickets', 'teams', 'categories', 'priorities', 'pci_compliance'],
        'target_audience', ARRAY['banks', 'credit_unions', 'fintech', 'financial_services']
    )
) ON CONFLICT (slug) DO NOTHING;

-- Verification
DO $$ 
BEGIN 
    RAISE NOTICE '✅ Template created successfully ===';
END $$;