-- =====================================================
-- HOTEL TEMPLATE SCHEMA
-- مخطط قالب الفندق
-- =====================================================
-- Creates a hotel-specific template with hospitality
-- industry seed data for hotels and resorts.
-- ينشئ قالباً خاصاً بالفنادق مع بيانات تلقيم صناعية ضيافية
-- للفنادق والمنتجعات.
-- =====================================================

-- =====================================================
-- STEP 1: CREATE HOTEL TEMPLATE SCHEMA
-- الخطوة 1: إنشاء مخطط قالب الفندق
-- =====================================================

CREATE SCHEMA IF NOT EXISTS template_hotel;

COMMENT ON SCHEMA template_hotel IS 'مخطط قالب الفندق مع بيانات تلقيم خاصة بالضيافة';

-- =====================================================
-- STEP 2: CREATE TABLES (Same structure as template)
-- الخطوة 2: إنشاء الجداول (نفس هيكل القالب)
-- (تم حذف تعريفات الجداول المكررة للإيجاز، مع الإشارة إلى أن الهياكل لا تزال بالإنجليزية)
-- =====================================================

-- 2.1 TEAMS TABLE (جدول الفِرَق)
CREATE TABLE template_hotel.teams (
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

CREATE INDEX idx_hotel_teams_name ON template_hotel.teams(name);
CREATE INDEX idx_hotel_teams_is_active ON template_hotel.teams(is_active) WHERE is_active = true;

-- 2.2 USERS TABLE (جدول المستخدمين)
CREATE TABLE template_hotel.users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    auth_user_id UUID NOT NULL,
    email VARCHAR(255) NOT NULL,
    full_name VARCHAR(255),
    role VARCHAR(50) NOT NULL DEFAULT 'customer'
        CHECK (role IN ('system_admin', 'support_manager', 'support_agent', 'customer')),
    team_id UUID REFERENCES template_hotel.teams(id) ON DELETE SET NULL,
    avatar_url TEXT,
    is_active BOOLEAN DEFAULT true NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

CREATE INDEX idx_hotel_users_auth_user_id ON template_hotel.users(auth_user_id);
CREATE INDEX idx_hotel_users_email ON template_hotel.users(email);
CREATE INDEX idx_hotel_users_team_id ON template_hotel.users(team_id);

-- 2.3 TICKET PRIORITIES TABLE (جدول أولويات التذاكر)
CREATE TABLE template_hotel.ticket_priorities (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(50) NOT NULL,
    level INTEGER NOT NULL,
    color VARCHAR(7),
    response_time_hours INTEGER NOT NULL DEFAULT 4,
    is_default BOOLEAN DEFAULT false NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
    CONSTRAINT uq_hotel_ticket_priorities_name UNIQUE (name),
    CONSTRAINT uq_hotel_ticket_priorities_level UNIQUE (level)
);

-- 2.4 TICKET CATEGORIES TABLE (جدول فئات التذاكر)
CREATE TABLE template_hotel.ticket_categories (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(100) NOT NULL,
    description TEXT,
    parent_id UUID REFERENCES template_hotel.ticket_categories(id) ON DELETE SET NULL,
    is_active BOOLEAN DEFAULT true NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

CREATE INDEX idx_hotel_ticket_categories_parent_id ON template_hotel.ticket_categories(parent_id);

-- 2.5 TICKETS TABLE (جدول التذاكر)
CREATE TABLE template_hotel.tickets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    ticket_number SERIAL,
    subject VARCHAR(255) NOT NULL,
    description TEXT,
    status VARCHAR(50) NOT NULL DEFAULT 'open'
        CHECK (status IN ('open', 'in_progress', 'pending', 'resolved', 'closed')),
    priority_id UUID REFERENCES template_hotel.ticket_priorities(id) ON DELETE SET NULL,
    category_id UUID REFERENCES template_hotel.ticket_categories(id) ON DELETE SET NULL,
    requester_id UUID REFERENCES template_hotel.users(id) ON DELETE SET NULL,
    assignee_id UUID REFERENCES template_hotel.users(id) ON DELETE SET NULL,
    team_id UUID REFERENCES template_hotel.teams(id) ON DELETE SET NULL,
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

CREATE INDEX idx_hotel_tickets_status ON template_hotel.tickets(status);
CREATE INDEX idx_hotel_tickets_priority_id ON template_hotel.tickets(priority_id);
CREATE INDEX idx_hotel_tickets_category_id ON template_hotel.tickets(category_id);

-- 2.6 TICKET MESSAGES TABLE (جدول رسائل التذاكر)
CREATE TABLE template_hotel.ticket_messages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    ticket_id UUID NOT NULL REFERENCES template_hotel.tickets(id) ON DELETE CASCADE,
    sender_id UUID NOT NULL REFERENCES template_hotel.users(id) ON DELETE CASCADE,
    content TEXT NOT NULL,
    is_internal BOOLEAN DEFAULT false NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

CREATE INDEX idx_hotel_ticket_messages_ticket_id ON template_hotel.ticket_messages(ticket_id);

-- 2.7 ATTACHMENTS TABLE (جدول المرفقات)
CREATE TABLE template_hotel.attachments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    ticket_id UUID REFERENCES template_hotel.tickets(id) ON DELETE CASCADE,
    message_id UUID REFERENCES template_hotel.ticket_messages(id) ON DELETE CASCADE,
    file_name VARCHAR(255) NOT NULL,
    file_path TEXT NOT NULL,
    file_size BIGINT NOT NULL,
    mime_type VARCHAR(100) NOT NULL,
    uploaded_by UUID NOT NULL REFERENCES template_hotel.users(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
    CONSTRAINT chk_hotel_attachment_parent CHECK (ticket_id IS NOT NULL OR message_id IS NOT NULL)
);

-- =====================================================
-- STEP 3: CREATE TRIGGERS
-- الخطوة 3: إنشاء المشغلات
-- =====================================================

CREATE TRIGGER update_hotel_teams_updated_at
    BEFORE UPDATE ON template_hotel.teams
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_hotel_users_updated_at
    BEFORE UPDATE ON template_hotel.users
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_hotel_tickets_updated_at
    BEFORE UPDATE ON template_hotel.tickets
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- =====================================================
-- STEP 4: SEED HOTEL-SPECIFIC DATA
-- الخطوة 4: تلقيم البيانات الخاصة بالفندق
-- =====================================================

-- 4.1 Hotel Teams (فِرَق الفندق)
INSERT INTO template_hotel.teams (id, name, description, settings) VALUES
    ('d1000000-0000-0000-0000-000000000001'::UUID, 'مكتب الاستقبال', 'يتعامل مع تسجيل الوصول، والمغادرة، والاستفسارات العامة للنزلاء',
    '{"distribution_method": "round_robin", "max_tickets_per_agent": 20, "auto_assign": true, "operating_hours": "24/7"}'::JSONB),
    ('d1000000-0000-0000-0000-000000000002'::UUID, 'خدمة الغرف', 'يدير تنظيف الغرف وطلبات مستلزمات الضيافة',
    '{"distribution_method": "load_balanced", "max_tickets_per_agent": 15, "auto_assign": true}'::JSONB),
    ('d1000000-0000-0000-0000-000000000003'::UUID, 'الصيانة', 'يتعامل مع مشاكل صيانة المرافق والغرف',
    '{"distribution_method": "round_robin", "max_tickets_per_agent": 10, "auto_assign": true}'::JSONB),
    ('d1000000-0000-0000-0000-000000000004'::UUID, 'الكونسيرج (خدمة النزلاء)', 'يساعد في الحجوزات والتوصيات والطلبات الخاصة',
    '{"distribution_method": "round_robin", "max_tickets_per_agent": 25, "auto_assign": true}'::JSONB),
    ('d1000000-0000-0000-0000-000000000005'::UUID, 'خدمة الطعام في الغرف', 'يدير طلبات الطعام والشراب لتناول الطعام داخل الغرفة',
    '{"distribution_method": "load_balanced", "max_tickets_per_agent": 20, "auto_assign": true}'::JSONB),
    ('d1000000-0000-0000-0000-000000000006'::UUID, 'الحجوزات', 'يتعامل مع تعديلات واستفسارات الحجز',
    '{"distribution_method": "round_robin", "max_tickets_per_agent": 30, "auto_assign": true}'::JSONB),
    ('d1000000-0000-0000-0000-000000000007'::UUID, 'علاقات النزلاء', 'يدير خدمات كبار الشخصيات وشكاوى النزلاء',
    '{"distribution_method": "manual", "max_tickets_per_agent": 10, "auto_assign": false}'::JSONB);

-- 4.2 Hotel Ticket Priorities (أولويات تذاكر الفندق)
INSERT INTO template_hotel.ticket_priorities (id, name, level, color, response_time_hours, is_default) VALUES
    ('d2000000-0000-0000-0000-000000000001'::UUID, 'شخصيات هامة/طوارئ', 1, '#dc2626', 0.25, false),
    ('d2000000-0000-0000-0000-000000000002'::UUID, 'عاجل', 2, '#ea580c', 1, false),
    ('d2000000-0000-0000-0000-000000000003'::UUID, 'عالي', 3, '#f59e0b', 2, true),
    ('d2000000-0000-0000-0000-000000000004'::UUID, 'عادي', 4, '#3b82f6', 4, false),
    ('d2000000-0000-0000-0000-000000000005'::UUID, 'منخفض', 5, '#10b981', 24, false);

-- 4.3 Hotel Ticket Categories (فئات تذاكر الفندق)
INSERT INTO template_hotel.ticket_categories (id, name, description, parent_id, is_active) VALUES
    -- Main Categories (الفئات الرئيسية)
    ('d3000000-0000-0000-0000-000000000001'::UUID, 'مشاكل الغرف', 'المشاكل المتعلقة بغرف النزلاء', NULL, true),
    ('d3000000-0000-0000-0000-000000000002'::UUID, 'الحجوزات', 'مسائل الحجز والاستعلام', NULL, true),
    ('d3000000-0000-0000-0000-000000000003'::UUID, 'خدمة الغرف', 'طلبات التنظيف وخدمة الغرف', NULL, true),
    ('d3000000-0000-0000-0000-000000000004'::UUID, 'تناول الطعام وخدمة الغرف', 'خدمات الطعام والشراب', NULL, true),
    ('d3000000-0000-0000-0000-000000000005'::UUID, 'المرافق ووسائل الراحة', 'المسبح، المنتجع الصحي، صالة الألعاب الرياضية، والمرافق الأخرى', NULL, true),
    ('d3000000-0000-0000-0000-000000000006'::UUID, 'الفواتير', 'استفسارات الدفع والفوترة', NULL, true),
    ('d3000000-0000-0000-0000-000000000007'::UUID, 'النقل والمواصلات', 'خدمات النقل من وإلى المطار وخدمات السيارات', NULL, true),
    ('d3000000-0000-0000-0000-000000000008'::UUID, 'خدمات الكونسيرج', 'التوصيات المحلية والحجوزات', NULL, true),
    -- Sub-categories for Room Issues (فئات فرعية لمشاكل الغرف)
    ('d3000000-0000-0000-0000-000000000011'::UUID, 'التكييف/التدفئة', 'مشاكل التحكم في درجة الحرارة', 'd3000000-0000-0000-0000-000000000001'::UUID, true),
    ('d3000000-0000-0000-0000-000000000012'::UUID, 'السباكة', 'مشاكل المياه والحمام', 'd3000000-0000-0000-0000-000000000001'::UUID, true),
    ('d3000000-0000-0000-0000-000000000013'::UUID, 'الكهرباء', 'مشاكل الأضواء والمقابس والتلفزيون', 'd3000000-0000-0000-0000-000000000001'::UUID, true),
    ('d3000000-0000-0000-0000-000000000014'::UUID, 'الإنترنت/واي فاي', 'مشاكل الاتصال بالإنترنت', 'd3000000-0000-0000-0000-000000000001'::UUID, true),
    ('d3000000-0000-0000-0000-000000000015'::UUID, 'طلب تغيير الغرفة', 'طلب للحصول على غرفة مختلفة', 'd3000000-0000-0000-0000-000000000001'::UUID, true),
    -- Sub-categories for Housekeeping (فئات فرعية لخدمة الغرف)
    ('d3000000-0000-0000-0000-000000000031'::UUID, 'مناشف/بياضات إضافية', 'طلب مستلزمات إضافية', 'd3000000-0000-0000-0000-000000000003'::UUID, true),
    ('d3000000-0000-0000-0000-000000000032'::UUID, 'تنظيف الغرفة', 'طلب خدمة تنظيف الغرفة', 'd3000000-0000-0000-0000-000000000003'::UUID, true),
    ('d3000000-0000-0000-0000-000000000033'::UUID, 'تجديد الميني بار', 'طلب إعادة تعبئة الميني بار', 'd3000000-0000-0000-0000-000000000003'::UUID, true);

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
    'd0000000-0000-0000-0000-000000000001'::UUID,
    'الفندق والضيافة',
    'hotel',
    'template_hotel',
    'قالب ضيافة كامل الخدمات مصمم للفنادق والمنتجعات. يضم فرقًا لمكتب الاستقبال، خدمة الغرف، الصيانة، الكونسيرج، خدمة الطعام في الغرف، وعلاقات النزلاء. يتميز باتفاقيات مستوى خدمة (SLAs) تركز على الضيافة مع التعامل بأولوية خاصة مع كبار الشخصيات.',
    'hospitality',
    'bed',
    false,
    true,
    ARRAY['teams', 'ticket_priorities', 'ticket_categories']::TEXT[],
    jsonb_build_object(
        'version', '1.0',
        'created_by', 'system',
        'features', ARRAY['vip_handling', 'room_tracking', 'multi_department', '24_7_support'],
        'recommended_for', ARRAY['hotels', 'resorts', 'motels', 'vacation_rentals', 'hospitality']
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

GRANT USAGE ON SCHEMA template_hotel TO authenticated;
GRANT ALL ON ALL TABLES IN SCHEMA template_hotel TO authenticated;
GRANT ALL ON ALL SEQUENCES IN SCHEMA template_hotel TO authenticated;

GRANT ALL ON SCHEMA template_hotel TO service_role;
GRANT ALL ON ALL TABLES IN SCHEMA template_hotel TO service_role;
GRANT ALL ON ALL SEQUENCES IN SCHEMA template_hotel TO service_role;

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
    SELECT COUNT(*) INTO team_count FROM template_hotel.teams;
    SELECT COUNT(*) INTO priority_count FROM template_hotel.ticket_priorities;
    SELECT COUNT(*) INTO category_count FROM template_hotel.ticket_categories;
    
    RAISE NOTICE '=== اكتمل إعداد قالب الفندق ===';
    RAISE NOTICE 'الفرق: %', team_count;
    RAISE NOTICE 'الأولويات: %', priority_count;
    RAISE NOTICE 'الفئات: %', category_count;
END $$;