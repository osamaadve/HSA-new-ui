-- =====================================================
-- HSA PRODUCTION SCHEMA FOR SUPABASE DEPLOYMENT
-- =====================================================
-- Generated from: tenant_nojomarwa (production-verified schema)
-- Last Updated: December 22, 2025
-- 
-- This is the production-ready version with:
-- ✅ Full AI Chat & RAG Knowledge Base support
-- ✅ Notification system with preferences
-- ✅ Multi-channel messaging integration
-- ✅ Chat handoff to human agents
-- ✅ Complete schema isolation architecture
-- ✅ Team escalation system with manager approval
-- ✅ SLA management with dual deadlines
-- ✅ Three-tier permission hierarchy (Admin → Manager → Agent)
-- =====================================================

-- Enable required extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE EXTENSION IF NOT EXISTS "pg_trgm";
CREATE EXTENSION IF NOT EXISTS "vector";  -- For AI embeddings

-- =====================================================
-- PUBLIC SCHEMA (Shared Metadata)
-- =====================================================

-- TENANTS - Central registry
CREATE TABLE public.tenants (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(255) NOT NULL,
    subdomain VARCHAR(100) UNIQUE NOT NULL,
    schema_name VARCHAR(100) UNIQUE NOT NULL,
    status VARCHAR(20) DEFAULT 'active' CHECK (status IN ('active', 'suspended', 'archived')),
    subscription_tier VARCHAR(50) DEFAULT 'basic' CHECK (subscription_tier IN ('basic', 'professional', 'enterprise')),
    limits JSONB DEFAULT '{"max_users": 10, "max_tickets_per_month": 1000}'::jsonb,
    settings JSONB DEFAULT '{}'::jsonb,
    features JSONB DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

-- GLOBAL_USERS - Cross-tenant user registry
CREATE TABLE public.global_users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    auth_user_id UUID UNIQUE NOT NULL,
    email VARCHAR NOT NULL,
    full_name VARCHAR,
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- =====================================================
-- TENANT SCHEMA TABLES (Cloned per tenant)
-- Replace {name} with actual tenant name
-- =====================================================

-- =====================================================
-- USERS TABLE
-- Core user management with role-based access control
-- =====================================================
CREATE TABLE tenant_{name}.users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    auth_user_id UUID NOT NULL,
    email VARCHAR NOT NULL,
    full_name VARCHAR,
    role VARCHAR NOT NULL DEFAULT 'customer' CHECK (role IN (
        'system_admin', 'support_manager', 'support_agent', 'customer'
    )),
    team_id UUID REFERENCES tenant_{name}.teams(id),
    avatar_url TEXT,
    is_active BOOLEAN DEFAULT true NOT NULL,
    notification_preferences JSONB DEFAULT '{
        "sms": false, "push": true, "email": true, "in_app": true,
        "events": {
            "sla_breach": {"sms": true, "push": true, "email": true, "in_app": true},
            "sla_warning": {"sms": false, "push": false, "email": true, "in_app": true},
            "ticket_created": {"sms": false, "push": true, "email": true, "in_app": true},
            "ticket_updated": {"sms": false, "push": false, "email": false, "in_app": true},
            "ticket_assigned": {"sms": false, "push": true, "email": true, "in_app": true},
            "message_received": {"sms": false, "push": true, "email": true, "in_app": true}
        }
    }'::jsonb,
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

-- =====================================================
-- TEAMS TABLE
-- Support team organization with auto-assignment
-- =====================================================
CREATE TABLE tenant_{name}.teams (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR NOT NULL,
    description TEXT,
    manager_id UUID REFERENCES tenant_{name}.users(id),
    settings JSONB DEFAULT '{"auto_assign": true, "distribution_method": "round_robin", "max_tickets_per_agent": 20}'::jsonb NOT NULL,
    escalation_settings JSONB DEFAULT '{
        "allow_agent_escalation": false,
        "allowed_target_teams": [],
        "require_manager_approval": false,
        "auto_assign_on_receive": true,
        "notify_on_incoming_escalation": ["manager"]
    }'::jsonb NOT NULL,
    is_active BOOLEAN DEFAULT true NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

