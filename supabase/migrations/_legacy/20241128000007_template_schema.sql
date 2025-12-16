-- =====================================================
-- TEMPLATE SCHEMA CREATION
-- =====================================================
-- This migration creates the template schema with all
-- business tables that will be cloned for each tenant.
-- =====================================================

-- =====================================================
-- STEP 1: CREATE TEMPLATE SCHEMA
-- =====================================================

CREATE SCHEMA IF NOT EXISTS template;

COMMENT ON SCHEMA template IS 'Template schema containing canonical business table structures for tenant cloning';

-- =====================================================
-- STEP 1.5: DROP EXISTING TABLES (if any)
-- =====================================================
-- Drop in reverse dependency order to avoid FK conflicts

DROP TABLE IF EXISTS template.attachments CASCADE;
DROP TABLE IF EXISTS template.ticket_messages CASCADE;
DROP TABLE IF EXISTS template.tickets CASCADE;
DROP TABLE IF EXISTS template.ticket_categories CASCADE;
DROP TABLE IF EXISTS template.ticket_priorities CASCADE;
DROP TABLE IF EXISTS template.users CASCADE;
DROP TABLE IF EXISTS template.teams CASCADE;

-- =====================================================
-- STEP 2: CREATE BUSINESS TABLES
-- =====================================================

