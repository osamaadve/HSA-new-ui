-- =====================================================
-- HSA TENANT SCHEMA REFERENCE FOR AI CONTEXT
-- =====================================================
-- Generated from: tenant_nojomarwa (production-verified schema)
-- Last Updated: December 17, 2025
-- Phase 1 Updates: Added category defaults, business_settings, ticket_settings
-- 
-- PURPOSE: This file serves as the canonical reference for AI assistants
-- when building new features, writing queries, or understanding the 
-- database structure. This schema is cloned for each new tenant.
--
-- WARNING: This schema is for context only and is not meant to be run.
-- Table order and constraints may not be valid for execution.
-- =====================================================

-- =====================================================
-- USERS TABLE
-- Core user management with role-based access control
-- =====================================================
CREATE TABLE tenant_{name}.users (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  auth_user_id uuid NOT NULL,                    -- Links to Supabase Auth
  email character varying NOT NULL,
  full_name character varying,
  role character varying NOT NULL DEFAULT 'customer'::character varying 
    CHECK (role::text = ANY (ARRAY[
      'system_admin'::character varying, 
      'support_manager'::character varying, 
      'support_agent'::character varying, 
      'customer'::character varying
    ]::text[])),
  team_id uuid,                                  -- FK to teams
  avatar_url text,
  is_active boolean NOT NULL DEFAULT true,
  notification_preferences jsonb DEFAULT '{
    "sms": false, 
    "push": true, 
    "email": true, 
    "in_app": true,
    "events": {
      "sla_breach": {"sms": true, "push": true, "email": true, "in_app": true},
      "sla_warning": {"sms": false, "push": false, "email": true, "in_app": true},
      "ticket_created": {"sms": false, "push": true, "email": true, "in_app": true},
      "ticket_updated": {"sms": false, "push": false, "email": false, "in_app": true},
      "ticket_assigned": {"sms": false, "push": true, "email": true, "in_app": true},
      "message_received": {"sms": false, "push": true, "email": true, "in_app": true}
    }
  }'::jsonb,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  
  CONSTRAINT users_pkey PRIMARY KEY (id),
  CONSTRAINT users_team_id_fkey FOREIGN KEY (team_id) REFERENCES tenant_{name}.teams(id)
);

-- =====================================================
-- TEAMS TABLE
-- Support team organization with auto-assignment settings
-- =====================================================
CREATE TABLE tenant_{name}.teams (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  name character varying NOT NULL,
  description text,
  settings jsonb NOT NULL DEFAULT '{
    "auto_assign": true, 
    "distribution_method": "round_robin", 
    "max_tickets_per_agent": 20
  }'::jsonb,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  
  CONSTRAINT teams_pkey PRIMARY KEY (id)
);

-- =====================================================
-- TICKET PRIORITIES TABLE
-- Configurable priority levels with SLA response times
-- =====================================================
CREATE TABLE tenant_{name}.ticket_priorities (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  name character varying NOT NULL UNIQUE,
  level integer NOT NULL UNIQUE,                 -- Lower = higher priority
  color character varying,                       -- Hex color for UI
  response_time_hours integer NOT NULL DEFAULT 4,  -- SLA: First response deadline
  resolution_time_hours integer NOT NULL DEFAULT 24, -- SLA: Full resolution deadline (NEW)
  is_default boolean NOT NULL DEFAULT false,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  
  CONSTRAINT ticket_priorities_pkey PRIMARY KEY (id)
);

-- =====================================================
-- TICKET CATEGORIES TABLE
-- Hierarchical category structure (supports parent-child)
-- =====================================================
CREATE TABLE tenant_{name}.ticket_categories (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  name character varying NOT NULL,
  description text,
  parent_id uuid,                                -- Self-referencing for hierarchy
  is_active boolean NOT NULL DEFAULT true,
  default_priority_id uuid,                      -- Auto-assign priority for subcategories (NEW)
  default_team_id uuid,                          -- Auto-route to team for subcategories (NEW)
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  
  CONSTRAINT ticket_categories_pkey PRIMARY KEY (id),
  CONSTRAINT ticket_categories_parent_id_fkey FOREIGN KEY (parent_id) 
    REFERENCES tenant_{name}.ticket_categories(id),
  CONSTRAINT ticket_categories_priority_fkey FOREIGN KEY (default_priority_id)
    REFERENCES tenant_{name}.ticket_priorities(id) ON DELETE SET NULL,
  CONSTRAINT ticket_categories_team_fkey FOREIGN KEY (default_team_id)
    REFERENCES tenant_{name}.teams(id) ON DELETE SET NULL
);
-- NOTE: Subcategories (parent_id IS NOT NULL) should have default_priority_id set

