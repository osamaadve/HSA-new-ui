-- =====================================================
-- SOFTWARE COMPANY TEMPLATE SCHEMA
-- مخطط قالب شركة البرمجيات
-- =====================================================
-- Creates a software company template with tech industry
-- seed data for software and SaaS organizations.
-- ينشئ قالباً لشركات البرمجيات مع بيانات تلقيم لصناعة التقنية
-- لمؤسسات البرمجيات ومنتجات (SaaS).
-- =====================================================

-- =====================================================
-- STEP 1: CREATE SOFTWARE TEMPLATE SCHEMA
-- الخطوة 1: إنشاء مخطط قالب البرمجيات
-- =====================================================

CREATE SCHEMA IF NOT EXISTS template_software;

COMMENT ON SCHEMA template_software IS 'مخطط قالب شركة البرمجيات مع بيانات تلقيم لصناعة التقنية';

-- =====================================================
-- STEP 2: CREATE TABLES (Same structure as template)
-- الخطوة 2: إنشاء الجداول (نفس هيكل القالب)
-- (تم الاحتفاظ بهياكل الجداول باللغة الإنجليزية كما طلبت)
-- =====================================================

-- 2.1 TEAMS TABLE (جدول الفِرَق)
CREATE TABLE template_software.teams (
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

CREATE INDEX idx_software_teams_name ON template_software.teams(name);
CREATE INDEX idx_software_teams_is_active ON template_software.teams(is_active) WHERE is_active = true;

-- 2.2 USERS TABLE (جدول المستخدمين)
CREATE TABLE template_software.users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    auth_user_id UUID NOT NULL,
    email VARCHAR(255) NOT NULL,
    full_name VARCHAR(255),
    role VARCHAR(50) NOT NULL DEFAULT 'customer'
        CHECK (role IN ('system_admin', 'support_manager', 'support_agent', 'customer')),
    team_id UUID REFERENCES template_software.teams(id) ON DELETE SET NULL,
    avatar_url TEXT,
    is_active BOOLEAN DEFAULT true NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

CREATE INDEX idx_software_users_auth_user_id ON template_software.users(auth_user_id);
CREATE INDEX idx_software_users_email ON template_software.users(email);
CREATE INDEX idx_software_users_team_id ON template_software.users(team_id);

-- 2.3 TICKET PRIORITIES TABLE (جدول أولويات التذاكر)
CREATE TABLE template_software.ticket_priorities (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(50) NOT NULL,
    level INTEGER NOT NULL,
    color VARCHAR(7),
    response_time_hours INTEGER NOT NULL DEFAULT 4,
    is_default BOOLEAN DEFAULT false NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
    CONSTRAINT uq_software_ticket_priorities_name UNIQUE (name),
    CONSTRAINT uq_software_ticket_priorities_level UNIQUE (level)
);

-- 2.4 TICKET CATEGORIES TABLE (جدول فئات التذاكر)
CREATE TABLE template_software.ticket_categories (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(100) NOT NULL,
    description TEXT,
    parent_id UUID REFERENCES template_software.ticket_categories(id) ON DELETE SET NULL,
    is_active BOOLEAN DEFAULT true NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

CREATE INDEX idx_software_ticket_categories_parent_id ON template_software.ticket_categories(parent_id);

-- 2.5 TICKETS TABLE (جدول التذاكر)
CREATE TABLE template_software.tickets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    ticket_number SERIAL,
    subject VARCHAR(255) NOT NULL,
    description TEXT,
    status VARCHAR(50) NOT NULL DEFAULT 'open'
        CHECK (status IN ('open', 'in_progress', 'pending', 'resolved', 'closed')),
    priority_id UUID REFERENCES template_software.ticket_priorities(id) ON DELETE SET NULL,
    category_id UUID REFERENCES template_software.ticket_categories(id) ON DELETE SET NULL,
    requester_id UUID REFERENCES template_software.users(id) ON DELETE SET NULL,
    assignee_id UUID REFERENCES template_software.users(id) ON DELETE SET NULL,
    team_id UUID REFERENCES template_software.teams(id) ON DELETE SET NULL,
    source VARCHAR(50) DEFAULT 'web' CHECK (source IN ('web', 'email', 'api', 'chat', 'phone')),
    tags TEXT[] DEFAULT ARRAY[]::TEXT[],
    metadata JSONB DEFAULT '{}' NOT NULL,
    due_date TIMESTAMPTZ,
    first_response_at TIMESTAMPTZ,
    resolved_at TIMESTAMPTZ,
    closed_at TIMESTAMPTZ,
    sla_deadline TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

CREATE INDEX idx_software_tickets_status ON template_software.tickets(status);
CREATE INDEX idx_software_tickets_priority_id ON template_software.tickets(priority_id);
CREATE INDEX idx_software_tickets_category_id ON template_software.tickets(category_id);

-- 2.6 TICKET MESSAGES TABLE (جدول رسائل التذاكر)
CREATE TABLE template_software.ticket_messages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    ticket_id UUID NOT NULL REFERENCES template_software.tickets(id) ON DELETE CASCADE,
    sender_id UUID NOT NULL REFERENCES template_software.users(id) ON DELETE CASCADE,
    content TEXT NOT NULL,
    is_internal BOOLEAN DEFAULT false NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

CREATE INDEX idx_software_ticket_messages_ticket_id ON template_software.ticket_messages(ticket_id);

-- 2.7 ATTACHMENTS TABLE (جدول المرفقات)
CREATE TABLE template_software.attachments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    ticket_id UUID REFERENCES template_software.tickets(id) ON DELETE CASCADE,
    message_id UUID REFERENCES template_software.ticket_messages(id) ON DELETE CASCADE,
    file_name VARCHAR(255) NOT NULL,
    file_path TEXT NOT NULL,
    file_size BIGINT NOT NULL,
    mime_type VARCHAR(100) NOT NULL,
    uploaded_by UUID NOT NULL REFERENCES template_software.users(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
    CONSTRAINT chk_software_attachment_parent CHECK (ticket_id IS NOT NULL OR message_id IS NOT NULL)
);

-- =====================================================
-- STEP 3: CREATE TRIGGERS
-- الخطوة 3: إنشاء المشغلات
-- =====================================================

CREATE TRIGGER update_software_teams_updated_at
    BEFORE UPDATE ON template_software.teams
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_software_users_updated_at
    BEFORE UPDATE ON template_software.users
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_software_tickets_updated_at
    BEFORE UPDATE ON template_software.tickets
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- =====================================================
-- STEP 4: SEED SOFTWARE COMPANY DATA
-- الخطوة 4: تلقيم البيانات الخاصة بشركة البرمجيات
-- =====================================================

-- 4.1 Software Company Teams (فِرَق شركة البرمجيات)
INSERT INTO template_software.teams (id, name, description, settings) VALUES
    ('e1000000-0000-0000-0000-000000000001'::UUID, 'الهندسة والتطوير', 'تطوير المنتج الأساسي وإصلاح الأخطاء البرمجية',
    '{"distribution_method": "load_balanced", "max_tickets_per_agent": 8, "auto_assign": true, "expertise_required": true}'::JSONB),
    ('e1000000-0000-0000-0000-000000000002'::UUID, 'نجاح العملاء', 'إعداد العملاء الجدد وإدارة الحسابات',
    '{"distribution_method": "round_robin", "max_tickets_per_agent": 25, "auto_assign": true}'::JSONB),
    ('e1000000-0000-0000-0000-000000000003'::UUID, 'الدعم الفني', 'استكشاف الأخطاء الفنية وتقديم المساعدة',
    '{"distribution_method": "round_robin", "max_tickets_per_agent": 15, "auto_assign": true}'::JSONB),
    ('e1000000-0000-0000-0000-000000000004'::UUID, 'عمليات التطوير (DevOps)', 'مشاكل البنية التحتية والنشر والمنصة',
    '{"distribution_method": "load_balanced", "max_tickets_per_agent": 10, "auto_assign": true}'::JSONB),
    ('e1000000-0000-0000-0000-000000000005'::UUID, 'فريق ضمان الجودة (QA)', 'ضمان الجودة والاختبار',
    '{"distribution_method": "round_robin", "max_tickets_per_agent": 12, "auto_assign": true}'::JSONB),
    ('e1000000-0000-0000-0000-000000000006'::UUID, 'الأمن السيبراني', 'حوادث الأمن وتقارير الثغرات الأمنية',
    '{"distribution_method": "manual", "max_tickets_per_agent": 5, "auto_assign": false, "priority_boost": true}'::JSONB),
    ('e1000000-0000-0000-0000-000000000007'::UUID, 'المنتج', 'طلبات الميزات الجديدة وملاحظات المنتج',
    '{"distribution_method": "round_robin", "max_tickets_per_agent": 30, "auto_assign": true}'::JSONB),
    ('e1000000-0000-0000-0000-000000000008'::UUID, 'دعم الفواتير', 'مشاكل الاشتراكات والدفع',
    '{"distribution_method": "round_robin", "max_tickets_per_agent": 20, "auto_assign": true}'::JSONB);

-- 4.2 Software Company Ticket Priorities (أولويات تذاكر شركة البرمجيات)
INSERT INTO template_software.ticket_priorities (id, name, level, color, response_time_hours, is_default) VALUES
    ('e2000000-0000-0000-0000-000000000001'::UUID, 'P0 - حرج', 1, '#dc2626', 1, false),
    ('e2000000-0000-0000-0000-000000000002'::UUID, 'P1 - مرتفع', 2, '#ea580c', 4, false),
    ('e2000000-0000-0000-0000-000000000003'::UUID, 'P2 - متوسط', 3, '#f59e0b', 8, true),
    ('e2000000-0000-0000-0000-000000000004'::UUID, 'P3 - منخفض', 4, '#3b82f6', 24, false),
    ('e2000000-0000-0000-0000-000000000005'::UUID, 'P4 - ثانوي', 5, '#10b981', 72, false);

-- 4.3 Software Company Ticket Categories (فئات تذاكر شركة البرمجيات)
INSERT INTO template_software.ticket_categories (id, name, description, parent_id, is_active) VALUES
    -- Main Categories (الفئات الرئيسية)
    ('e3000000-0000-0000-0000-000000000001'::UUID, 'تقرير خطأ برمجي', 'أخطاء وعيوب البرامج', NULL, true),
    ('e3000000-0000-0000-0000-000000000002'::UUID, 'طلب ميزة', 'اقتراحات وتحسينات الميزات الجديدة', NULL, true),
    ('e3000000-0000-0000-0000-000000000003'::UUID, 'الدعم التقني', 'المساعدة في استخدام المنتج', NULL, true),
    ('e3000000-0000-0000-0000-000000000004'::UUID, 'الحساب والفواتير', 'إدارة الحساب والفواتير', NULL, true),
    ('e3000000-0000-0000-0000-000000000005'::UUID, 'الأمن', 'المخاوف الأمنية والثغرات', NULL, true),
    ('e3000000-0000-0000-0000-000000000006'::UUID, 'التوثيق', 'الوثائق والأدلة وقاعدة المعرفة', NULL, true),
    ('e3000000-0000-0000-0000-000000000007'::UUID, 'التكامل', 'API وتكاملات الطرف الثالث', NULL, true),
    ('e3000000-0000-0000-0000-000000000008'::UUID, 'الأداء', 'مشاكل السرعة والأداء', NULL, true),
    -- Bug Report Sub-categories (فئات فرعية لتقرير الأخطاء)
    ('e3000000-0000-0000-0000-000000000011'::UUID, 'خطأ في واجهة المستخدم (UI/UX)', 'مشاكل مرئية ومشكلات الواجهة', 'e3000000-0000-0000-0000-000000000001'::UUID, true),
    ('e3000000-0000-0000-0000-000000000012'::UUID, 'مشكلة في البيانات', 'تلف أو فقدان البيانات', 'e3000000-0000-0000-0000-000000000001'::UUID, true),
    ('e3000000-0000-0000-0000-000000000013'::UUID, 'تعطل/خطأ', 'تعطل أو أخطاء في التطبيق', 'e3000000-0000-0000-0000-000000000001'::UUID, true),
    ('e3000000-0000-0000-0000-000000000014'::UUID, 'خطأ في واجهة برمجية (API)', 'مشاكل في نقاط نهاية API', 'e3000000-0000-0000-0000-000000000001'::UUID, true),
    -- Feature Request Sub-categories (فئات فرعية لطلب الميزات)
    ('e3000000-0000-0000-0000-000000000021'::UUID, 'ميزة جديدة', 'وظيفة جديدة بالكامل', 'e3000000-0000-0000-0000-000000000002'::UUID, true),
    ('e3000000-0000-0000-0000-000000000022'::UUID, 'تحسين', 'تحسين ميزة موجودة', 'e3000000-0000-0000-0000-000000000002'::UUID, true),
    ('e3000000-0000-0000-0000-000000000023'::UUID, 'تحسين الواجهة', 'تحسين واجهة المستخدم', 'e3000000-0000-0000-0000-000000000002'::UUID, true),
    -- Technical Support Sub-categories (فئات فرعية للدعم التقني)
    ('e3000000-0000-0000-0000-000000000031'::UUID, 'كيفية الاستخدام', 'أسئلة حول الاستخدام', 'e3000000-0000-0000-0000-000000000003'::UUID, true),
    ('e3000000-0000-0000-0000-000000000032'::UUID, 'التكوين', 'المساعدة في الإعداد والتكوين', 'e3000000-0000-0000-0000-000000000003'::UUID, true),
    ('e3000000-0000-0000-0000-000000000033'::UUID, 'استكشاف الأخطاء', 'تصحيح أخطاء ومشاكل فنية', 'e3000000-0000-0000-0000-000000000003'::UUID, true),
    -- Security Sub-categories (فئات فرعية للأمن)
    ('e3000000-0000-0000-0000-000000000051'::UUID, 'تقرير ثغرة أمنية', 'الكشف عن ثغرة أمنية', 'e3000000-0000-0000-0000-000000000005'::UUID, true),
    ('e3000000-0000-0000-0000-000000000052'::UUID, 'مشكلة وصول', 'مشاكل المصادقة/التفويض', 'e3000000-0000-0000-0000-000000000005'::UUID, true),
    ('e3000000-0000-0000-0000-000000000053'::UUID, 'خصوصية البيانات', 'مخاوف بشأن الخصوصية', 'e3000000-0000-0000-0000-000000000005'::UUID, true);

-- =====================================================
-- STEP 5: REGISTER TEMPLATE
-- الخطوة 5: تسجيل القالب
-- =====================================================

INSERT INTO public.tenant_templates (
    id,
    name,
    slug,
    schema_name,
    description,
    industry,
    icon,
    is_default,
    is_active,
    seed_data_tables,
    metadata
) VALUES (
    'e0000000-0000-0000-0000-000000000001'::UUID,
    'البرمجيات وخدمة (SaaS)',
    'software',
    'template_software',
    'قالب دعم يركز على التكنولوجيا لشركات البرمجيات ومنتجات (SaaS). يضم فِرقاً متخصصة للهندسة، عمليات التطوير (DevOps)، الأمن، ضمان الجودة، ونجاح العملاء. يتميز بمستويات أولوية تطابق تصنيفات الخطورة القياسية (P0-P4) وفئات شاملة لتتبع الأخطاء والميزات.',
    'technology',
    'code-2',
    false,
    true,
    ARRAY['teams', 'ticket_priorities', 'ticket_categories']::TEXT[],
    jsonb_build_object(
        'version', '1.0',
        'created_by', 'system',
        'features', ARRAY['bug_tracking', 'feature_requests', 'security_response', 'api_support', 'severity_levels'],
        'recommended_for', ARRAY['saas', 'software_companies', 'tech_startups', 'developers', 'it_services']
    )
) ON CONFLICT (slug) DO UPDATE SET
    name = EXCLUDED.name,
    description = EXCLUDED.description,
    metadata = EXCLUDED.metadata,
    updated_at = NOW();

-- =====================================================
-- STEP 6: GRANT PERMISSIONS
-- الخطوة 6: منح الصلاحيات
-- =====================================================

GRANT USAGE ON SCHEMA template_software TO authenticated;
GRANT ALL ON ALL TABLES IN SCHEMA template_software TO authenticated;
GRANT ALL ON ALL SEQUENCES IN SCHEMA template_software TO authenticated;

GRANT ALL ON SCHEMA template_software TO service_role;
GRANT ALL ON ALL TABLES IN SCHEMA template_software TO service_role;
GRANT ALL ON ALL SEQUENCES IN SCHEMA template_software TO service_role;

-- =====================================================
-- STEP 7: VERIFICATION
-- الخطوة 7: التحقق
-- =====================================================

DO $$
DECLARE
    team_count INTEGER;
    priority_count INTEGER;
    category_count INTEGER;
BEGIN
    SELECT COUNT(*) INTO team_count FROM template_software.teams;
    SELECT COUNT(*) INTO priority_count FROM template_software.ticket_priorities;
    SELECT COUNT(*) INTO category_count FROM template_software.ticket_categories;
    
    RAISE NOTICE '=== اكتمل إعداد قالب البرمجيات ===';
    RAISE NOTICE 'الفرق: %', team_count;
    RAISE NOTICE 'الأولويات: %', priority_count;
    RAISE NOTICE 'الفئات: %', category_count;
END $$;