-- =====================================================
-- GLOBAL ESCALATION SETTINGS TABLE
-- Admin-level escalation configuration (singleton)
-- =====================================================
CREATE TABLE tenant_{name}.global_escalation_settings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    escalation_enabled BOOLEAN DEFAULT true NOT NULL,
    allowed_escalation_matrix JSONB DEFAULT '{"allowed_paths": [], "deny_all_except_listed": true}'::jsonb NOT NULL,
    require_escalation_reason BOOLEAN DEFAULT true NOT NULL,
    notify_source_manager_on_escalation BOOLEAN DEFAULT true NOT NULL,
    max_escalations_per_ticket INTEGER DEFAULT 3 NOT NULL,
    escalation_cooldown_hours INTEGER DEFAULT 1 NOT NULL,
    auto_escalation_enabled BOOLEAN DEFAULT false NOT NULL,
    auto_escalation_thresholds JSONB DEFAULT '{"warning_percent": 50, "critical_percent": 80, "response_threshold_hours": 24, "resolution_threshold_hours": 72}'::jsonb NOT NULL,
    notify_requester_on_escalation BOOLEAN DEFAULT false NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

-- =====================================================
-- TICKET PRIORITIES TABLE
-- =====================================================
CREATE TABLE tenant_{name}.ticket_priorities (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR NOT NULL UNIQUE,
    level INTEGER NOT NULL UNIQUE,
    color VARCHAR,
    response_time_hours INTEGER DEFAULT 4 NOT NULL,
    resolution_time_hours INTEGER DEFAULT 24 NOT NULL,
    is_default BOOLEAN DEFAULT false NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

-- =====================================================
-- TICKET CATEGORIES TABLE (Hierarchical)
-- =====================================================
CREATE TABLE tenant_{name}.ticket_categories (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR NOT NULL,
    description TEXT,
    parent_id UUID REFERENCES tenant_{name}.ticket_categories(id),
    default_priority_id UUID REFERENCES tenant_{name}.ticket_priorities(id),
    default_team_id UUID REFERENCES tenant_{name}.teams(id),
    is_active BOOLEAN DEFAULT true NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

-- =====================================================
-- TICKETS TABLE
-- Core ticketing with full lifecycle tracking
-- =====================================================
CREATE TABLE tenant_{name}.tickets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    ticket_number INTEGER NOT NULL DEFAULT nextval('tenant_{name}.tickets_ticket_number_seq'),
    subject VARCHAR NOT NULL,
    description TEXT,
    status VARCHAR NOT NULL DEFAULT 'open' CHECK (status IN (
        'open', 'in_progress', 'pending', 'resolved', 'closed'
    )),
    priority_id UUID REFERENCES tenant_{name}.ticket_priorities(id),
    category_id UUID REFERENCES tenant_{name}.ticket_categories(id),
    requester_id UUID REFERENCES tenant_{name}.users(id),
    assignee_id UUID REFERENCES tenant_{name}.users(id),
    team_id UUID REFERENCES tenant_{name}.teams(id),
    source VARCHAR DEFAULT 'web' CHECK (source IN (
        'web', 'email', 'api', 'chat', 'phone'
    )),
    tags TEXT[] DEFAULT ARRAY[]::TEXT[],
    metadata JSONB DEFAULT '{}'::jsonb NOT NULL,
    due_date TIMESTAMPTZ,
    first_response_at TIMESTAMPTZ,
    resolved_at TIMESTAMPTZ,
    closed_at TIMESTAMPTZ,
    -- Dual SLA deadlines
    sla_deadline TIMESTAMPTZ,
    response_due_at TIMESTAMPTZ,
    resolution_due_at TIMESTAMPTZ,
    -- Escalation tracking (legacy - SLA breach alerts)
    is_escalated BOOLEAN DEFAULT false NOT NULL,
    escalation_reason TEXT,
    escalation_type VARCHAR DEFAULT 'auto',
    escalated_at TIMESTAMPTZ,
    -- Cross-team escalation tracking
    escalated_from_team_id UUID REFERENCES tenant_{name}.teams(id),
    escalated_by_user_id UUID REFERENCES tenant_{name}.users(id),
    escalation_count INTEGER DEFAULT 0 NOT NULL,
    -- Manager review (intra-team escalation)
    needs_manager_review BOOLEAN DEFAULT false NOT NULL,
    manager_review_reason TEXT,
    manager_review_requested_at TIMESTAMPTZ,
    manager_review_requested_by UUID REFERENCES tenant_{name}.users(id),
    -- Chat integration
    chat_session_id UUID REFERENCES tenant_{name}.chat_sessions(id),
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

-- =====================================================
-- TICKET MESSAGES TABLE
-- =====================================================
CREATE TABLE tenant_{name}.ticket_messages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    ticket_id UUID NOT NULL REFERENCES tenant_{name}.tickets(id),
    sender_id UUID NOT NULL REFERENCES tenant_{name}.users(id),
    content TEXT NOT NULL,
    is_internal BOOLEAN DEFAULT false NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

-- =====================================================
-- ATTACHMENTS TABLE
-- =====================================================
CREATE TABLE tenant_{name}.attachments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    ticket_id UUID REFERENCES tenant_{name}.tickets(id),
    message_id UUID REFERENCES tenant_{name}.ticket_messages(id),
    file_name VARCHAR NOT NULL,
    file_path TEXT NOT NULL,
    file_size BIGINT NOT NULL,
    mime_type VARCHAR NOT NULL,
    uploaded_by UUID NOT NULL REFERENCES tenant_{name}.users(id),
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

-- =====================================================
-- NOTIFICATIONS TABLE
-- =====================================================
CREATE TABLE tenant_{name}.notifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES tenant_{name}.users(id),
    type VARCHAR NOT NULL CHECK (type IN (
        'ticket_created', 'ticket_assigned', 'ticket_updated', 'ticket_status_changed',
        'message_received', 'sla_breach', 'sla_warning',
        'response_sla_breach', 'response_sla_warning',
        'resolution_sla_breach', 'resolution_sla_warning', 'resolution_sla_critical',
        'extension_requested', 'extension_approved', 'extension_rejected',
        'team_assignment', 'priority_changed',
        'ticket_escalated', 'escalation_received', 'manager_review_requested', 'escalation_cancelled',
        'mention', 'escalation', 'system',
        'escalation_approval_required', 'escalation_approved', 'escalation_rejected', 'ticket_auto_assigned'
    )),
    title VARCHAR NOT NULL,
    content TEXT NOT NULL,
    priority VARCHAR DEFAULT 'medium' NOT NULL CHECK (priority IN (
        'low', 'medium', 'high', 'urgent'
    )),
    is_read BOOLEAN DEFAULT false NOT NULL,
    data JSONB DEFAULT '{}'::jsonb NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

-- =====================================================
-- CHAT SESSIONS TABLE
-- AI chat conversations with optional ticket linking
-- =====================================================
CREATE TABLE tenant_{name}.chat_sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES tenant_{name}.users(id),
    ticket_id UUID REFERENCES tenant_{name}.tickets(id),
    title VARCHAR,
    metadata JSONB DEFAULT '{}'::jsonb,
    channel VARCHAR DEFAULT 'web',
    started_at TIMESTAMPTZ DEFAULT NOW(),
    ended_at TIMESTAMPTZ,
    last_message_at TIMESTAMPTZ DEFAULT NOW()
);

-- =====================================================
-- CHAT MESSAGES TABLE
-- Individual messages with AI tracking
-- =====================================================
CREATE TABLE tenant_{name}.chat_messages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    session_id UUID NOT NULL REFERENCES tenant_{name}.chat_sessions(id),
    role VARCHAR NOT NULL CHECK (role IN ('user', 'assistant', 'system')),
    content TEXT NOT NULL,
    sources JSONB,
    embedding VECTOR(1536),
    metadata JSONB DEFAULT '{}'::jsonb,
    feedback VARCHAR CHECK (feedback IN ('positive', 'negative')),
    feedback_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- =====================================================
-- CHAT ATTACHMENTS TABLE
-- =====================================================
CREATE TABLE tenant_{name}.chat_attachments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    message_id UUID REFERENCES tenant_{name}.chat_messages(id),
    session_id UUID REFERENCES tenant_{name}.chat_sessions(id),
    file_name TEXT NOT NULL,
    file_path TEXT NOT NULL,
    file_type TEXT,
    file_size INTEGER,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- =====================================================
-- CHAT HANDOFF REQUESTS TABLE
-- Human agent handoff from AI chat
-- =====================================================
CREATE TABLE tenant_{name}.chat_handoff_requests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    session_id UUID NOT NULL REFERENCES tenant_{name}.chat_sessions(id),
    status VARCHAR DEFAULT 'pending' CHECK (status IN (
        'pending', 'accepted', 'declined', 'expired', 'cancelled'
    )),
    assigned_agent_id UUID REFERENCES tenant_{name}.users(id),
    requested_at TIMESTAMPTZ DEFAULT NOW(),
    accepted_at TIMESTAMPTZ,
    declined_at TIMESTAMPTZ,
    expired_at TIMESTAMPTZ,
    summary TEXT,
    priority VARCHAR DEFAULT 'normal' CHECK (priority IN (
        'low', 'normal', 'high', 'urgent'
    )),
    reason TEXT,
    metadata JSONB DEFAULT '{}'::jsonb
);