-- 2.1 TEAMS TABLE
CREATE TABLE template.teams (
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

CREATE INDEX idx_template_teams_name ON template.teams(name);
CREATE INDEX idx_template_teams_created_at ON template.teams(created_at DESC);
CREATE INDEX idx_template_teams_is_active ON template.teams(is_active) WHERE is_active = true;

COMMENT ON TABLE template.teams IS 'Teams within a tenant organization';

-- 2.2 USERS TABLE
CREATE TABLE template.users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    auth_user_id UUID NOT NULL,
    email VARCHAR(255) NOT NULL,
    full_name VARCHAR(255),
    role VARCHAR(50) NOT NULL DEFAULT 'customer'
        CHECK (role IN ('system_admin', 'support_manager', 'support_agent', 'customer')),
    team_id UUID REFERENCES template.teams(id) ON DELETE SET NULL,
    avatar_url TEXT,
    is_active BOOLEAN DEFAULT true NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

CREATE INDEX idx_template_users_auth_user_id ON template.users(auth_user_id);
CREATE INDEX idx_template_users_email ON template.users(email);
CREATE INDEX idx_template_users_team_id ON template.users(team_id);
CREATE INDEX idx_template_users_role ON template.users(role);
CREATE INDEX idx_template_users_is_active ON template.users(is_active) WHERE is_active = true;
CREATE INDEX idx_template_users_created_at ON template.users(created_at DESC);

COMMENT ON TABLE template.users IS 'Users within a tenant with their roles and team assignments';
COMMENT ON COLUMN template.users.auth_user_id IS 'References auth.users.id in Supabase';

-- 2.3 TICKET PRIORITIES TABLE
CREATE TABLE template.ticket_priorities (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(50) NOT NULL,
    level INTEGER NOT NULL,
    color VARCHAR(7),
    response_time_hours INTEGER NOT NULL DEFAULT 4,
    is_default BOOLEAN DEFAULT false NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
    CONSTRAINT uq_template_ticket_priorities_name UNIQUE (name),
    CONSTRAINT uq_template_ticket_priorities_level UNIQUE (level)
);

CREATE INDEX idx_template_ticket_priorities_level ON template.ticket_priorities(level);
CREATE INDEX idx_template_ticket_priorities_is_default ON template.ticket_priorities(is_default) WHERE is_default = true;

COMMENT ON TABLE template.ticket_priorities IS 'Ticket priority levels with SLA definitions';

-- 2.4 TICKET CATEGORIES TABLE
CREATE TABLE template.ticket_categories (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(100) NOT NULL,
    description TEXT,
    parent_id UUID REFERENCES template.ticket_categories(id) ON DELETE SET NULL,
    is_active BOOLEAN DEFAULT true NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

CREATE INDEX idx_template_ticket_categories_parent_id ON template.ticket_categories(parent_id);
CREATE INDEX idx_template_ticket_categories_name ON template.ticket_categories(name);
CREATE INDEX idx_template_ticket_categories_is_active ON template.ticket_categories(is_active) WHERE is_active = true;

COMMENT ON TABLE template.ticket_categories IS 'Hierarchical ticket categories';


-- 2.5 TICKETS TABLE
CREATE TABLE template.tickets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    ticket_number SERIAL,
    subject VARCHAR(255) NOT NULL,
    description TEXT,
    status VARCHAR(50) NOT NULL DEFAULT 'open'
        CHECK (status IN ('open', 'in_progress', 'pending', 'resolved', 'closed')),
    priority_id UUID REFERENCES template.ticket_priorities(id) ON DELETE SET NULL,
    category_id UUID REFERENCES template.ticket_categories(id) ON DELETE SET NULL,
    requester_id UUID REFERENCES template.users(id) ON DELETE SET NULL,
    assignee_id UUID REFERENCES template.users(id) ON DELETE SET NULL,
    team_id UUID REFERENCES template.teams(id) ON DELETE SET NULL,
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

CREATE INDEX idx_template_tickets_ticket_number ON template.tickets(ticket_number);
CREATE INDEX idx_template_tickets_status ON template.tickets(status);
CREATE INDEX idx_template_tickets_priority_id ON template.tickets(priority_id);
CREATE INDEX idx_template_tickets_category_id ON template.tickets(category_id);
CREATE INDEX idx_template_tickets_requester_id ON template.tickets(requester_id);
CREATE INDEX idx_template_tickets_assignee_id ON template.tickets(assignee_id);
CREATE INDEX idx_template_tickets_team_id ON template.tickets(team_id);
CREATE INDEX idx_template_tickets_source ON template.tickets(source);
CREATE INDEX idx_template_tickets_due_date ON template.tickets(due_date) WHERE due_date IS NOT NULL;
CREATE INDEX idx_template_tickets_sla_deadline ON template.tickets(sla_deadline) WHERE sla_deadline IS NOT NULL;
CREATE INDEX idx_template_tickets_created_at ON template.tickets(created_at DESC);
CREATE INDEX idx_template_tickets_resolved_at ON template.tickets(resolved_at) WHERE resolved_at IS NOT NULL;
CREATE INDEX idx_template_tickets_tags ON template.tickets USING GIN(tags);

COMMENT ON TABLE template.tickets IS 'Support tickets with full lifecycle tracking';

-- 2.6 TICKET MESSAGES TABLE
CREATE TABLE template.ticket_messages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    ticket_id UUID NOT NULL REFERENCES template.tickets(id) ON DELETE CASCADE,
    sender_id UUID NOT NULL REFERENCES template.users(id) ON DELETE CASCADE,
    content TEXT NOT NULL,
    is_internal BOOLEAN DEFAULT false NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

CREATE INDEX idx_template_ticket_messages_ticket_id ON template.ticket_messages(ticket_id);
CREATE INDEX idx_template_ticket_messages_sender_id ON template.ticket_messages(sender_id);
CREATE INDEX idx_template_ticket_messages_is_internal ON template.ticket_messages(is_internal);
CREATE INDEX idx_template_ticket_messages_created_at ON template.ticket_messages(created_at DESC);

COMMENT ON TABLE template.ticket_messages IS 'Messages and internal notes on tickets';

-- 2.7 ATTACHMENTS TABLE
CREATE TABLE template.attachments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    ticket_id UUID REFERENCES template.tickets(id) ON DELETE CASCADE,
    message_id UUID REFERENCES template.ticket_messages(id) ON DELETE CASCADE,
    file_name VARCHAR(255) NOT NULL,
    file_path TEXT NOT NULL,
    file_size BIGINT NOT NULL,
    mime_type VARCHAR(100) NOT NULL,
    uploaded_by UUID NOT NULL REFERENCES template.users(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
    CONSTRAINT chk_attachment_parent CHECK (ticket_id IS NOT NULL OR message_id IS NOT NULL)
);

CREATE INDEX idx_template_attachments_ticket_id ON template.attachments(ticket_id);
CREATE INDEX idx_template_attachments_message_id ON template.attachments(message_id);
CREATE INDEX idx_template_attachments_uploaded_by ON template.attachments(uploaded_by);
CREATE INDEX idx_template_attachments_created_at ON template.attachments(created_at DESC);

COMMENT ON TABLE template.attachments IS 'File attachments for tickets and messages';

-- =====================================================
-- STEP 3: CREATE UPDATED_AT TRIGGERS
-- =====================================================

-- Trigger function already exists in public schema from previous migration
-- We'll create triggers that use it

CREATE TRIGGER update_template_teams_updated_at
    BEFORE UPDATE ON template.teams
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_template_users_updated_at
    BEFORE UPDATE ON template.users
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_template_tickets_updated_at
    BEFORE UPDATE ON template.tickets
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- =====================================================
-- STEP 4: SEED DEFAULT REFERENCE DATA
-- =====================================================
-- Using deterministic UUIDs for consistency across cloned schemas

-- 4.1 Default Ticket Priorities
-- Using uuid_generate_v5 with a namespace UUID for deterministic IDs
INSERT INTO template.ticket_priorities (id, name, level, color, response_time_hours, is_default) VALUES
    ('a0000000-0000-0000-0000-000000000001'::UUID, 'Critical', 1, '#ef4444', 1, false),
    ('a0000000-0000-0000-0000-000000000002'::UUID, 'High', 2, '#f59e0b', 4, true),
    ('a0000000-0000-0000-0000-000000000003'::UUID, 'Medium', 3, '#3b82f6', 8, false),
    ('a0000000-0000-0000-0000-000000000004'::UUID, 'Low', 4, '#10b981', 24, false);

COMMENT ON TABLE template.ticket_priorities IS 'Ticket priority levels with SLA definitions - seeded with 4 default priorities';

-- 4.2 Default Ticket Categories
INSERT INTO template.ticket_categories (id, name, description, parent_id, is_active) VALUES
    ('b0000000-0000-0000-0000-000000000001'::UUID, 'Technical Support', 'Technical issues and troubleshooting', NULL, true),
    ('b0000000-0000-0000-0000-000000000002'::UUID, 'Billing', 'Billing inquiries and payment issues', NULL, true),
    ('b0000000-0000-0000-0000-000000000003'::UUID, 'General Inquiry', 'General questions and information requests', NULL, true);

COMMENT ON TABLE template.ticket_categories IS 'Hierarchical ticket categories - seeded with 3 default categories';

-- =====================================================
-- STEP 5: VERIFICATION
-- =====================================================

-- Print template schema tables for verification
DO $$
DECLARE
    table_record RECORD;
    table_count INTEGER := 0;
BEGIN
    RAISE NOTICE '=== Template Schema Tables ===';
    
    FOR table_record IN 
        SELECT table_name 
        FROM information_schema.tables 
        WHERE table_schema = 'template' 
        ORDER BY table_name
    LOOP
        RAISE NOTICE 'Table: %', table_record.table_name;
        table_count := table_count + 1;
    END LOOP;
    
    RAISE NOTICE '=== Total Tables: % ===', table_count;
    
    IF table_count != 7 THEN
        RAISE WARNING 'Expected 7 tables, found %', table_count;
    END IF;
END $$;

-- =====================================================
-- STEP 6: VERIFY SEED DATA
-- =====================================================

DO $$
DECLARE
    priority_count INTEGER := 0;
    category_count INTEGER := 0;
BEGIN
    -- Verify seed data
    SELECT COUNT(*) INTO priority_count FROM template.ticket_priorities;
    SELECT COUNT(*) INTO category_count FROM template.ticket_categories;
    
    RAISE NOTICE '=== Seed Data Verification ===';
    RAISE NOTICE 'Ticket Priorities: % (expected 4)', priority_count;
    RAISE NOTICE 'Ticket Categories: % (expected 3)', category_count;
    
    IF priority_count != 4 THEN
        RAISE WARNING 'Expected 4 priorities, found %', priority_count;
    END IF;
    
    IF category_count != 3 THEN
        RAISE WARNING 'Expected 3 categories, found %', category_count;
    END IF;
    
    RAISE NOTICE '=== Template Schema Setup Complete ===';
END $$;