-- =====================================================
-- TICKETS TABLE
-- Core ticketing with full lifecycle tracking
-- =====================================================
CREATE TABLE tenant_{name}.tickets (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  ticket_number integer NOT NULL DEFAULT nextval('tenant_{name}.tickets_ticket_number_seq'::regclass),
  subject character varying NOT NULL,
  description text,
  status character varying NOT NULL DEFAULT 'open'::character varying 
    CHECK (status::text = ANY (ARRAY[
      'open'::character varying, 
      'in_progress'::character varying, 
      'pending'::character varying, 
      'resolved'::character varying, 
      'closed'::character varying
    ]::text[])),
  priority_id uuid,                              -- FK to ticket_priorities
  category_id uuid,                              -- FK to ticket_categories
  requester_id uuid,                             -- FK to users (customer)
  assignee_id uuid,                              -- FK to users (agent)
  team_id uuid,                                  -- FK to teams
  source character varying DEFAULT 'web'::character varying 
    CHECK (source::text = ANY (ARRAY[
      'web'::character varying, 
      'email'::character varying, 
      'api'::character varying, 
      'chat'::character varying, 
      'phone'::character varying
    ]::text[])),
  tags text[] DEFAULT ARRAY[]::text[],
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  due_date timestamp with time zone,
  first_response_at timestamp with time zone,
  resolved_at timestamp with time zone,
  closed_at timestamp with time zone,
  
  -- DUAL SLA DEADLINES (Phase 1.1-1.2)
  sla_deadline timestamp with time zone,         -- Primary deadline (backward compat, usually = resolution_due_at)
  response_due_at timestamp with time zone,      -- First response deadline (calculated from priority.response_time_hours)
  resolution_due_at timestamp with time zone,    -- Full resolution deadline (calculated from priority.resolution_time_hours)
  
  -- Escalation tracking
  is_escalated boolean NOT NULL DEFAULT false,
  escalation_reason text,
  escalation_type character varying DEFAULT 'auto'::character varying,
  escalated_at timestamp with time zone,
  
  -- Chat integration
  chat_session_id uuid,                          -- FK to chat_sessions
  
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  
  CONSTRAINT tickets_pkey PRIMARY KEY (id),
  CONSTRAINT tickets_assignee_id_fkey FOREIGN KEY (assignee_id) REFERENCES tenant_{name}.users(id),
  CONSTRAINT tickets_category_id_fkey FOREIGN KEY (category_id) REFERENCES tenant_{name}.ticket_categories(id),
  CONSTRAINT tickets_priority_id_fkey FOREIGN KEY (priority_id) REFERENCES tenant_{name}.ticket_priorities(id),
  CONSTRAINT tickets_requester_id_fkey FOREIGN KEY (requester_id) REFERENCES tenant_{name}.users(id),
  CONSTRAINT tickets_team_id_fkey FOREIGN KEY (team_id) REFERENCES tenant_{name}.teams(id),
  CONSTRAINT tickets_chat_session_id_fkey FOREIGN KEY (chat_session_id) REFERENCES tenant_{name}.chat_sessions(id)
);

-- =====================================================
-- TICKET MESSAGES TABLE
-- Conversation threads on tickets (public & internal notes)
-- =====================================================
CREATE TABLE tenant_{name}.ticket_messages (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  ticket_id uuid NOT NULL,
  sender_id uuid NOT NULL,
  content text NOT NULL,
  is_internal boolean NOT NULL DEFAULT false,    -- Internal notes not visible to customers
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  
  CONSTRAINT ticket_messages_pkey PRIMARY KEY (id),
  CONSTRAINT ticket_messages_sender_id_fkey FOREIGN KEY (sender_id) REFERENCES tenant_{name}.users(id),
  CONSTRAINT ticket_messages_ticket_id_fkey FOREIGN KEY (ticket_id) REFERENCES tenant_{name}.tickets(id)
);