-- =====================================================
-- KNOWLEDGE ARTICLES TABLE
-- RAG knowledge base for AI chat
-- =====================================================
CREATE TABLE tenant_{name}.knowledge_articles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    title VARCHAR NOT NULL,
    content TEXT NOT NULL,
    summary TEXT,
    category VARCHAR,
    tags TEXT[] DEFAULT '{}'::TEXT[],
    source_file_path TEXT,
    source_file_name VARCHAR,
    source_file_type VARCHAR,
    metadata JSONB DEFAULT '{}'::jsonb,
    is_published BOOLEAN DEFAULT true,
    is_processing BOOLEAN DEFAULT false,
    processing_error TEXT,
    created_by UUID,
    updated_by UUID,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- =====================================================
-- KNOWLEDGE EMBEDDINGS TABLE
-- Vector chunks for semantic search (RAG)
-- =====================================================
CREATE TABLE tenant_{name}.knowledge_embeddings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    article_id UUID NOT NULL REFERENCES tenant_{name}.knowledge_articles(id),
    chunk_index INTEGER NOT NULL,
    chunk_text TEXT NOT NULL,
    chunk_tokens INTEGER,
    embedding VECTOR(1536),
    metadata JSONB DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- =====================================================
-- SUGGESTED QUESTIONS TABLE
-- Pre-configured questions for chat widget
-- =====================================================
CREATE TABLE tenant_{name}.suggested_questions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    question TEXT NOT NULL,
    category VARCHAR,
    display_order INTEGER DEFAULT 0,
    is_active BOOLEAN DEFAULT true,
    created_by UUID,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- =====================================================
