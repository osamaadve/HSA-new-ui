-- =====================================================
-- HSA PRODUCTION SCHEMA FOR SUPABASE DEPLOYMENT
-- =====================================================
-- Generated from: tenant_nojomarwa (production-verified schema)
-- Last Updated: December 2024
-- 
-- This is the production-ready version with:
-- ✅ Full AI Chat & RAG Knowledge Base support
-- ✅ Notification system with preferences
-- ✅ Multi-channel messaging integration
-- ✅ Chat handoff to human agents
-- ✅ Complete schema isolation architecture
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
    settings JSONB DEFAULT '{"auto_assign": true, "distribution_method": "round_robin", "max_tickets_per_agent": 20}'::jsonb NOT NULL,
    is_active BOOLEAN DEFAULT true NOT NULL,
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
    sla_deadline TIMESTAMPTZ,
    -- Escalation tracking
    is_escalated BOOLEAN DEFAULT false NOT NULL,
    escalation_reason TEXT,
    escalation_type VARCHAR DEFAULT 'auto',
    escalated_at TIMESTAMPTZ,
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
        'ticket_created', 'ticket_assigned', 'ticket_updated', 
        'ticket_status_changed', 'message_received', 'sla_breach', 
        'sla_warning', 'team_assignment', 'priority_changed', 'system'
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
-- TABLE RELATIONSHIPS SUMMARY
-- =====================================================
-- users → teams (many-to-one)
-- tickets → users (requester, assignee)
-- tickets → teams, ticket_priorities, ticket_categories
-- tickets → chat_sessions (optional, for chat-originated tickets)
-- ticket_messages → tickets, users
-- attachments → tickets, ticket_messages, users
-- notifications → users
-- chat_sessions → users, tickets
-- chat_messages → chat_sessions
-- chat_attachments → chat_messages, chat_sessions
-- chat_handoff_requests → chat_sessions, users
-- knowledge_embeddings → knowledge_articles
-- =====================================================

-- =====================================================
-- FULL TABLE LIST (16 tables per tenant)
-- =====================================================
-- 1.  users                    - User management
-- 2.  teams                    - Support teams
-- 3.  ticket_priorities        - Priority levels
-- 4.  ticket_categories        - Ticket categories
-- 5.  tickets                  - Main tickets
-- 6.  ticket_messages          - Ticket conversations
-- 7.  attachments              - File attachments
-- 8.  notifications            - User notifications
-- 9.  chat_sessions            - AI chat sessions
-- 10. chat_messages            - Chat messages
-- 11. chat_attachments         - Chat file attachments
-- 12. chat_handoff_requests    - Agent handoff
-- 13. knowledge_articles       - KB articles
-- 14. knowledge_embeddings     - RAG vectors
-- 15. suggested_questions      - Widget questions
-- 16. messaging_channels       - Multi-channel config
-- 17. widget_config            - Chat widget settings
-- =====================================================
