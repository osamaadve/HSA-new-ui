-- =====================================================
-- HOSPITAL TEMPLATE SCHEMA
-- مخطط قالب المستشفى
-- =====================================================
-- Creates a hospital-specific template with medical
-- industry seed data for healthcare organizations.
-- ينشئ قالباً خاصاً بالمستشفيات مع بيانات تلقيم صناعية طبية
-- لمؤسسات الرعاية الصحية.
-- =====================================================

-- =====================================================
-- STEP 1: CREATE HOSPITAL TEMPLATE SCHEMA
-- الخطوة 1: إنشاء مخطط قالب المستشفى
-- =====================================================

CREATE SCHEMA IF NOT EXISTS template_hospital;

COMMENT ON SCHEMA template_hospital IS 'مخطط قالب المستشفى مع بيانات تلقيم خاصة بالرعاية الصحية';

-- =====================================================
-- STEP 2: CREATE TABLES (Same structure as template)
-- الخطوة 2: إنشاء الجداول (نفس هيكل القالب)
-- =====================================================

-- 2.1 TEAMS TABLE (جدول الفِرَق)
CREATE TABLE template_hospital.teams (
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

CREATE INDEX idx_hospital_teams_name ON template_hospital.teams(name);
CREATE INDEX idx_hospital_teams_is_active ON template_hospital.teams(is_active) WHERE is_active = true;

-- 2.2 USERS TABLE (جدول المستخدمين)
CREATE TABLE template_hospital.users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    auth_user_id UUID NOT NULL,
    email VARCHAR(255) NOT NULL,
    full_name VARCHAR(255),
    role VARCHAR(50) NOT NULL DEFAULT 'customer'
        CHECK (role IN ('system_admin', 'support_manager', 'support_agent', 'customer')),
    team_id UUID REFERENCES template_hospital.teams(id) ON DELETE SET NULL,
    avatar_url TEXT,
    is_active BOOLEAN DEFAULT true NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

CREATE INDEX idx_hospital_users_auth_user_id ON template_hospital.users(auth_user_id);
CREATE INDEX idx_hospital_users_email ON template_hospital.users(email);
CREATE INDEX idx_hospital_users_team_id ON template_hospital.users(team_id);

-- 2.3 TICKET PRIORITIES TABLE (جدول أولويات التذاكر)
CREATE TABLE template_hospital.ticket_priorities (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(50) NOT NULL,
    level INTEGER NOT NULL,
    color VARCHAR(7),
    response_time_hours INTEGER NOT NULL DEFAULT 4,
    is_default BOOLEAN DEFAULT false NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
    CONSTRAINT uq_hospital_ticket_priorities_name UNIQUE (name),
    CONSTRAINT uq_hospital_ticket_priorities_level UNIQUE (level)
);

-- 2.4 TICKET CATEGORIES TABLE (جدول فئات التذاكر)
CREATE TABLE template_hospital.ticket_categories (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(100) NOT NULL,
    description TEXT,
    parent_id UUID REFERENCES template_hospital.ticket_categories(id) ON DELETE SET NULL,
    is_active BOOLEAN DEFAULT true NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

CREATE INDEX idx_hospital_ticket_categories_parent_id ON template_hospital.ticket_categories(parent_id);

-- 2.5 TICKETS TABLE (جدول التذاكر)
CREATE TABLE template_hospital.tickets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    ticket_number SERIAL,
    subject VARCHAR(255) NOT NULL,
    description TEXT,
    status VARCHAR(50) NOT NULL DEFAULT 'open'
        CHECK (status IN ('open', 'in_progress', 'pending', 'resolved', 'closed')),
    priority_id UUID REFERENCES template_hospital.ticket_priorities(id) ON DELETE SET NULL,
    category_id UUID REFERENCES template_hospital.ticket_categories(id) ON DELETE SET NULL,
    requester_id UUID REFERENCES template_hospital.users(id) ON DELETE SET NULL,
    assignee_id UUID REFERENCES template_hospital.users(id) ON DELETE SET NULL,
    team_id UUID REFERENCES template_hospital.teams(id) ON DELETE SET NULL,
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

CREATE INDEX idx_hospital_tickets_status ON template_hospital.tickets(status);
CREATE INDEX idx_hospital_tickets_priority_id ON template_hospital.tickets(priority_id);
CREATE INDEX idx_hospital_tickets_category_id ON template_hospital.tickets(category_id);

-- 2.6 TICKET MESSAGES TABLE (جدول رسائل التذاكر)
CREATE TABLE template_hospital.ticket_messages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    ticket_id UUID NOT NULL REFERENCES template_hospital.tickets(id) ON DELETE CASCADE,
    sender_id UUID NOT NULL REFERENCES template_hospital.users(id) ON DELETE CASCADE,
    content TEXT NOT NULL,
    is_internal BOOLEAN DEFAULT false NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

CREATE INDEX idx_hospital_ticket_messages_ticket_id ON template_hospital.ticket_messages(ticket_id);

-- 2.7 ATTACHMENTS TABLE (جدول المرفقات)
CREATE TABLE template_hospital.attachments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    ticket_id UUID REFERENCES template_hospital.tickets(id) ON DELETE CASCADE,
    message_id UUID REFERENCES template_hospital.ticket_messages(id) ON DELETE CASCADE,
    file_name VARCHAR(255) NOT NULL,
    file_path TEXT NOT NULL,
    file_size BIGINT NOT NULL,
    mime_type VARCHAR(100) NOT NULL,
    uploaded_by UUID NOT NULL REFERENCES template_hospital.users(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
    CONSTRAINT chk_hospital_attachment_parent CHECK (ticket_id IS NOT NULL OR message_id IS NOT NULL)
);

-- =====================================================
-- STEP 3: CREATE TRIGGERS
-- الخطوة 3: إنشاء المشغلات
-- =====================================================

CREATE TRIGGER update_hospital_teams_updated_at
    BEFORE UPDATE ON template_hospital.teams
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_hospital_users_updated_at
    BEFORE UPDATE ON template_hospital.users
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_hospital_tickets_updated_at
    BEFORE UPDATE ON template_hospital.tickets
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- =====================================================
-- STEP 4: SEED HOSPITAL-SPECIFIC DATA
-- الخطوة 4: تلقيم البيانات الخاصة بالمستشفى
-- =====================================================

-- 4.1 Hospital Teams (فِرَق المستشفى)
INSERT INTO template_hospital.teams (id, name, description, settings) VALUES
    ('c1000000-0000-0000-0000-000000000001'::UUID, 'قسم الطوارئ', 'يتعامل مع استفسارات المرضى العاجلة والطارئة', 
    '{"distribution_method": "load_balanced", "max_tickets_per_agent": 10, "auto_assign": true, "priority_boost": true}'::JSONB),
    ('c1000000-0000-0000-0000-000000000002'::UUID, 'خدمات العيادات الخارجية', 'يدير مواعيد العيادات الخارجية والمتابعات',
    '{"distribution_method": "round_robin", "max_tickets_per_agent": 25, "auto_assign": true}'::JSONB),
    ('c1000000-0000-0000-0000-000000000003'::UUID, 'الرعاية الداخلية للمرضى', 'يتعامل مع قبول المرضى الداخليين واستفسارات الأجنحة',
    '{"distribution_method": "round_robin", "max_tickets_per_agent": 20, "auto_assign": true}'::JSONB),
    ('c1000000-0000-0000-0000-000000000004'::UUID, 'السجلات الطبية', 'يدير سجلات المرضى وطلبات التوثيق',
    '{"distribution_method": "round_robin", "max_tickets_per_agent": 30, "auto_assign": true}'::JSONB),
    ('c1000000-0000-0000-0000-000000000005'::UUID, 'الفواتير والتأمين', 'يتعامل مع استفسارات الفواتير ومطالبات التأمين',
    '{"distribution_method": "round_robin", "max_tickets_per_agent": 25, "auto_assign": true}'::JSONB),
    ('c1000000-0000-0000-0000-000000000006'::UUID, 'الصيدلية', 'تدير استفسارات الوصفات الطبية وطلبات الأدوية',
    '{"distribution_method": "round_robin", "max_tickets_per_agent": 20, "auto_assign": true}'::JSONB);

-- 4.2 Hospital Ticket Priorities (أولويات تذاكر المستشفى)
INSERT INTO template_hospital.ticket_priorities (id, name, level, color, response_time_hours, is_default) VALUES
    ('c2000000-0000-0000-0000-000000000001'::UUID, 'مهدد للحياة', 1, '#dc2626', 0.25, false),
    ('c2000000-0000-0000-0000-000000000002'::UUID, 'طبي عاجل', 2, '#ea580c', 1, false),
    ('c2000000-0000-0000-0000-000000000003'::UUID, 'أولوية عالية', 3, '#f59e0b', 4, true),
    ('c2000000-0000-0000-0000-000000000004'::UUID, 'قياسي', 4, '#3b82f6', 8, false),
    ('c2000000-0000-0000-0000-000000000005'::UUID, 'أولوية منخفضة', 5, '#10b981', 24, false);

-- 4.3 Hospital Ticket Categories (فئات تذاكر المستشفى)
INSERT INTO template_hospital.ticket_categories (id, name, description, parent_id, is_active) VALUES
    -- Main Categories (الفئات الرئيسية)
    ('c3000000-0000-0000-0000-000000000001'::UUID, 'رعاية المرضى', 'القضايا المتعلقة بعلاج ورعاية المرضى', NULL, true),
    ('c3000000-0000-0000-0000-000000000002'::UUID, 'المواعيد', 'الجدولة وإدارة المواعيد', NULL, true),
    ('c3000000-0000-0000-0000-000000000003'::UUID, 'السجلات الطبية', 'سجلات المرضى والتوثيق', NULL, true),
    ('c3000000-0000-0000-0000-000000000004'::UUID, 'الفواتير والتأمين', 'المسائل المالية والتأمينية', NULL, true),
    ('c3000000-0000-0000-0000-000000000005'::UUID, 'الصيدلية', 'خدمات الأدوية والوصفات الطبية', NULL, true),
    ('c3000000-0000-0000-0000-000000000006'::UUID, 'المعدات والمرافق', 'قضايا المعدات الطبية والمرافق', NULL, true),
    ('c3000000-0000-0000-0000-000000000007'::UUID, 'المختبر والتشخيص', 'خدمات المختبر والتشخيص', NULL, true),
    -- Sub-categories for Patient Care (فئات فرعية لرعاية المرضى)
    ('c3000000-0000-0000-0000-000000000011'::UUID, 'أسئلة حول العلاج', 'أسئلة حول العلاج الجاري', 'c3000000-0000-0000-0000-000000000001'::UUID, true),
    ('c3000000-0000-0000-0000-000000000012'::UUID, 'مخاوف بشأن الأدوية', 'مخاوف بشأن الأدوية الموصوفة', 'c3000000-0000-0000-0000-000000000001'::UUID, true),
    ('c3000000-0000-0000-0000-000000000013'::UUID, 'متابعة ما بعد الخروج', 'المتابعة بعد الخروج من المستشفى', 'c3000000-0000-0000-0000-000000000001'::UUID, true),
    -- Sub-categories for Appointments (فئات فرعية للمواعيد)
    ('c3000000-0000-0000-0000-000000000021'::UUID, 'موعد جديد', 'جدولة موعد جديد', 'c3000000-0000-0000-0000-000000000002'::UUID, true),
    ('c3000000-0000-0000-0000-000000000022'::UUID, 'إعادة جدولة', 'تغيير موعد حالي', 'c3000000-0000-0000-0000-000000000002'::UUID, true),
    ('c3000000-0000-0000-0000-000000000023'::UUID, 'إلغاء', 'إلغاء موعد', 'c3000000-0000-0000-0000-000000000002'::UUID, true);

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
    'c0000000-0000-0000-0000-000000000001'::UUID,
    'المستشفى والرعاية الصحية',
    'hospital',
    'template_hospital',
    'قالب دعم رعاية صحية شامل يضم فرقاً متخصصة للطوارئ، العيادات الخارجية، الرعاية الداخلية، السجلات الطبية، الفواتير، والصيدلية. يتضمن اتفاقيات مستوى خدمة (SLAs) ذات أولوية طبية وفئات تذاكر خاصة بالرعاية الصحية.',
    'healthcare',
    'heart-pulse',
    false,
    true,
    ARRAY['teams', 'ticket_priorities', 'ticket_categories']::TEXT[],
    jsonb_build_object(
        'version', '1.0',
        'created_by', 'system',
        'features', ARRAY['hipaa_ready', 'medical_priorities', 'multi_department'],
        'recommended_for', ARRAY['hospitals', 'clinics', 'medical_centers', 'healthcare_providers']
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

GRANT USAGE ON SCHEMA template_hospital TO authenticated;
GRANT ALL ON ALL TABLES IN SCHEMA template_hospital TO authenticated;
GRANT ALL ON ALL SEQUENCES IN SCHEMA template_hospital TO authenticated;

GRANT ALL ON SCHEMA template_hospital TO service_role;
GRANT ALL ON ALL TABLES IN SCHEMA template_hospital TO service_role;
GRANT ALL ON ALL SEQUENCES IN SCHEMA template_hospital TO service_role;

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
    SELECT COUNT(*) INTO team_count FROM template_hospital.teams;
    SELECT COUNT(*) INTO priority_count FROM template_hospital.ticket_priorities;
    SELECT COUNT(*) INTO category_count FROM template_hospital.ticket_categories;
    
    RAISE NOTICE '=== اكتمل إعداد قالب المستشفى ===';
    RAISE NOTICE 'الفرق: %', team_count;
    RAISE NOTICE 'الأولويات: %', priority_count;
    RAISE NOTICE 'الفئات: %', category_count;
END $$;