-- MESSAGING CHANNELS TABLE
-- Multi-channel integration (WhatsApp, Telegram, etc.)
-- =====================================================
CREATE TABLE tenant_{name}.messaging_channels (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    channel_type VARCHAR NOT NULL,
    provider VARCHAR NOT NULL,
    is_enabled BOOLEAN DEFAULT false,
    config JSONB DEFAULT '{}'::jsonb,
    webhook_secret TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- =====================================================
-- WIDGET CONFIG TABLE
-- Chat widget customization per tenant
-- =====================================================
CREATE TABLE tenant_{name}.widget_config (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    is_enabled BOOLEAN DEFAULT true,
    allowed_domains TEXT[] DEFAULT '{}'::TEXT[],
    primary_color VARCHAR DEFAULT '#3B82F6',
    greeting_message TEXT DEFAULT 'مرحباً! كيف يمكنني مساعدتك؟',
    position VARCHAR DEFAULT 'bottom-right',
    logo_url TEXT,
    custom_css TEXT,
    metadata JSONB DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- =====================================================
-- BUSINESS SETTINGS TABLE
-- Working hours, timezone, holidays (singleton)
-- =====================================================
CREATE TABLE tenant_{name}.business_settings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    working_days INTEGER[] DEFAULT ARRAY[0,1,2,3,4] NOT NULL,
    working_hours_start TIME DEFAULT '08:00' NOT NULL,
    working_hours_end TIME DEFAULT '17:00' NOT NULL,
    timezone VARCHAR DEFAULT 'Asia/Riyadh' NOT NULL,
    holiday_dates DATE[] DEFAULT ARRAY[]::DATE[],
    holiday_names TEXT[] DEFAULT ARRAY[]::TEXT[],
    working_hours JSONB DEFAULT '{
        "friday": {"end": "17:00", "start": "09:00", "enabled": true},
        "monday": {"end": "17:00", "start": "09:00", "enabled": true},
        "sunday": {"end": "17:00", "start": "09:00", "enabled": false},
        "tuesday": {"end": "17:00", "start": "09:00", "enabled": true},
        "saturday": {"end": "17:00", "start": "09:00", "enabled": false},
        "thursday": {"end": "17:00", "start": "09:00", "enabled": true},
        "wednesday": {"end": "17:00", "start": "09:00", "enabled": true}
    }'::jsonb,
    holidays JSONB DEFAULT '[]'::jsonb,
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

-- =====================================================
-- TICKET SETTINGS TABLE
-- Priority mode, auto-assignment config (singleton)
-- =====================================================
CREATE TABLE tenant_{name}.ticket_settings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    priority_mode VARCHAR DEFAULT 'auto' NOT NULL CHECK (priority_mode IN ('auto', 'semi_auto', 'manual')),
    allow_priority_override_roles TEXT[] DEFAULT ARRAY['support_manager', 'system_admin'],
    require_category_selection BOOLEAN DEFAULT true NOT NULL,
    show_sla_preview BOOLEAN DEFAULT true NOT NULL,
    show_priority_to_customer BOOLEAN DEFAULT false NOT NULL,
    default_source VARCHAR DEFAULT 'web',
    auto_assign_on_create BOOLEAN DEFAULT true NOT NULL,
    require_description BOOLEAN DEFAULT true NOT NULL,
    min_description_length INTEGER DEFAULT 20,
    allow_customer_priority_selection BOOLEAN DEFAULT false NOT NULL,
    allow_customer_team_selection BOOLEAN DEFAULT false NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

-- =====================================================
-- TICKET ESCALATION HISTORY TABLE
-- Audit trail for cross-team escalations
-- =====================================================
CREATE TABLE tenant_{name}.ticket_escalation_history (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    ticket_id UUID NOT NULL REFERENCES tenant_{name}.tickets(id) ON DELETE CASCADE,
    escalation_number INTEGER NOT NULL,
    from_team_id UUID REFERENCES tenant_{name}.teams(id),
    from_team_name VARCHAR,
    to_team_id UUID NOT NULL REFERENCES tenant_{name}.teams(id),
    to_team_name VARCHAR,
    escalated_by UUID NOT NULL REFERENCES tenant_{name}.users(id),
    escalated_by_name VARCHAR,
    escalated_by_role VARCHAR,
    reason TEXT NOT NULL,
    previous_response_due_at TIMESTAMPTZ,
    previous_resolution_due_at TIMESTAMPTZ,
    previous_sla_status VARCHAR,
    new_response_due_at TIMESTAMPTZ,
    new_resolution_due_at TIMESTAMPTZ,
    was_pending_extension_cancelled BOOLEAN DEFAULT false,
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

-- =====================================================
-- PENDING ESCALATION REQUESTS TABLE
-- Manager approval workflow for escalations
-- =====================================================
CREATE TABLE tenant_{name}.pending_escalation_requests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    ticket_id UUID NOT NULL REFERENCES tenant_{name}.tickets(id) ON DELETE CASCADE,
    from_team_id UUID NOT NULL REFERENCES tenant_{name}.teams(id),
    to_team_id UUID NOT NULL REFERENCES tenant_{name}.teams(id),
    requested_by UUID NOT NULL REFERENCES tenant_{name}.users(id),
    reason TEXT NOT NULL,
    status VARCHAR DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
    reviewed_by UUID REFERENCES tenant_{name}.users(id),
    review_notes TEXT,
    requested_at TIMESTAMPTZ DEFAULT NOW(),
    reviewed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- =====================================================
-- SLA EXTENSION REQUESTS TABLE
-- Agent requests for SLA deadline extensions
-- =====================================================
CREATE TABLE tenant_{name}.sla_extension_requests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    ticket_id UUID NOT NULL REFERENCES tenant_{name}.tickets(id) ON DELETE CASCADE,
    requested_by UUID NOT NULL REFERENCES tenant_{name}.users(id),
    extension_type VARCHAR NOT NULL CHECK (extension_type IN ('response', 'resolution')),
    original_deadline TIMESTAMPTZ NOT NULL,
    requested_deadline TIMESTAMPTZ NOT NULL,
    extension_hours INTEGER NOT NULL,
    reason TEXT NOT NULL,
    status VARCHAR DEFAULT 'pending' NOT NULL CHECK (status IN ('pending', 'approved', 'rejected', 'cancelled')),
    reviewed_by UUID REFERENCES tenant_{name}.users(id),
    review_notes TEXT,
    reviewed_at TIMESTAMPTZ,
    request_number INTEGER DEFAULT 1 NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

-- =====================================================
-- TABLE RELATIONSHIPS SUMMARY
-- =====================================================
-- users → teams (many-to-one)
-- teams → users (manager_id)
-- tickets → users (requester, assignee, escalated_by, manager_review_requested_by)
-- tickets → teams (team_id, escalated_from_team_id)
-- tickets → ticket_priorities, ticket_categories, chat_sessions
-- ticket_categories → ticket_priorities (default_priority_id)
-- ticket_categories → teams (default_team_id)
-- ticket_messages → tickets, users
-- attachments → tickets, ticket_messages, users
-- notifications → users
-- chat_sessions → users, tickets
-- chat_messages → chat_sessions
-- chat_attachments → chat_messages, chat_sessions
-- chat_handoff_requests → chat_sessions, users
-- knowledge_embeddings → knowledge_articles
-- ticket_escalation_history → tickets, teams, users
-- pending_escalation_requests → tickets, teams, users
-- sla_extension_requests → tickets, users
-- global_escalation_settings: singleton config
-- business_settings: singleton config
-- ticket_settings: singleton config
-- =====================================================

-- =====================================================
-- FULL TABLE LIST (23 tables per tenant)
-- =====================================================
-- 1.  users                        - User management
-- 2.  teams                        - Support teams (with manager_id)
-- 3.  global_escalation_settings   - Admin escalation config
-- 4.  ticket_priorities            - Priority levels (with resolution_time)
-- 5.  ticket_categories            - Categories (with defaults)
-- 6.  tickets                      - Main tickets (with escalation tracking)
-- 7.  ticket_messages              - Ticket conversations
-- 8.  attachments                  - File attachments
-- 9.  notifications                - User notifications (28 types)
-- 10. chat_sessions                - AI chat sessions
-- 11. chat_messages                - Chat messages
-- 12. chat_attachments             - Chat file attachments
-- 13. chat_handoff_requests        - Agent handoff
-- 14. knowledge_articles           - KB articles
-- 15. knowledge_embeddings         - RAG vectors
-- 16. suggested_questions          - Widget questions
-- 17. messaging_channels           - Multi-channel config
-- 18. widget_config                - Chat widget settings
-- 19. business_settings            - Working hours/holidays
-- 20. ticket_settings              - Priority mode config
-- 21. ticket_escalation_history    - Escalation audit trail
-- 22. pending_escalation_requests  - Manager approval queue
-- 23. sla_extension_requests       - SLA extension requests
-- =====================================================
