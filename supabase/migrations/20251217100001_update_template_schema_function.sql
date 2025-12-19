-- =====================================================
-- UPDATE TEMPLATE SCHEMA FUNCTION FOR PHASE 1
-- =====================================================
-- Date: December 17, 2025
-- Task: 6.1 - Update create_template_schema function
-- 
-- This migration updates the create_template_schema function to include:
-- - default_priority_id and default_team_id in ticket_categories
-- - resolution_time_hours in ticket_priorities
-- - business_settings table
-- - ticket_settings table
-- =====================================================

-- Drop and recreate the function with updates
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
    -- TICKET PRIORITIES TABLE (UPDATED)
    -- Added: resolution_time_hours
    -- =========================================
    EXECUTE format('
        CREATE TABLE %I.ticket_priorities (
            id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            name VARCHAR NOT NULL UNIQUE,
            level INTEGER NOT NULL UNIQUE,
            color VARCHAR,
            response_time_hours INTEGER NOT NULL DEFAULT 4,
            resolution_time_hours INTEGER NOT NULL DEFAULT 24,
            is_default BOOLEAN NOT NULL DEFAULT false,
            created_at TIMESTAMPTZ NOT NULL DEFAULT now()
        )', schema_name);

    -- =========================================
    -- TICKET CATEGORIES TABLE (UPDATED)
    -- Added: default_priority_id, default_team_id
    -- Added: subcategory_requires_priority constraint
    -- =========================================
    EXECUTE format('
        CREATE TABLE %I.ticket_categories (
            id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            name VARCHAR NOT NULL,
            description TEXT,
            parent_id UUID REFERENCES %I.ticket_categories(id),
            is_active BOOLEAN NOT NULL DEFAULT true,
            default_priority_id UUID REFERENCES %I.ticket_priorities(id) ON DELETE RESTRICT,
            default_team_id UUID REFERENCES %I.teams(id) ON DELETE SET NULL,
            created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
            CONSTRAINT subcategory_requires_priority CHECK (parent_id IS NULL OR default_priority_id IS NOT NULL)
        )', schema_name, schema_name, schema_name, schema_name);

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
        ADD CONSTRAINT chat_sessions_ticket_id_fkey 
        FOREIGN KEY (ticket_id) REFERENCES %I.tickets(id)', schema_name, schema_name);

    -- Add FK from chat_sessions to users
    EXECUTE format('
        ALTER TABLE %I.chat_sessions 
        ADD CONSTRAINT chat_sessions_user_id_fkey 
        FOREIGN KEY (user_id) REFERENCES %I.users(id)', schema_name, schema_name);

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

    -- =========================================
    -- BUSINESS SETTINGS TABLE (NEW - Phase 1)
    -- =========================================
    EXECUTE format('
        CREATE TABLE %I.business_settings (
            id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            working_days INTEGER[] NOT NULL DEFAULT ARRAY[0,1,2,3,4],
            working_hours_start TIME NOT NULL DEFAULT ''08:00'',
            working_hours_end TIME NOT NULL DEFAULT ''17:00'',
            timezone VARCHAR NOT NULL DEFAULT ''Asia/Riyadh'',
            holiday_dates DATE[] DEFAULT ARRAY[]::DATE[],
            holiday_names TEXT[] DEFAULT ARRAY[]::TEXT[],
            escalation_thresholds JSONB NOT NULL DEFAULT ''{"warning_percent": 50, "critical_percent": 80, "auto_escalate_percent": 100}''::jsonb,
            auto_escalate_enabled BOOLEAN NOT NULL DEFAULT true,
            escalate_to_manager BOOLEAN NOT NULL DEFAULT true,
            escalate_notify_requester BOOLEAN NOT NULL DEFAULT false,
            created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
            updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
        )', schema_name);
    
    -- Singleton constraint for business_settings
    EXECUTE format('CREATE UNIQUE INDEX idx_%s_business_settings_singleton ON %I.business_settings ((true))', 
        REPLACE(schema_name, 'template_', ''), schema_name);

    -- =========================================
    -- TICKET SETTINGS TABLE (NEW - Phase 1)
    -- =========================================
    EXECUTE format('
        CREATE TABLE %I.ticket_settings (
            id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            priority_mode VARCHAR NOT NULL DEFAULT ''auto'' CHECK (priority_mode IN (''auto'', ''semi_auto'', ''manual'')),
            allow_priority_override_roles VARCHAR[] DEFAULT ARRAY[''support_manager'', ''system_admin''],
            require_category_selection BOOLEAN NOT NULL DEFAULT true,
            show_sla_preview BOOLEAN NOT NULL DEFAULT true,
            show_priority_to_customer BOOLEAN NOT NULL DEFAULT false,
            default_source VARCHAR DEFAULT ''web'',
            auto_assign_on_create BOOLEAN NOT NULL DEFAULT true,
            require_description BOOLEAN NOT NULL DEFAULT true,
            min_description_length INTEGER DEFAULT 20,
            allow_customer_priority_selection BOOLEAN NOT NULL DEFAULT false,
            allow_customer_team_selection BOOLEAN NOT NULL DEFAULT false,
            created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
            updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
        )', schema_name);
    
    -- Singleton constraint for ticket_settings
    EXECUTE format('CREATE UNIQUE INDEX idx_%s_ticket_settings_singleton ON %I.ticket_settings ((true))', 
        REPLACE(schema_name, 'template_', ''), schema_name);

    -- =========================================
    -- INSERT DEFAULT SETTINGS ROWS
    -- =========================================
    EXECUTE format('INSERT INTO %I.business_settings DEFAULT VALUES', schema_name);
    EXECUTE format('INSERT INTO %I.ticket_settings DEFAULT VALUES', schema_name);
    EXECUTE format('INSERT INTO %I.widget_config DEFAULT VALUES', schema_name);

END;
$$ LANGUAGE plpgsql;

-- =====================================================
-- RECREATE TEMPLATE SCHEMAS WITH NEW STRUCTURE
-- =====================================================
-- Note: This will drop and recreate all template schemas
-- Only uncomment if you want to refresh templates

DROP SCHEMA IF EXISTS template_hotel CASCADE;
DROP SCHEMA IF EXISTS template_hospital CASCADE;
DROP SCHEMA IF EXISTS template_software CASCADE;
DROP SCHEMA IF EXISTS template_education CASCADE;
DROP SCHEMA IF EXISTS template_retail CASCADE;
DROP SCHEMA IF EXISTS template_realestate CASCADE;
DROP SCHEMA IF EXISTS template_manufacturing CASCADE;
DROP SCHEMA IF EXISTS template_finance CASCADE;

SELECT create_template_schema('template_hotel');
SELECT create_template_schema('template_hospital');
SELECT create_template_schema('template_software');
SELECT create_template_schema('template_education');
SELECT create_template_schema('template_retail');
SELECT create_template_schema('template_realestate');
SELECT create_template_schema('template_manufacturing');
SELECT create_template_schema('template_finance');

-- =====================================================
-- COMPLETION NOTICE
-- =====================================================
DO $$
BEGIN
    RAISE NOTICE '=====================================================';
    RAISE NOTICE 'TASK 6.1 COMPLETE: create_template_schema updated';
    RAISE NOTICE '=====================================================';
    RAISE NOTICE 'New tables added: business_settings, ticket_settings';
    RAISE NOTICE 'New columns: resolution_time_hours, default_priority_id, default_team_id';
    RAISE NOTICE '=====================================================';
END
$$;
