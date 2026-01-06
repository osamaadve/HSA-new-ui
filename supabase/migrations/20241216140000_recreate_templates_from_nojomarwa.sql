-- =====================================================
-- RECREATE ALL TEMPLATE SCHEMAS FROM SCRATCH
-- =====================================================
-- Based on: tenant_nojomarwa (production-verified schema)
-- Date: December 2024
-- 
-- This migration drops and recreates all industry template
-- schemas with the latest table structure including:
-- - Chat system (sessions, messages, attachments, handoff)
-- - Knowledge base (articles, embeddings)
-- - Notifications with preferences
-- - Multi-channel messaging
-- - Widget configuration
-- =====================================================

-- =====================================================
-- STEP 1: DROP EXISTING TEMPLATE SCHEMAS
-- =====================================================

DROP SCHEMA IF EXISTS template_hotel CASCADE;
DROP SCHEMA IF EXISTS template_hospital CASCADE;
DROP SCHEMA IF EXISTS template_software CASCADE;
DROP SCHEMA IF EXISTS template_education CASCADE;
DROP SCHEMA IF EXISTS template_retail CASCADE;
DROP SCHEMA IF EXISTS template_realestate CASCADE;
DROP SCHEMA IF EXISTS template_manufacturing CASCADE;
DROP SCHEMA IF EXISTS template_finance CASCADE;

-- =====================================================
-- STEP 2: CREATE TEMPLATE SCHEMA FUNCTION
-- =====================================================
-- This function creates a complete template schema with all tables