-- =====================================================
-- ATTACHMENTS TABLE
-- File attachments for tickets and messages
-- =====================================================
CREATE TABLE tenant_{name}.attachments (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  ticket_id uuid,
  message_id uuid,
  file_name character varying NOT NULL,
  file_path text NOT NULL,
  file_size bigint NOT NULL,
  mime_type character varying NOT NULL,
  uploaded_by uuid NOT NULL,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  
  CONSTRAINT attachments_pkey PRIMARY KEY (id),
  CONSTRAINT attachments_message_id_fkey FOREIGN KEY (message_id) REFERENCES tenant_{name}.ticket_messages(id),
  CONSTRAINT attachments_ticket_id_fkey FOREIGN KEY (ticket_id) REFERENCES tenant_{name}.tickets(id),
  CONSTRAINT attachments_uploaded_by_fkey FOREIGN KEY (uploaded_by) REFERENCES tenant_{name}.users(id)
);

-- =====================================================
-- NOTIFICATIONS TABLE
-- In-app notification system with type-based filtering
-- =====================================================
CREATE TABLE tenant_{name}.notifications (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  type character varying NOT NULL 
    CHECK (type::text = ANY (ARRAY[
      'ticket_created'::character varying, 
      'ticket_assigned'::character varying, 
      'ticket_updated'::character varying, 
      'ticket_status_changed'::character varying, 
      'message_received'::character varying, 
      'sla_breach'::character varying, 
      'sla_warning'::character varying, 
      'team_assignment'::character varying, 
      'priority_changed'::character varying, 
      'system'::character varying
    ]::text[])),
  title character varying NOT NULL,
  content text NOT NULL,
  priority character varying NOT NULL DEFAULT 'medium'::character varying 
    CHECK (priority::text = ANY (ARRAY[
      'low'::character varying, 
      'medium'::character varying, 
      'high'::character varying, 
      'urgent'::character varying
    ]::text[])),
  is_read boolean NOT NULL DEFAULT false,
  data jsonb NOT NULL DEFAULT '{}'::jsonb,       -- Additional context (ticket_id, etc.)
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  
  CONSTRAINT notifications_pkey PRIMARY KEY (id),
  CONSTRAINT notifications_user_id_fkey FOREIGN KEY (user_id) REFERENCES tenant_{name}.users(id)
);

-- =====================================================
-- CHAT SESSIONS TABLE
-- AI chat conversations with optional ticket linking
-- =====================================================
CREATE TABLE tenant_{name}.chat_sessions (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  user_id uuid,                                  -- Can be null for anonymous chats
  ticket_id uuid,                                -- Linked ticket (if created from chat)
  title character varying,
  metadata jsonb DEFAULT '{}'::jsonb,
  channel character varying DEFAULT 'web'::character varying,
  started_at timestamp with time zone DEFAULT now(),
  ended_at timestamp with time zone,
  last_message_at timestamp with time zone DEFAULT now(),
  
  CONSTRAINT chat_sessions_pkey PRIMARY KEY (id),
  CONSTRAINT chat_sessions_user_id_fkey FOREIGN KEY (user_id) REFERENCES tenant_{name}.users(id),
  CONSTRAINT chat_sessions_ticket_id_fkey FOREIGN KEY (ticket_id) REFERENCES tenant_{name}.tickets(id)
);

-- =====================================================
-- CHAT MESSAGES TABLE
-- Individual messages in chat sessions with AI tracking
-- =====================================================
CREATE TABLE tenant_{name}.chat_messages (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  session_id uuid NOT NULL,
  role character varying NOT NULL 
    CHECK (role::text = ANY (ARRAY[
      'user'::character varying, 
      'assistant'::character varying, 
      'system'::character varying
    ]::text[])),
  content text NOT NULL,
  sources jsonb,                                 -- Knowledge base sources used
  embedding vector(1536),                        -- OpenAI embeddings for semantic search
  metadata jsonb DEFAULT '{}'::jsonb,
  feedback character varying 
    CHECK (feedback::text = ANY (ARRAY[
      'positive'::character varying, 
      'negative'::character varying
    ]::text[])),
  feedback_at timestamp with time zone,
  created_at timestamp with time zone DEFAULT now(),
  
  CONSTRAINT chat_messages_pkey PRIMARY KEY (id),
  CONSTRAINT chat_messages_session_id_fkey FOREIGN KEY (session_id) REFERENCES tenant_{name}.chat_sessions(id)
);

