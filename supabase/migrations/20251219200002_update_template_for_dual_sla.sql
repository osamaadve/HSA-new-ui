-- =====================================================
-- UPDATE TEMPLATE SCHEMA FUNCTION FOR DUAL SLA
-- Task 1.7: Ensure new tenants get dual SLA support
-- =====================================================
-- This migration updates the create_template_schema function to include:
-- - response_due_at and resolution_due_at columns in tickets
-- - Updated notification types for SLA
-- - Automatic SLA trigger creation
-- =====================================================

-- Update the create_template_schema function to include dual SLA columns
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
            notification_preferences JSONB DEFAULT ''{}''::jsonb,
            created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
            updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
        )', schema_name, schema_name);

    -- =========================================
    -- TICKET PRIORITIES TABLE
    -- Includes both response_time_hours and resolution_time_hours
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
    -- TICKET CATEGORIES TABLE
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
    -- TICKETS TABLE (UPDATED WITH DUAL SLA)
    -- Added: response_due_at, resolution_due_at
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
            -- DUAL SLA DEADLINES
            sla_deadline TIMESTAMPTZ,           -- Primary deadline (backward compat)
            response_due_at TIMESTAMPTZ,        -- First response deadline
            resolution_due_at TIMESTAMPTZ,      -- Full resolution deadline
            -- ESCALATION TRACKING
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
    -- SLA TRIGGER FOR DUAL DEADLINES
    -- =========================================
    PERFORM create_sla_trigger_for_schema(schema_name);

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
    -- NOTIFICATIONS TABLE (UPDATED)
    -- Added: new SLA notification types
    -- =========================================
    EXECUTE format('
        CREATE TABLE %I.notifications (
            id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            user_id UUID NOT NULL REFERENCES %I.users(id),
            type VARCHAR NOT NULL CHECK (type IN (
                ''ticket_created'', ''ticket_assigned'', ''ticket_updated'', 
                ''ticket_status_changed'', ''message_received'', 
                ''sla_breach'', ''sla_warning'',
                ''response_sla_breach'', ''response_sla_warning'',
                ''resolution_sla_breach'', ''resolution_sla_warning'', ''resolution_sla_critical'',
                ''team_assignment'', ''priority_changed'', ''system'',
                ''extension_requested'', ''extension_approved'', ''extension_rejected'',
                ''mention'', ''escalation''
            )),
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
            tokens_used INTEGER,
            created_at TIMESTAMPTZ NOT NULL DEFAULT now()
        )', schema_name, schema_name);

    -- =========================================
    -- CHAT ATTACHMENTS TABLE
    -- =========================================
    EXECUTE format('
        CREATE TABLE %I.chat_attachments (
            id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            message_id UUID NOT NULL REFERENCES %I.chat_messages(id),
            file_name VARCHAR NOT NULL,
            file_path TEXT NOT NULL,
            file_size BIGINT NOT NULL,
            mime_type VARCHAR NOT NULL,
            created_at TIMESTAMPTZ NOT NULL DEFAULT now()
        )', schema_name, schema_name);

    -- =========================================
    -- CHAT HANDOFF REQUESTS TABLE
    -- =========================================
    EXECUTE format('
        CREATE TABLE %I.chat_handoff_requests (
            id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            session_id UUID NOT NULL REFERENCES %I.chat_sessions(id),
            reason TEXT NOT NULL,
            status VARCHAR NOT NULL DEFAULT ''pending'' CHECK (status IN (''pending'', ''accepted'', ''rejected'')),
            handled_by UUID REFERENCES %I.users(id),
            handled_at TIMESTAMPTZ,
            created_at TIMESTAMPTZ NOT NULL DEFAULT now()
        )', schema_name, schema_name, schema_name);

    -- =========================================
    -- KNOWLEDGE ARTICLES TABLE
    -- =========================================
    EXECUTE format('
        CREATE TABLE %I.knowledge_articles (
            id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            title VARCHAR NOT NULL,
            content TEXT NOT NULL,
            category_id UUID REFERENCES %I.ticket_categories(id),
            status VARCHAR NOT NULL DEFAULT ''draft'' CHECK (status IN (''draft'', ''published'', ''archived'')),
            author_id UUID NOT NULL REFERENCES %I.users(id),
            helpful_count INTEGER DEFAULT 0,
            not_helpful_count INTEGER DEFAULT 0,
            view_count INTEGER DEFAULT 0,
            metadata JSONB DEFAULT ''{}''::jsonb,
            published_at TIMESTAMPTZ,
            created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
            updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
        )', schema_name, schema_name, schema_name);

    -- =========================================
    -- KNOWLEDGE EMBEDDINGS TABLE
    -- =========================================
    EXECUTE format('
        CREATE TABLE %I.knowledge_embeddings (
            id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            article_id UUID NOT NULL REFERENCES %I.knowledge_articles(id),
            chunk_index INTEGER NOT NULL,
            chunk_text TEXT NOT NULL,
            embedding vector(1536),
            created_at TIMESTAMPTZ NOT NULL DEFAULT now()
        )', schema_name, schema_name);

    -- =========================================
    -- SUGGESTED QUESTIONS TABLE
    -- =========================================
    EXECUTE format('
        CREATE TABLE %I.suggested_questions (
            id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            question TEXT NOT NULL,
            category_id UUID REFERENCES %I.ticket_categories(id),
            display_order INTEGER DEFAULT 0,
            is_active BOOLEAN DEFAULT true,
            created_at TIMESTAMPTZ NOT NULL DEFAULT now()
        )', schema_name, schema_name);

    -- =========================================
    -- MESSAGING CHANNELS TABLE
    -- =========================================
    EXECUTE format('
        CREATE TABLE %I.messaging_channels (
            id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            type VARCHAR NOT NULL CHECK (type IN (''whatsapp'', ''telegram'', ''line'', ''sms'')),
            config JSONB NOT NULL,
            is_active BOOLEAN NOT NULL DEFAULT true,
            created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
            updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
        )', schema_name);

    -- =========================================
    -- WIDGET CONFIG TABLE
    -- =========================================
    EXECUTE format('
        CREATE TABLE %I.widget_config (
            id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            theme JSONB NOT NULL DEFAULT ''{"primaryColor": "#3B82F6", "fontFamily": "Inter"}''::jsonb,
            position VARCHAR NOT NULL DEFAULT ''bottom-right'' CHECK (position IN (''bottom-right'', ''bottom-left'')),
            welcome_message TEXT DEFAULT ''Hello! How can we help you today?'',
            offline_message TEXT DEFAULT ''We''''re currently offline. Please leave a message.'',
            avatar_url TEXT,
            is_enabled BOOLEAN NOT NULL DEFAULT true,
            allowed_domains TEXT[] DEFAULT ARRAY[]::TEXT[],
            created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
            updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
        )', schema_name);

    -- =========================================
    -- BUSINESS SETTINGS TABLE
    -- =========================================
    EXECUTE format('
        CREATE TABLE %I.business_settings (
            id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            working_days INTEGER[] NOT NULL DEFAULT ARRAY[1,2,3,4,5],
            working_hours_start TIME NOT NULL DEFAULT ''09:00:00'',
            working_hours_end TIME NOT NULL DEFAULT ''17:00:00'',
            timezone VARCHAR NOT NULL DEFAULT ''UTC'',
            holiday_dates DATE[] DEFAULT ARRAY[]::DATE[],
            escalation_thresholds JSONB NOT NULL DEFAULT ''{"warning_percent": 50, "critical_percent": 80, "auto_escalate_percent": 100}''::jsonb,
            created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
            updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
        )', schema_name);

    -- =========================================
    -- TICKET SETTINGS TABLE
    -- =========================================
    EXECUTE format('
        CREATE TABLE %I.ticket_settings (
            id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            priority_mode VARCHAR NOT NULL DEFAULT ''standard'' CHECK (priority_mode IN (''standard'', ''category_based'')),
            allow_customer_priority_selection BOOLEAN NOT NULL DEFAULT false,
            show_sla_preview BOOLEAN NOT NULL DEFAULT true,
            auto_assignment_enabled BOOLEAN NOT NULL DEFAULT true,
            auto_assignment_method VARCHAR NOT NULL DEFAULT ''round_robin'' CHECK (auto_assignment_method IN (''round_robin'', ''least_busy'', ''random'', ''manual'')),
            created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
            updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
        )', schema_name);

    -- =========================================
    -- SLA EXTENSION REQUESTS TABLE
    -- =========================================
    EXECUTE format('
        CREATE TABLE %I.sla_extension_requests (
            id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            ticket_id UUID NOT NULL REFERENCES %I.tickets(id) ON DELETE CASCADE,
            requested_by UUID NOT NULL REFERENCES %I.users(id),
            extension_type VARCHAR NOT NULL CHECK (extension_type IN (''response'', ''resolution'')),
            original_deadline TIMESTAMPTZ NOT NULL,
            requested_deadline TIMESTAMPTZ NOT NULL,
            extension_hours INTEGER NOT NULL,
            reason TEXT NOT NULL,
            status VARCHAR NOT NULL DEFAULT ''pending'' CHECK (status IN (''pending'', ''approved'', ''rejected'', ''cancelled'')),
            reviewed_by UUID REFERENCES %I.users(id),
            review_notes TEXT,
            reviewed_at TIMESTAMPTZ,
            request_number INTEGER NOT NULL DEFAULT 1,
            created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
            updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
        )', schema_name, schema_name, schema_name, schema_name);

    -- Create indexes for SLA extension requests
    EXECUTE format('
        CREATE INDEX idx_sla_extension_requests_ticket ON %I.sla_extension_requests(ticket_id)
    ', schema_name);
    EXECUTE format('
        CREATE INDEX idx_sla_extension_requests_pending ON %I.sla_extension_requests(status) WHERE status = ''pending''
    ', schema_name);

    -- =========================================
    -- INDEXES
    -- =========================================
    EXECUTE format('CREATE INDEX idx_tickets_status ON %I.tickets(status)', schema_name);
    EXECUTE format('CREATE INDEX idx_tickets_assignee ON %I.tickets(assignee_id)', schema_name);
    EXECUTE format('CREATE INDEX idx_tickets_requester ON %I.tickets(requester_id)', schema_name);
    EXECUTE format('CREATE INDEX idx_tickets_response_due_at ON %I.tickets(response_due_at) WHERE status IN (''open'', ''in_progress'', ''pending'')', schema_name);
    EXECUTE format('CREATE INDEX idx_tickets_resolution_due_at ON %I.tickets(resolution_due_at) WHERE status IN (''open'', ''in_progress'', ''pending'')', schema_name);
    EXECUTE format('CREATE INDEX idx_ticket_messages_ticket ON %I.ticket_messages(ticket_id)', schema_name);
    EXECUTE format('CREATE INDEX idx_notifications_user ON %I.notifications(user_id)', schema_name);
    EXECUTE format('CREATE INDEX idx_notifications_unread ON %I.notifications(user_id) WHERE is_read = false', schema_name);
    EXECUTE format('CREATE INDEX idx_chat_sessions_user ON %I.chat_sessions(user_id)', schema_name);
    EXECUTE format('CREATE INDEX idx_chat_messages_session ON %I.chat_messages(session_id)', schema_name);
    EXECUTE format('CREATE INDEX idx_knowledge_articles_status ON %I.knowledge_articles(status)', schema_name);
    EXECUTE format('CREATE INDEX idx_knowledge_embeddings_article ON %I.knowledge_embeddings(article_id)', schema_name);

    -- =========================================
    -- SEED DEFAULT PRIORITIES
    -- =========================================
    EXECUTE format('
        INSERT INTO %I.ticket_priorities (name, level, color, response_time_hours, resolution_time_hours, is_default) VALUES
        (''Critical'', 1, ''#DC2626'', 1, 4, false),
        (''High'', 2, ''#F97316'', 2, 8, false),
        (''Medium'', 3, ''#EAB308'', 4, 24, true),
        (''Low'', 4, ''#22C55E'', 8, 72, false)
    ', schema_name);

    -- =========================================
    -- INSERT DEFAULT SETTINGS
    -- =========================================
    EXECUTE format('INSERT INTO %I.business_settings DEFAULT VALUES', schema_name);
    EXECUTE format('INSERT INTO %I.ticket_settings DEFAULT VALUES', schema_name);
    EXECUTE format('INSERT INTO %I.widget_config DEFAULT VALUES', schema_name);

    RAISE NOTICE 'Template schema % created successfully with dual SLA support', schema_name;
END;
$$ LANGUAGE plpgsql;

-- =====================================================
-- Migration Complete
-- =====================================================
DO $$
BEGIN
    RAISE NOTICE '=====================================================';
    RAISE NOTICE 'Template Schema Function Updated for Dual SLA';
    RAISE NOTICE '=====================================================';
    RAISE NOTICE 'New tenants will now have:';
    RAISE NOTICE '  - response_due_at column in tickets';
    RAISE NOTICE '  - resolution_due_at column in tickets';
    RAISE NOTICE '  - SLA trigger for dual deadline calculation';
    RAISE NOTICE '  - sla_extension_requests table';
    RAISE NOTICE '  - Updated notification types';
    RAISE NOTICE '=====================================================';
END $$;