CREATE OR REPLACE FUNCTION create_template_schema(schema_name TEXT)
RETURNS void AS $$
BEGIN
    -- Create schema
    EXECUTE format('CREATE SCHEMA IF NOT EXISTS %I', schema_name);
    
    -- =========================================
    -- TEAMS TABLE
    -- =========================================
    EXECUTE format('
        CREATE TABLE %I.teams (
            id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            name VARCHAR NOT NULL,
            description TEXT,
            settings JSONB NOT NULL DEFAULT ''{"auto_assign": true, "distribution_method": "round_robin", "max_tickets_per_agent": 20}''::jsonb,
            is_active BOOLEAN NOT NULL DEFAULT true,
            created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
            updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
        )', schema_name);

    -- =========================================
    -- USERS TABLE
    -- =========================================
    EXECUTE format('
        CREATE TABLE %I.users (
            id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            auth_user_id UUID NOT NULL,
            email VARCHAR NOT NULL,
            full_name VARCHAR,
            role VARCHAR NOT NULL DEFAULT ''customer'' CHECK (role IN (''system_admin'', ''support_manager'', ''support_agent'', ''customer'')),
            team_id UUID REFERENCES %I.teams(id),
            avatar_url TEXT,
            is_active BOOLEAN NOT NULL DEFAULT true,
            notification_preferences JSONB DEFAULT ''{"sms": false, "push": true, "email": true, "in_app": true, "events": {"sla_breach": {"sms": true, "push": true, "email": true, "in_app": true}, "sla_warning": {"sms": false, "push": false, "email": true, "in_app": true}, "ticket_created": {"sms": false, "push": true, "email": true, "in_app": true}, "ticket_updated": {"sms": false, "push": false, "email": false, "in_app": true}, "ticket_assigned": {"sms": false, "push": true, "email": true, "in_app": true}, "message_received": {"sms": false, "push": true, "email": true, "in_app": true}}}''::jsonb,
            created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
            updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
        )', schema_name, schema_name);

    -- =========================================
    -- TICKET PRIORITIES TABLE
    -- =========================================
    EXECUTE format('
        CREATE TABLE %I.ticket_priorities (
            id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            name VARCHAR NOT NULL UNIQUE,
            level INTEGER NOT NULL UNIQUE,
            color VARCHAR,
            response_time_hours INTEGER NOT NULL DEFAULT 4,
            is_default BOOLEAN NOT NULL DEFAULT false,
            created_at TIMESTAMPTZ NOT NULL DEFAULT now()
        )', schema_name);

    -- =========================================
    -- TICKET CATEGORIES TABLE
    -- =========================================
    EXECUTE format('
        CREATE TABLE %I.ticket_categories (
            id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            name VARCHAR NOT NULL,
            description TEXT,
            parent_id UUID REFERENCES %I.ticket_categories(id),
            is_active BOOLEAN NOT NULL DEFAULT true,
            created_at TIMESTAMPTZ NOT NULL DEFAULT now()
        )', schema_name, schema_name);

    -- =========================================
    -- CHAT SESSIONS TABLE (before tickets due to FK)
    -- =========================================
    EXECUTE format('
        CREATE TABLE %I.chat_sessions (
            id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            user_id UUID,
            ticket_id UUID,
            title VARCHAR,
            metadata JSONB DEFAULT ''{}''::jsonb,
            channel VARCHAR DEFAULT ''web'',
            started_at TIMESTAMPTZ DEFAULT now(),
            ended_at TIMESTAMPTZ,
            last_message_at TIMESTAMPTZ DEFAULT now()
        )', schema_name);

    -- =========================================
    -- TICKETS TABLE
    -- =========================================
    EXECUTE format('
        CREATE SEQUENCE IF NOT EXISTS %I.tickets_ticket_number_seq', schema_name);
    
    EXECUTE format('
        CREATE TABLE %I.tickets (
            id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            ticket_number INTEGER NOT NULL DEFAULT nextval(''%I.tickets_ticket_number_seq''),
            subject VARCHAR NOT NULL,
            description TEXT,
            status VARCHAR NOT NULL DEFAULT ''open'' CHECK (status IN (''open'', ''in_progress'', ''pending'', ''resolved'', ''closed'')),
            priority_id UUID REFERENCES %I.ticket_priorities(id),
            category_id UUID REFERENCES %I.ticket_categories(id),
            requester_id UUID REFERENCES %I.users(id),
            assignee_id UUID REFERENCES %I.users(id),
            team_id UUID REFERENCES %I.teams(id),
            source VARCHAR DEFAULT ''web'' CHECK (source IN (''web'', ''email'', ''api'', ''chat'', ''phone'')),
            tags TEXT[] DEFAULT ARRAY[]::TEXT[],
            metadata JSONB NOT NULL DEFAULT ''{}''::jsonb,
            due_date TIMESTAMPTZ,
            first_response_at TIMESTAMPTZ,
            resolved_at TIMESTAMPTZ,
            closed_at TIMESTAMPTZ,
            sla_deadline TIMESTAMPTZ,
            is_escalated BOOLEAN NOT NULL DEFAULT false,
            escalation_reason TEXT,
            escalation_type VARCHAR DEFAULT ''auto'',
            escalated_at TIMESTAMPTZ,
            chat_session_id UUID REFERENCES %I.chat_sessions(id),
            created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
            updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
        )', schema_name, schema_name, schema_name, schema_name, schema_name, schema_name, schema_name, schema_name);

    -- Add FK from chat_sessions to tickets (circular reference)
    EXECUTE format('
        ALTER TABLE %I.chat_sessions 
        ALTER COLUMN user_id TYPE UUID,
        ADD CONSTRAINT chat_sessions_user_id_fkey FOREIGN KEY (user_id) REFERENCES %I.users(id),
        ADD CONSTRAINT chat_sessions_ticket_id_fkey FOREIGN KEY (ticket_id) REFERENCES %I.tickets(id)
    ', schema_name, schema_name, schema_name);

    -- =========================================
    -- TICKET MESSAGES TABLE
    -- =========================================
    EXECUTE format('
        CREATE TABLE %I.ticket_messages (
            id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            ticket_id UUID NOT NULL REFERENCES %I.tickets(id),
            sender_id UUID NOT NULL REFERENCES %I.users(id),
            content TEXT NOT NULL,
            is_internal BOOLEAN NOT NULL DEFAULT false,
            created_at TIMESTAMPTZ NOT NULL DEFAULT now()
        )', schema_name, schema_name, schema_name);

    -- =========================================
    -- ATTACHMENTS TABLE
    -- =========================================
    EXECUTE format('
        CREATE TABLE %I.attachments (
            id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            ticket_id UUID REFERENCES %I.tickets(id),
            message_id UUID REFERENCES %I.ticket_messages(id),
            file_name VARCHAR NOT NULL,
            file_path TEXT NOT NULL,
            file_size BIGINT NOT NULL,
            mime_type VARCHAR NOT NULL,
            uploaded_by UUID NOT NULL REFERENCES %I.users(id),
            created_at TIMESTAMPTZ NOT NULL DEFAULT now()
        )', schema_name, schema_name, schema_name, schema_name);

    -- =========================================
    -- NOTIFICATIONS TABLE
    -- =========================================
    EXECUTE format('
        CREATE TABLE %I.notifications (
            id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            user_id UUID NOT NULL REFERENCES %I.users(id),
            type VARCHAR NOT NULL CHECK (type IN (''ticket_created'', ''ticket_assigned'', ''ticket_updated'', ''ticket_status_changed'', ''message_received'', ''sla_breach'', ''sla_warning'', ''team_assignment'', ''priority_changed'', ''system'')),
            title VARCHAR NOT NULL,
            content TEXT NOT NULL,
            priority VARCHAR NOT NULL DEFAULT ''medium'' CHECK (priority IN (''low'', ''medium'', ''high'', ''urgent'')),
            is_read BOOLEAN NOT NULL DEFAULT false,
            data JSONB NOT NULL DEFAULT ''{}''::jsonb,
            created_at TIMESTAMPTZ NOT NULL DEFAULT now()
        )', schema_name, schema_name);

    -- =========================================
    -- CHAT MESSAGES TABLE
    -- =========================================
    EXECUTE format('
        CREATE TABLE %I.chat_messages (
            id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            session_id UUID NOT NULL REFERENCES %I.chat_sessions(id),
            role VARCHAR NOT NULL CHECK (role IN (''user'', ''assistant'', ''system'')),
            content TEXT NOT NULL,
            sources JSONB,
            embedding vector(1536),
            metadata JSONB DEFAULT ''{}''::jsonb,
            feedback VARCHAR CHECK (feedback IN (''positive'', ''negative'')),
            feedback_at TIMESTAMPTZ,
            created_at TIMESTAMPTZ DEFAULT now()
        )', schema_name, schema_name);

    -- =========================================
    -- CHAT ATTACHMENTS TABLE
    -- =========================================
    EXECUTE format('
        CREATE TABLE %I.chat_attachments (
            id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            message_id UUID REFERENCES %I.chat_messages(id),
            session_id UUID REFERENCES %I.chat_sessions(id),
            file_name TEXT NOT NULL,
            file_path TEXT NOT NULL,
            file_type TEXT,
            file_size INTEGER,
            created_at TIMESTAMPTZ DEFAULT now()
        )', schema_name, schema_name, schema_name);

    -- =========================================
    -- CHAT HANDOFF REQUESTS TABLE
    -- =========================================
    EXECUTE format('
        CREATE TABLE %I.chat_handoff_requests (
            id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            session_id UUID NOT NULL REFERENCES %I.chat_sessions(id),
            status VARCHAR DEFAULT ''pending'' CHECK (status IN (''pending'', ''accepted'', ''declined'', ''expired'', ''cancelled'')),
            assigned_agent_id UUID REFERENCES %I.users(id),
            requested_at TIMESTAMPTZ DEFAULT now(),
            accepted_at TIMESTAMPTZ,
            declined_at TIMESTAMPTZ,
            expired_at TIMESTAMPTZ,
            summary TEXT,
            priority VARCHAR DEFAULT ''normal'' CHECK (priority IN (''low'', ''normal'', ''high'', ''urgent'')),
            reason TEXT,
            metadata JSONB DEFAULT ''{}''::jsonb
        )', schema_name, schema_name, schema_name);

    -- =========================================
    -- KNOWLEDGE ARTICLES TABLE
    -- =========================================
    EXECUTE format('
        CREATE TABLE %I.knowledge_articles (
            id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            title VARCHAR NOT NULL,
            content TEXT NOT NULL,
            summary TEXT,
            category VARCHAR,
            tags TEXT[] DEFAULT ''{}''::TEXT[],
            source_file_path TEXT,
            source_file_name VARCHAR,
            source_file_type VARCHAR,
            metadata JSONB DEFAULT ''{}''::jsonb,
            is_published BOOLEAN DEFAULT true,
            is_processing BOOLEAN DEFAULT false,
            processing_error TEXT,
            created_by UUID,
            updated_by UUID,
            created_at TIMESTAMPTZ DEFAULT now(),
            updated_at TIMESTAMPTZ DEFAULT now()
        )', schema_name);

    -- =========================================
    -- KNOWLEDGE EMBEDDINGS TABLE
    -- =========================================
    EXECUTE format('
        CREATE TABLE %I.knowledge_embeddings (
            id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            article_id UUID NOT NULL REFERENCES %I.knowledge_articles(id),
            chunk_index INTEGER NOT NULL,
            chunk_text TEXT NOT NULL,
            chunk_tokens INTEGER,
            embedding vector(1536),
            metadata JSONB DEFAULT ''{}''::jsonb,
            created_at TIMESTAMPTZ DEFAULT now()
        )', schema_name, schema_name);

    -- =========================================
    -- SUGGESTED QUESTIONS TABLE
    -- =========================================
    EXECUTE format('
        CREATE TABLE %I.suggested_questions (
            id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            question TEXT NOT NULL,
            category VARCHAR,
            display_order INTEGER DEFAULT 0,
            is_active BOOLEAN DEFAULT true,
            created_by UUID,
            created_at TIMESTAMPTZ DEFAULT now(),
            updated_at TIMESTAMPTZ DEFAULT now()
        )', schema_name);

    -- =========================================
    -- MESSAGING CHANNELS TABLE
    -- =========================================
    EXECUTE format('
        CREATE TABLE %I.messaging_channels (
            id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            channel_type VARCHAR NOT NULL,
            provider VARCHAR NOT NULL,
            is_enabled BOOLEAN DEFAULT false,
            config JSONB DEFAULT ''{}''::jsonb,
            webhook_secret TEXT,
            created_at TIMESTAMPTZ DEFAULT now(),
            updated_at TIMESTAMPTZ DEFAULT now()
        )', schema_name);

    -- =========================================
    -- WIDGET CONFIG TABLE
    -- =========================================
    -- Note: Default greeting set to Arabic
    EXECUTE format('
        CREATE TABLE %I.widget_config (
            id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            is_enabled BOOLEAN DEFAULT true,
            allowed_domains TEXT[] DEFAULT ''{}''::TEXT[],
            primary_color VARCHAR DEFAULT ''#3B82F6'',
            greeting_message TEXT DEFAULT ''مرحباً! كيف يمكنني مساعدتك؟'',
            position VARCHAR DEFAULT ''bottom-right'',
            logo_url TEXT,
            custom_css TEXT,
            metadata JSONB DEFAULT ''{}''::jsonb,
            created_at TIMESTAMPTZ DEFAULT now(),
            updated_at TIMESTAMPTZ DEFAULT now()
        )', schema_name);

    RAISE NOTICE 'Created template schema: %', schema_name;
END;
$$ LANGUAGE plpgsql;

-- =====================================================
-- STEP 3: CREATE ALL TEMPLATE SCHEMAS
-- =====================================================

SELECT create_template_schema('template_hotel');
SELECT create_template_schema('template_hospital');
SELECT create_template_schema('template_software');
SELECT create_template_schema('template_education');
SELECT create_template_schema('template_retail');
SELECT create_template_schema('template_realestate');
SELECT create_template_schema('template_manufacturing');
SELECT create_template_schema('template_finance');

-- =====================================================
-- STEP 4: INSERT SEED DATA FOR EACH TEMPLATE (TRANSLATED TO ARABIC)
-- =====================================================

-- HOTEL TEMPLATE - Default priorities
INSERT INTO template_hotel.ticket_priorities (name, level, color, response_time_hours, is_default) VALUES
('عاجل', 1, '#EF4444', 1, false), -- Urgent
('مرتفع', 2, '#F97316', 4, false), -- High
('متوسط', 3, '#EAB308', 8, true),  -- Medium
('منخفض', 4, '#22C55E', 24, false); -- Low

-- HOTEL TEMPLATE - Default categories
INSERT INTO template_hotel.ticket_categories (name, description) VALUES
('خدمة الغرف', 'طلبات الغرف والتنظيف والترتيب'),
('الحجوزات', 'مشاكل الحجز وتعديل المواعيد'),
('المرافق', 'استفسارات المسبح، الصالة الرياضية، والسبا'),
('الفواتير', 'أسئلة الدفع والفواتير'),
('الشكاوى', 'شكاوى وملاحظات النزلاء'),
('الكونسيرج', 'خدمات الكونسيرج والتوصيات المحلية');

-- HOTEL TEMPLATE - Default team
INSERT INTO template_hotel.teams (name, description) VALUES
('الاستقبال', 'فريق الاستقبال والمكتب الأمامي'),
('التدبير المنزلي', 'تنظيف الغرف والصيانة'),
('خدمات النزلاء', 'مساعدة النزلاء العامة');

-- HOSPITAL TEMPLATE - Default priorities
INSERT INTO template_hospital.ticket_priorities (name, level, color, response_time_hours, is_default) VALUES
('طوارئ', 1, '#EF4444', 1, false), -- Emergency
('عاجل', 2, '#F97316', 2, false), -- Urgent
('قياسي', 3, '#EAB308', 8, true),   -- Standard
('روتيني', 4, '#22C55E', 24, false); -- Routine

-- HOSPITAL TEMPLATE - Default categories
INSERT INTO template_hospital.ticket_categories (name, description) VALUES
('المواعيد', 'جدولة وإدارة المواعيد الطبية'),
('السجلات الطبية', 'طلبات السجلات والتقارير الطبية'),
('الفواتير', 'استفسارات التأمين والفواتير'),
('الصيدلية', 'أسئلة حول الوصفات والأدوية'),
('نتائج المختبر', 'نتائج الفحوصات المخبرية'),
('استفسار عام', 'معلومات عامة عن المستشفى');

-- HOSPITAL TEMPLATE - Default team
INSERT INTO template_hospital.teams (name, description) VALUES
('خدمات المرضى', 'دعم ومساعدة المرضى'),
('السجلات الطبية', 'فريق إدارة السجلات'),
('قسم الفواتير', 'الخدمات المالية والتأمين');

-- SOFTWARE TEMPLATE - Default priorities
INSERT INTO template_software.ticket_priorities (name, level, color, response_time_hours, is_default) VALUES
('حرج', 1, '#EF4444', 1, false),    -- Critical
('مرتفع', 2, '#F97316', 4, false),  -- High
('متوسط', 3, '#EAB308', 8, true),   -- Medium
('منخفض', 4, '#22C55E', 24, false); -- Low

-- SOFTWARE TEMPLATE - Default categories
INSERT INTO template_software.ticket_categories (name, description) VALUES
('تقرير خطأ', 'الأخطاء البرمجية ومشاكل النظام'),
('طلب ميزة', 'اقتراحات لميزات جديدة'),
('الدعم الفني', 'المساعدة التقنية واستكشاف الأخطاء'),
('مشاكل الحساب', 'مشاكل تسجيل الدخول والحسابات'),
('الفواتير', 'الاشتراكات والمدفوعات'),
('الربط والدمج', 'دعم واجهة برمجة التطبيقات (API) والربط');

-- SOFTWARE TEMPLATE - Default team
INSERT INTO template_software.teams (name, description) VALUES
('الدعم الفني', 'الدعم الفني المستوى الأول'),
('الهندسة والتطوير', 'إصلاح الأخطاء وتطوير النظام'),
('نجاح العملاء', 'إدارة حسابات العملاء');

-- EDUCATION TEMPLATE - Default priorities
INSERT INTO template_education.ticket_priorities (name, level, color, response_time_hours, is_default) VALUES
('عاجل', 1, '#EF4444', 2, false),
('مرتفع', 2, '#F97316', 8, false),
('عادي', 3, '#EAB308', 24, true),
('منخفض', 4, '#22C55E', 48, false);

-- EDUCATION TEMPLATE - Default categories
INSERT INTO template_education.ticket_categories (name, description) VALUES
('التسجيل', 'التسجيل والقبول الدراسي'),
('الشؤون الأكاديمية', 'استفسارات المقررات والدرجات'),
('المساعدات المالية', 'المنح والمساعدات المالية'),
('الدعم التقني', 'التكنولوجيا والوصول للأنظمة'),
('المكتبة', 'خدمات ومصادر المكتبة'),
('شؤون الطلاب', 'الأنشطة الجامعية والسكن');

-- EDUCATION TEMPLATE - Default team
INSERT INTO template_education.teams (name, description) VALUES
('القبول والتسجيل', 'فريق قبول الطلاب'),
('الشؤون الأكاديمية', 'الدعم الأكاديمي'),
('مكتب المساعدة التقنية', 'الدعم التكنولوجي');

-- RETAIL TEMPLATE - Default priorities
INSERT INTO template_retail.ticket_priorities (name, level, color, response_time_hours, is_default) VALUES
('عاجل', 1, '#EF4444', 2, false),
('مرتفع', 2, '#F97316', 4, false),
('عادي', 3, '#EAB308', 8, true),
('منخفض', 4, '#22C55E', 24, false);

-- RETAIL TEMPLATE - Default categories
INSERT INTO template_retail.ticket_categories (name, description) VALUES
('الطلبات', 'حالة الطلب وتتبعه'),
('المرتجعات', 'المرتجعات والاستبدال'),
('المنتجات', 'معلومات وتفاصيل المنتجات'),
('المدفوعات', 'مشاكل الدفع والاسترداد المالي'),
('الشحن', 'أسئلة التوصيل والشحن'),
('العروض', 'الخصومات والعروض الترويجية');

-- RETAIL TEMPLATE - Default team
INSERT INTO template_retail.teams (name, description) VALUES
('خدمة العملاء', 'دعم العملاء العام'),
('إدارة الطلبات', 'فريق معالجة الطلبات'),
('قسم المرتجعات', 'معالجة المرتجعات');

-- REALESTATE TEMPLATE - Default priorities
INSERT INTO template_realestate.ticket_priorities (name, level, color, response_time_hours, is_default) VALUES
('عاجل', 1, '#EF4444', 2, false),
('مرتفع', 2, '#F97316', 8, false),
('عادي', 3, '#EAB308', 24, true),
('منخفض', 4, '#22C55E', 48, false);

-- REALESTATE TEMPLATE - Default categories
INSERT INTO template_realestate.ticket_categories (name, description) VALUES
('معاينة العقار', 'جدولة جولات معاينة العقارات'),
('الصيانة', 'طلبات الإصلاح والصيانة'),
('العقود والإيجار', 'استفسارات العقود والإيجار'),
('المدفوعات', 'الإيجار ومشاكل الدفع'),
('الانتقال', 'المساعدة في الانتقال (دخول/خروج)'),
('عام', 'استفسارات عامة');

-- REALESTATE TEMPLATE - Default team
INSERT INTO template_realestate.teams (name, description) VALUES
('التأجير', 'فريق تأجير العقارات'),
('الصيانة', 'صيانة العقارات'),
('الحسابات', 'الخدمات المالية');

-- MANUFACTURING TEMPLATE - Default priorities
INSERT INTO template_manufacturing.ticket_priorities (name, level, color, response_time_hours, is_default) VALUES
('حرج', 1, '#EF4444', 2, false),
('مرتفع', 2, '#F97316', 8, false),
('عادي', 3, '#EAB308', 24, true),
('منخفض', 4, '#22C55E', 72, false);

-- MANUFACTURING TEMPLATE - Default categories
INSERT INTO template_manufacturing.ticket_categories (name, description) VALUES
('مشاكل الجودة', 'مخاوف وملاحظات جودة المنتج'),
('الشحن', 'اللوجستيات والتوصيل'),
('فني', 'المواصفات الفنية والتقنية'),
('الطلبات', 'إدارة الطلبات الصناعية'),
('الضمان', 'مطالبات الضمان'),
('الامتثال', 'الامتثال التنظيمي والقانوني');

-- MANUFACTURING TEMPLATE - Default team
INSERT INTO template_manufacturing.teams (name, description) VALUES
('مراقبة الجودة', 'فريق ضمان الجودة'),
('اللوجستيات', 'الشحن والخدمات اللوجستية'),
('الدعم الفني', 'الدعم الهندسي');

-- FINANCE TEMPLATE - Default priorities
INSERT INTO template_finance.ticket_priorities (name, level, color, response_time_hours, is_default) VALUES
('حرج', 1, '#EF4444', 1, false),
('مرتفع', 2, '#F97316', 4, false),
('عادي', 3, '#EAB308', 8, true),
('منخفض', 4, '#22C55E', 24, false);

-- FINANCE TEMPLATE - Default categories
INSERT INTO template_finance.ticket_categories (name, description) VALUES
('الدخول للحساب', 'مشاكل تسجيل الدخول والأمان'),
('المعاملات', 'استفسارات التحويلات والمدفوعات'),
('البطاقات', 'مشاكل بطاقات الائتمان والخصم'),
('القروض', 'أسئلة القروض والرهن العقاري'),
('الكشوفات', 'كشوفات الحساب'),
('الاحتيال', 'الإبلاغ عن أنشطة مشبوهة');

-- FINANCE TEMPLATE - Default team
INSERT INTO template_finance.teams (name, description) VALUES
('دعم العملاء', 'الدعم المصرفي العام'),
('الأمن', 'فريق الأمن والاحتيال'),
('قسم القروض', 'معالجة القروض');

-- =====================================================
-- STEP 5: UPDATE TENANT_TEMPLATES TABLE
-- =====================================================

UPDATE public.tenant_templates SET 
    updated_at = now()
WHERE schema_name IN (
    'template_hotel',
    'template_hospital', 
    'template_software',
    'template_education',
    'template_retail',
    'template_realestate',
    'template_manufacturing',
    'template_finance'
);

-- =====================================================
-- DONE
-- =====================================================
-- All template schemas recreated with:
-- ✅ 17 tables per template
-- ✅ Full chat system support
-- ✅ Knowledge base / RAG tables
-- ✅ Notification system
-- ✅ Multi-channel messaging
-- ✅ Industry-specific seed data (Arabic)
-- =====================================================