-- =====================================================
-- CHAT ATTACHMENTS TABLE
-- File attachments in chat conversations
-- =====================================================
CREATE TABLE tenant_{name}.chat_attachments (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  message_id uuid,
  session_id uuid,
  file_name text NOT NULL,
  file_path text NOT NULL,
  file_type text,
  file_size integer,
  created_at timestamp with time zone DEFAULT now(),
  
  CONSTRAINT chat_attachments_pkey PRIMARY KEY (id),
  CONSTRAINT chat_attachments_message_id_fkey FOREIGN KEY (message_id) REFERENCES tenant_{name}.chat_messages(id),
  CONSTRAINT chat_attachments_session_id_fkey FOREIGN KEY (session_id) REFERENCES tenant_{name}.chat_sessions(id)
);

-- =====================================================
-- CHAT HANDOFF REQUESTS TABLE
-- Human agent handoff from AI chat
-- =====================================================
CREATE TABLE tenant_{name}.chat_handoff_requests (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  session_id uuid NOT NULL,
  status character varying DEFAULT 'pending'::character varying 
    CHECK (status::text = ANY (ARRAY[
      'pending'::character varying, 
      'accepted'::character varying, 
      'declined'::character varying, 
      'expired'::character varying, 
      'cancelled'::character varying
    ]::text[])),
  assigned_agent_id uuid,
  requested_at timestamp with time zone DEFAULT now(),
  accepted_at timestamp with time zone,
  declined_at timestamp with time zone,
  expired_at timestamp with time zone,
  summary text,                                  -- AI-generated conversation summary
  priority character varying DEFAULT 'normal'::character varying 
    CHECK (priority::text = ANY (ARRAY[
      'low'::character varying, 
      'normal'::character varying, 
      'high'::character varying, 
      'urgent'::character varying
    ]::text[])),
  reason text,
  metadata jsonb DEFAULT '{}'::jsonb,
  
  CONSTRAINT chat_handoff_requests_pkey PRIMARY KEY (id),
  CONSTRAINT chat_handoff_requests_session_id_fkey FOREIGN KEY (session_id) REFERENCES tenant_{name}.chat_sessions(id),
  CONSTRAINT chat_handoff_requests_assigned_agent_id_fkey FOREIGN KEY (assigned_agent_id) REFERENCES tenant_{name}.users(id)
);

-- =====================================================
-- KNOWLEDGE ARTICLES TABLE
-- RAG knowledge base for AI chat responses
-- =====================================================
CREATE TABLE tenant_{name}.knowledge_articles (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  title character varying NOT NULL,
  content text NOT NULL,
  summary text,
  category character varying,
  tags text[] DEFAULT '{}'::text[],
  source_file_path text,                         -- Original file if imported
  source_file_name character varying,
  source_file_type character varying,
  metadata jsonb DEFAULT '{}'::jsonb,
  is_published boolean DEFAULT true,
  is_processing boolean DEFAULT false,           -- Currently being processed
  processing_error text,
  created_by uuid,
  updated_by uuid,
  created_at timestamp with time zone DEFAULT now(),
  updated_at timestamp with time zone DEFAULT now(),
  
  CONSTRAINT knowledge_articles_pkey PRIMARY KEY (id)
);

-- =====================================================
-- KNOWLEDGE EMBEDDINGS TABLE
-- Vector chunks for semantic search (RAG)
-- =====================================================
CREATE TABLE tenant_{name}.knowledge_embeddings (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  article_id uuid NOT NULL,
  chunk_index integer NOT NULL,                  -- Order within article
  chunk_text text NOT NULL,
  chunk_tokens integer,                          -- Token count for context management
  embedding vector(1536),                        -- OpenAI text-embedding-ada-002
  metadata jsonb DEFAULT '{}'::jsonb,
  created_at timestamp with time zone DEFAULT now(),
  
  CONSTRAINT knowledge_embeddings_pkey PRIMARY KEY (id),
  CONSTRAINT knowledge_embeddings_article_id_fkey FOREIGN KEY (article_id) 
    REFERENCES tenant_{name}.knowledge_articles(id)
);

-- =====================================================
-- SUGGESTED QUESTIONS TABLE
-- Pre-configured questions for chat widget
-- =====================================================
CREATE TABLE tenant_{name}.suggested_questions (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  question text NOT NULL,
  category character varying,
  display_order integer DEFAULT 0,
  is_active boolean DEFAULT true,
  created_by uuid,
  created_at timestamp with time zone DEFAULT now(),
  updated_at timestamp with time zone DEFAULT now(),
  
  CONSTRAINT suggested_questions_pkey PRIMARY KEY (id)
);

-- =====================================================
-- MESSAGING CHANNELS TABLE
-- Multi-channel integration configuration
-- =====================================================
CREATE TABLE tenant_{name}.messaging_channels (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  channel_type character varying NOT NULL,       -- whatsapp, telegram, sms, etc.
  provider character varying NOT NULL,           -- twilio, vonage, etc.
  is_enabled boolean DEFAULT false,
  config jsonb DEFAULT '{}'::jsonb,              -- Provider-specific settings
  webhook_secret text,
  created_at timestamp with time zone DEFAULT now(),
  updated_at timestamp with time zone DEFAULT now(),
  
  CONSTRAINT messaging_channels_pkey PRIMARY KEY (id)
);

-- =====================================================
-- WIDGET CONFIG TABLE
-- Chat widget customization per tenant
-- =====================================================
CREATE TABLE tenant_{name}.widget_config (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  is_enabled boolean DEFAULT true,
  allowed_domains text[] DEFAULT '{}'::text[],
  primary_color character varying DEFAULT '#3B82F6'::character varying,
  greeting_message text DEFAULT 'مرحباً! كيف يمكنني مساعدتك؟'::text,
  position character varying DEFAULT 'bottom-right'::character varying,
  logo_url text,
  custom_css text,
  metadata jsonb DEFAULT '{}'::jsonb,
  created_at timestamp with time zone DEFAULT now(),
  updated_at timestamp with time zone DEFAULT now(),
  
  CONSTRAINT widget_config_pkey PRIMARY KEY (id)
);

-- =====================================================
-- BUSINESS SETTINGS TABLE (NEW - Phase 1)
-- Working hours, timezone, holidays, escalation config
-- =====================================================
CREATE TABLE tenant_{name}.business_settings (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  
  -- Working Hours Configuration
  working_days integer[] NOT NULL DEFAULT ARRAY[0,1,2,3,4], -- 0=Sun, 1=Mon, etc. (Arabic week: Sun-Thu)
  working_hours_start time NOT NULL DEFAULT '08:00',
  working_hours_end time NOT NULL DEFAULT '17:00',
  timezone character varying NOT NULL DEFAULT 'Asia/Riyadh',
  
  -- Holiday Management
  holiday_dates date[] DEFAULT ARRAY[]::date[],
  holiday_names text[] DEFAULT ARRAY[]::text[],
  
  -- Escalation Thresholds (percentage of SLA time elapsed)
  escalation_thresholds jsonb NOT NULL DEFAULT '{"warning_percent": 50, "critical_percent": 80, "auto_escalate_percent": 100}'::jsonb,
  
  -- Auto-escalation Settings
  auto_escalate_enabled boolean NOT NULL DEFAULT true,
  escalate_to_manager boolean NOT NULL DEFAULT true,
  escalate_notify_requester boolean NOT NULL DEFAULT false,
  
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  
  CONSTRAINT business_settings_pkey PRIMARY KEY (id)
);
-- NOTE: Singleton table - only one row per tenant (enforced by unique index)

-- =====================================================
-- TICKET SETTINGS TABLE (NEW - Phase 1)
-- Priority mode, auto-assignment, customer portal config
-- =====================================================
CREATE TABLE tenant_{name}.ticket_settings (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  
  -- Priority Mode Control
  -- 'auto': Priority always derived from subcategory (customer can't change)
  -- 'semi_auto': Priority suggested from subcategory, authorized roles can override
  -- 'manual': Priority must be selected manually
  priority_mode character varying NOT NULL DEFAULT 'auto'
    CHECK (priority_mode IN ('auto', 'semi_auto', 'manual')),
  
  -- Role-based Override Permissions (for semi_auto mode)
  allow_priority_override_roles character varying[] DEFAULT ARRAY['support_manager', 'system_admin'],
  
  -- UX Controls
  require_category_selection boolean NOT NULL DEFAULT true,
  show_sla_preview boolean NOT NULL DEFAULT true,
  show_priority_to_customer boolean NOT NULL DEFAULT false,
  
  -- Ticket Defaults
  default_source character varying DEFAULT 'web',
  auto_assign_on_create boolean NOT NULL DEFAULT true,
  require_description boolean NOT NULL DEFAULT true,
  min_description_length integer DEFAULT 20,
  
  -- Customer Portal Settings
  allow_customer_priority_selection boolean NOT NULL DEFAULT false,
  allow_customer_team_selection boolean NOT NULL DEFAULT false,
  
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  
  CONSTRAINT ticket_settings_pkey PRIMARY KEY (id)
);
-- NOTE: Singleton table - only one row per tenant (enforced by unique index)

-- =====================================================
-- SLA EXTENSION REQUESTS TABLE [NEW - Phase 2.1]
-- Tracks agent extension requests requiring manager approval
-- =====================================================
CREATE TABLE tenant_{name}.sla_extension_requests (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  ticket_id uuid NOT NULL,                       -- FK to tickets
  requested_by uuid NOT NULL,                    -- FK to users (agent)
  extension_type character varying NOT NULL      -- 'response' or 'resolution'
    CHECK (extension_type IN ('response', 'resolution')),
  original_deadline timestamp with time zone NOT NULL,
  requested_deadline timestamp with time zone NOT NULL,
  extension_hours integer NOT NULL,
  reason text NOT NULL,
  status character varying NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'approved', 'rejected', 'cancelled')),
  reviewed_by uuid,                              -- FK to users (manager)
  review_notes text,
  reviewed_at timestamp with time zone,
  request_number integer NOT NULL DEFAULT 1,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  
  CONSTRAINT sla_extension_requests_pkey PRIMARY KEY (id),
  CONSTRAINT sla_extension_requests_ticket_id_fkey FOREIGN KEY (ticket_id) REFERENCES tenant_{name}.tickets(id) ON DELETE CASCADE,
  CONSTRAINT sla_extension_requests_requested_by_fkey FOREIGN KEY (requested_by) REFERENCES tenant_{name}.users(id),
  CONSTRAINT sla_extension_requests_reviewed_by_fkey FOREIGN KEY (reviewed_by) REFERENCES tenant_{name}.users(id)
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
-- ticket_categories → ticket_priorities (default_priority_id) [NEW]
-- ticket_categories → teams (default_team_id) [NEW]
-- business_settings: singleton config table [NEW]
-- ticket_settings: singleton config table [NEW]
-- sla_extension_requests → tickets, users [NEW]
-- =====================================================

-- =====================================================
-- COMMON QUERIES REFERENCE
-- =====================================================

-- Get tickets with full details:
-- SELECT t.*, u.full_name as requester_name, a.full_name as assignee_name,
--        tp.name as priority_name, tc.name as category_name, tm.name as team_name
-- FROM tenant_{name}.tickets t
-- LEFT JOIN tenant_{name}.users u ON t.requester_id = u.id
-- LEFT JOIN tenant_{name}.users a ON t.assignee_id = a.id
-- LEFT JOIN tenant_{name}.ticket_priorities tp ON t.priority_id = tp.id
-- LEFT JOIN tenant_{name}.ticket_categories tc ON t.category_id = tc.id
-- LEFT JOIN tenant_{name}.teams tm ON t.team_id = tm.id

-- Get chat session with messages:
-- SELECT cs.*, cm.* FROM tenant_{name}.chat_sessions cs
-- JOIN tenant_{name}.chat_messages cm ON cm.session_id = cs.id
-- WHERE cs.id = ?

-- Semantic search in knowledge base:
-- SELECT ka.*, ke.chunk_text, ke.embedding <=> ? as distance
-- FROM tenant_{name}.knowledge_embeddings ke
-- JOIN tenant_{name}.knowledge_articles ka ON ke.article_id = ka.id
-- WHERE ka.is_published = true
-- ORDER BY ke.embedding <=> ?
-- LIMIT 5
