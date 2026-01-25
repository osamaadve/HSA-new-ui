-- =====================================================
-- HSA TENANT SCHEMA REFERENCE FOR AI CONTEXT
-- =====================================================
-- Generated from: tenant_nojomarwa (production-verified schema)
-- Last Updated: January 13, 2026
-- Phase 1 Updates: Added category defaults, business_settings, ticket_settings
-- Phase 2 Updates: SLA extension requests, dual SLA deadlines
-- Team Escalation Updates: Added manager_id to teams, global_escalation_settings table,
--   ticket escalation tracking fields, ticket_escalation_history table,
--   pending_escalation_requests table (manager approval workflow)
-- Ticket Status Updates: Added solved status, client evaluation fields,
--   ticket_status_history table, pending_status_notifications table,
--   pending_transfer_requests table, status_permissions in teams
-- Civil Services Updates (Phase 4): Added districts table, service_catalog table,
--   district_id in users and tickets, service_catalog_id in tickets,
--   SLA fields and section_code in ticket_categories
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
  
  district_id uuid,                               -- FK to districts (Civil Services)
  
  CONSTRAINT users_pkey PRIMARY KEY (id),
  CONSTRAINT users_team_id_fkey FOREIGN KEY (team_id) REFERENCES tenant_{name}.teams(id),
  CONSTRAINT users_district_id_fkey FOREIGN KEY (district_id) REFERENCES tenant_{name}.districts(id)
);

-- =====================================================
-- DISTRICTS TABLE (Civil Services)
-- Administrative districts for location tagging
-- =====================================================
CREATE TABLE tenant_{name}.districts (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  code character varying(50) NOT NULL UNIQUE,      -- URL-safe code: 'jabal_habashy'
  name_ar character varying(100) NOT NULL,         -- Arabic name: 'جبل حبشي'
  name_en character varying(100),                  -- English name: 'Jabal Habashy'
  parent_district_id uuid,                         -- FK to self for hierarchy
  district_type character varying(20) DEFAULT 'district'
    CHECK (district_type IN ('governorate', 'district', 'subdistrict')),
  display_order integer DEFAULT 0,
  is_active boolean DEFAULT true,
  created_at timestamp with time zone DEFAULT now(),
  updated_at timestamp with time zone DEFAULT now(),
  
  CONSTRAINT districts_pkey PRIMARY KEY (id),
  CONSTRAINT districts_parent_fkey FOREIGN KEY (parent_district_id) REFERENCES tenant_{name}.districts(id)
);
-- Used for: Customer location tagging, ticket routing, geographic filtering

-- =====================================================
-- SERVICE_CATALOG TABLE (Civil Services)
-- Civil service reference data with requirements and fees
-- =====================================================
CREATE TABLE tenant_{name}.service_catalog (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  
  -- Classification
  section_code character varying(20) NOT NULL,     -- 'traffic', 'civil_id', etc.
  section_name_ar character varying(100) NOT NULL, -- 'المرور والنقل'
  section_name_en character varying(100),          -- 'Traffic and Transport'
  agency_name_ar character varying(200),           -- 'الإدارة العامة للمرور'
  
  -- Service Details
  service_name_ar character varying(200) NOT NULL, -- 'إصدار رخصة قيادة جديدة'
  service_name_en character varying(200),          -- 'Issue New Driving License'
  description_ar text,                             -- Full description
  description_en text,
  
  -- Requirements (JSON arrays)
  conditions jsonb DEFAULT '[]'::jsonb,            -- ["بلوغ 18 سنة", ...]
  required_documents jsonb DEFAULT '[]'::jsonb,    -- ["البطاقة الشخصية", ...]
  
  -- Fees & Duration
  fees_text character varying(100),                -- 'مجاني' or '2,050 ريال'
  fees_amount integer,                             -- 2050 (numeric for filtering)
  duration_text character varying(100),            -- 'يوم واحد'
  duration_hours integer,                          -- 8 (for SLA calculation)
  
  -- Workflow Steps
  workflow jsonb DEFAULT '[]'::jsonb,              -- [{"step":1,"text":"تقديم الطلب"},...]
  
  -- Linking
  category_id uuid,                                -- FK to ticket_categories (auto-routing)
  knowledge_article_id uuid,                       -- FK to knowledge_articles (AI/RAG)
  
  -- Legal & Meta
  legal_reference text,                            -- 'قانون المرور رقم 46'
  display_order integer DEFAULT 0,
  is_active boolean DEFAULT true,
  created_at timestamp with time zone DEFAULT now(),
  updated_at timestamp with time zone DEFAULT now(),
  
  CONSTRAINT service_catalog_pkey PRIMARY KEY (id),
  CONSTRAINT service_catalog_category_fkey FOREIGN KEY (category_id) REFERENCES tenant_{name}.ticket_categories(id),
  CONSTRAINT service_catalog_kb_fkey FOREIGN KEY (knowledge_article_id) REFERENCES tenant_{name}.knowledge_articles(id)
);
-- Used for: AI chatbot context, auto-routing, service requirements lookup

-- =====================================================
-- TEAMS TABLE
-- Support team organization with auto-assignment settings
-- Added: manager_id (FK to users), escalation_settings, status_permissions
-- =====================================================
CREATE TABLE tenant_{name}.teams (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  name character varying NOT NULL,
  description text,
  manager_id uuid,                               -- FK to users (support_manager) - team owner (nullable)
  settings jsonb NOT NULL DEFAULT '{
    "auto_assign": true, 
    "distribution_method": "round_robin", 
    "max_tickets_per_agent": 20
  }'::jsonb,
  escalation_settings jsonb NOT NULL DEFAULT '{    -- Team escalation configuration
    "allow_agent_escalation": false,
    "allowed_target_teams": [],
    "require_manager_approval": false,
    "auto_assign_on_receive": true,
    "notify_on_incoming_escalation": ["manager"]
  }'::jsonb,
  status_permissions jsonb DEFAULT '{              -- Agent status change permissions
    "allow_agent_close": false,
    "allow_agent_pending": true
  }'::jsonb,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  
  CONSTRAINT teams_pkey PRIMARY KEY (id),
  CONSTRAINT teams_manager_id_fkey FOREIGN KEY (manager_id) 
    REFERENCES tenant_{name}.users(id)
);
-- TRIGGER: tr_validate_team_manager ensures manager_id is a support_manager

-- =====================================================
-- GLOBAL ESCALATION SETTINGS TABLE
-- Singleton table for admin-level escalation configuration
-- =====================================================
CREATE TABLE tenant_{name}.global_escalation_settings (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  escalation_enabled boolean NOT NULL DEFAULT true,
  allowed_escalation_matrix jsonb NOT NULL DEFAULT '{
    "allowed_paths": [],
    "deny_all_except_listed": true
  }'::jsonb,
  require_escalation_reason boolean NOT NULL DEFAULT true,
  notify_source_manager_on_escalation boolean NOT NULL DEFAULT true,
  max_escalations_per_ticket integer NOT NULL DEFAULT 3,
  escalation_cooldown_hours integer NOT NULL DEFAULT 1,
  auto_escalation_enabled boolean NOT NULL DEFAULT false,
  auto_escalation_thresholds jsonb NOT NULL DEFAULT '{
    "warning_percent": 50,
    "critical_percent": 80,
    "response_threshold_hours": 24,
    "resolution_threshold_hours": 72
  }'::jsonb,
  notify_requester_on_escalation boolean NOT NULL DEFAULT false,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  
  CONSTRAINT global_escalation_settings_pkey PRIMARY KEY (id)
);
-- NOTE: Singleton constraint ensures only one row per schema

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
  resolution_time_hours integer NOT NULL DEFAULT 24, -- SLA: Full resolution deadline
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
  default_priority_id uuid,                      -- Auto-assign priority for subcategories
  default_team_id uuid,                          -- Auto-route to team for subcategories
  
  -- Civil Services SLA fields (Phase 4)
  sla_response_hours integer,                    -- Override response SLA (takes precedence over priority)
  sla_resolution_hours integer,                  -- Override resolution SLA
  icon character varying(50),                    -- Emoji or icon identifier for UI
  section_code character varying(20),            -- Link to service section ('traffic', 'civil_id', etc.)
  
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  
  CONSTRAINT ticket_categories_pkey PRIMARY KEY (id),
  CONSTRAINT ticket_categories_parent_id_fkey FOREIGN KEY (parent_id) 
    REFERENCES tenant_{name}.ticket_categories(id),
  CONSTRAINT ticket_categories_priority_fkey FOREIGN KEY (default_priority_id)
    REFERENCES tenant_{name}.ticket_priorities(id) ON DELETE SET NULL,
  CONSTRAINT ticket_categories_default_team_id_fkey FOREIGN KEY (default_team_id)
    REFERENCES tenant_{name}.teams(id) ON DELETE SET NULL
);
-- NOTE: Subcategories (parent_id IS NOT NULL) should have default_priority_id set
-- Civil Services: category SLA takes precedence over priority SLA when set

-- =====================================================
-- TICKETS TABLE
-- Core ticketing with full lifecycle tracking
-- Status: open → in_progress → pending → resolved → solved → closed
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
      'solved'::character varying,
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
      'phone'::character varying,
      'whatsapp'::character varying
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
  
  -- Legacy escalation tracking (SLA breach alerts)
  is_escalated boolean NOT NULL DEFAULT false,
  escalation_reason text,
  escalation_type character varying DEFAULT 'auto'::character varying,
  escalated_at timestamp with time zone,
  
  -- Cross-team escalation tracking
  escalated_from_team_id uuid,                   -- Previous team before escalation (prevents circular escalation)
  escalated_by_user_id uuid,                     -- User who initiated the escalation
  escalation_count integer NOT NULL DEFAULT 0,   -- Total escalation count (for max limit enforcement)
  
  -- Manager review fields (intra-team escalation)
  needs_manager_review boolean NOT NULL DEFAULT false,
  manager_review_reason text,
  manager_review_requested_at timestamp with time zone,
  manager_review_requested_by uuid,
  
  -- Solved status and client evaluation
  solved_at timestamp with time zone,            -- When ticket was marked as solved by agent
  client_evaluation character varying            -- Customer's evaluation of the solution
    CHECK (client_evaluation::text = ANY (ARRAY[
      'accepted'::character varying, 
      'rejected'::character varying, 
      NULL::character varying
    ]::text[])),
  client_evaluation_at timestamp with time zone,
  client_evaluation_notes text,                  -- Customer's feedback notes
  client_evaluation_rating integer               -- 1-5 star rating
    CHECK (client_evaluation_rating >= 1 AND client_evaluation_rating <= 5),
  
  -- Civil Services (Phase 4)
  district_id uuid,                              -- FK to districts (location tagging)
  service_catalog_id uuid,                       -- FK to service_catalog (service linking)
  
  -- Chat integration
  chat_session_id uuid,                          -- FK to chat_sessions
  whatsapp_contact_id uuid,                      -- FK to whatsapp_contacts (for WhatsApp tickets)
  
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  
  CONSTRAINT tickets_pkey PRIMARY KEY (id),
  CONSTRAINT tickets_assignee_id_fkey FOREIGN KEY (assignee_id) REFERENCES tenant_{name}.users(id),
  CONSTRAINT tickets_category_id_fkey FOREIGN KEY (category_id) REFERENCES tenant_{name}.ticket_categories(id),
  CONSTRAINT tickets_priority_id_fkey FOREIGN KEY (priority_id) REFERENCES tenant_{name}.ticket_priorities(id),
  CONSTRAINT tickets_requester_id_fkey FOREIGN KEY (requester_id) REFERENCES tenant_{name}.users(id),
  CONSTRAINT tickets_team_id_fkey FOREIGN KEY (team_id) REFERENCES tenant_{name}.teams(id),
  CONSTRAINT tickets_chat_session_id_fkey FOREIGN KEY (chat_session_id) REFERENCES tenant_{name}.chat_sessions(id),
  CONSTRAINT tickets_escalated_from_team_fkey FOREIGN KEY (escalated_from_team_id) REFERENCES tenant_{name}.teams(id) ON DELETE SET NULL,
  CONSTRAINT tickets_escalated_by_fkey FOREIGN KEY (escalated_by_user_id) REFERENCES tenant_{name}.users(id) ON DELETE SET NULL,
  CONSTRAINT tickets_manager_review_by_fkey FOREIGN KEY (manager_review_requested_by) REFERENCES tenant_{name}.users(id) ON DELETE SET NULL,
  -- Civil Services FKs
  CONSTRAINT tickets_district_id_fkey FOREIGN KEY (district_id) REFERENCES tenant_{name}.districts(id),
  CONSTRAINT tickets_service_catalog_id_fkey FOREIGN KEY (service_catalog_id) REFERENCES tenant_{name}.service_catalog(id)
);
-- TRIGGER: tr_reset_sla_on_reassignment resets SLA deadlines when team_id or assignee_id changes
-- Civil Services: district_id auto-inherited from requester, category SLA takes precedence over priority SLA

-- =====================================================
-- TICKET STATUS HISTORY TABLE
-- Audit trail for all ticket status changes
-- =====================================================
CREATE TABLE tenant_{name}.ticket_status_history (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  ticket_id uuid NOT NULL,                       -- FK to tickets
  from_status character varying NOT NULL,        -- Previous status
  to_status character varying NOT NULL,          -- New status
  changed_by uuid NOT NULL,                      -- User who changed the status
  changed_by_role character varying NOT NULL,    -- Role of the user at the time
  reason text,                                   -- Optional reason for status change
  solution_summary text,                         -- Summary when resolving/solving
  metadata jsonb DEFAULT '{}'::jsonb,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  
  CONSTRAINT ticket_status_history_pkey PRIMARY KEY (id),
  CONSTRAINT ticket_status_history_ticket_id_fkey FOREIGN KEY (ticket_id) REFERENCES tenant_{name}.tickets(id),
  CONSTRAINT ticket_status_history_changed_by_fkey FOREIGN KEY (changed_by) REFERENCES tenant_{name}.users(id)
);

-- =====================================================
-- TICKET ESCALATION HISTORY TABLE
-- Audit trail for all cross-team escalation events
-- =====================================================
CREATE TABLE tenant_{name}.ticket_escalation_history (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  ticket_id uuid NOT NULL,                         -- FK to tickets
  escalation_number integer NOT NULL,              -- 1, 2, 3... sequence
  from_team_id uuid,                               -- Source team (nullable for first assignment)
  from_team_name character varying,                -- Denormalized for history preservation
  to_team_id uuid NOT NULL,                        -- Target team
  to_team_name character varying,                  -- Denormalized for history preservation
  escalated_by uuid NOT NULL,                      -- User who initiated
  escalated_by_name character varying,             -- Denormalized
  escalated_by_role character varying,             -- 'support_agent', 'support_manager', 'system_admin'
  reason text NOT NULL,                            -- Required escalation reason
  
  -- SLA snapshot BEFORE escalation
  previous_response_due_at timestamp with time zone,
  previous_resolution_due_at timestamp with time zone,
  previous_sla_status character varying,           -- 'on_track', 'warning', 'critical', 'breached'
  
  -- SLA snapshot AFTER escalation (new deadlines)
  new_response_due_at timestamp with time zone,
  new_resolution_due_at timestamp with time zone,
  
  was_pending_extension_cancelled boolean DEFAULT false,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  
  CONSTRAINT ticket_escalation_history_pkey PRIMARY KEY (id),
  CONSTRAINT ticket_escalation_history_ticket_fkey FOREIGN KEY (ticket_id) REFERENCES tenant_{name}.tickets(id) ON DELETE CASCADE,
  CONSTRAINT ticket_escalation_history_from_team_fkey FOREIGN KEY (from_team_id) REFERENCES tenant_{name}.teams(id) ON DELETE SET NULL,
  CONSTRAINT ticket_escalation_history_to_team_fkey FOREIGN KEY (to_team_id) REFERENCES tenant_{name}.teams(id) ON DELETE SET NULL,
  CONSTRAINT ticket_escalation_history_escalated_by_fkey FOREIGN KEY (escalated_by) REFERENCES tenant_{name}.users(id) ON DELETE SET NULL
);

-- =====================================================
-- PENDING ESCALATION REQUESTS TABLE
-- Manager approval workflow for escalations
-- =====================================================
CREATE TABLE tenant_{name}.pending_escalation_requests (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  ticket_id uuid NOT NULL,                         -- FK to tickets
  from_team_id uuid NOT NULL,                      -- Source team
  to_team_id uuid NOT NULL,                        -- Target team
  requested_by uuid NOT NULL,                      -- Agent who requested
  reason text NOT NULL,                            -- Escalation reason
  status character varying DEFAULT 'pending'
    CHECK (status IN ('pending', 'approved', 'rejected')),
  reviewed_by uuid,                                -- Manager who reviewed
  review_notes text,                               -- Manager's notes
  requested_at timestamp with time zone DEFAULT now(),
  reviewed_at timestamp with time zone,
  created_at timestamp with time zone DEFAULT now(),
  updated_at timestamp with time zone DEFAULT now(),
  
  CONSTRAINT pending_escalation_requests_pkey PRIMARY KEY (id),
  CONSTRAINT pending_escalation_requests_ticket_fkey FOREIGN KEY (ticket_id) REFERENCES tenant_{name}.tickets(id) ON DELETE CASCADE,
  CONSTRAINT pending_escalation_requests_from_team_fkey FOREIGN KEY (from_team_id) REFERENCES tenant_{name}.teams(id),
  CONSTRAINT pending_escalation_requests_to_team_fkey FOREIGN KEY (to_team_id) REFERENCES tenant_{name}.teams(id),
  CONSTRAINT pending_escalation_requests_requested_by_fkey FOREIGN KEY (requested_by) REFERENCES tenant_{name}.users(id),
  CONSTRAINT pending_escalation_requests_reviewed_by_fkey FOREIGN KEY (reviewed_by) REFERENCES tenant_{name}.users(id)
);
-- Used when teams.escalation_settings.require_manager_approval = true

-- =====================================================
-- PENDING TRANSFER REQUESTS TABLE
-- Agent-to-agent transfer approval workflow
-- =====================================================
CREATE TABLE tenant_{name}.pending_transfer_requests (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  ticket_id uuid NOT NULL,                         -- FK to tickets
  from_agent_id uuid NOT NULL,                     -- Current agent requesting transfer
  to_agent_id uuid NOT NULL,                       -- Target agent
  reason text NOT NULL,                            -- Transfer reason
  status character varying DEFAULT 'pending'
    CHECK (status IN ('pending', 'approved', 'rejected', 'cancelled')),
  review_notes text,                               -- Manager's notes
  requested_at timestamp with time zone DEFAULT now(),
  reviewed_at timestamp with time zone,
  created_at timestamp with time zone DEFAULT now(),
  updated_at timestamp with time zone DEFAULT now(),
  
  CONSTRAINT pending_transfer_requests_pkey PRIMARY KEY (id),
  CONSTRAINT pending_transfer_requests_ticket_fkey FOREIGN KEY (ticket_id) REFERENCES tenant_{name}.tickets(id),
  CONSTRAINT pending_transfer_requests_from_agent_fkey FOREIGN KEY (from_agent_id) REFERENCES tenant_{name}.users(id),
  CONSTRAINT pending_transfer_requests_to_agent_fkey FOREIGN KEY (to_agent_id) REFERENCES tenant_{name}.users(id)
);

-- =====================================================
-- PENDING STATUS NOTIFICATIONS TABLE
-- Manager notifications for pending status changes
-- =====================================================
CREATE TABLE tenant_{name}.pending_status_notifications (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  ticket_id uuid NOT NULL,                         -- FK to tickets
  agent_id uuid NOT NULL,                          -- Agent who set ticket to pending
  reason text NOT NULL,                            -- Reason for pending status
  team_id uuid,                                    -- Team the agent belongs to
  manager_id uuid,                                 -- Manager to notify
  action character varying DEFAULT NULL,           -- Manager's action taken
  action_by uuid,                                  -- Who took the action
  action_notes text,                               -- Notes about the action
  new_assignee_id uuid,                            -- If reassigned, the new assignee
  created_at timestamp with time zone DEFAULT now(),
  reviewed_at timestamp with time zone,
  
  CONSTRAINT pending_status_notifications_pkey PRIMARY KEY (id),
  CONSTRAINT pending_status_notifications_ticket_fkey FOREIGN KEY (ticket_id) REFERENCES tenant_{name}.tickets(id),
  CONSTRAINT pending_status_notifications_agent_fkey FOREIGN KEY (agent_id) REFERENCES tenant_{name}.users(id),
  CONSTRAINT pending_status_notifications_team_fkey FOREIGN KEY (team_id) REFERENCES tenant_{name}.teams(id),
  CONSTRAINT pending_status_notifications_manager_fkey FOREIGN KEY (manager_id) REFERENCES tenant_{name}.users(id),
  CONSTRAINT pending_status_notifications_action_by_fkey FOREIGN KEY (action_by) REFERENCES tenant_{name}.users(id),
  CONSTRAINT pending_status_notifications_new_assignee_fkey FOREIGN KEY (new_assignee_id) REFERENCES tenant_{name}.users(id)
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
      'response_sla_breach'::character varying,
      'response_sla_warning'::character varying,
      'resolution_sla_breach'::character varying,
      'resolution_sla_warning'::character varying,
      'resolution_sla_critical'::character varying,
      'extension_requested'::character varying,
      'extension_approved'::character varying,
      'extension_rejected'::character varying,
      'team_assignment'::character varying,
      'priority_changed'::character varying,
      'ticket_escalated'::character varying,
      'escalation_received'::character varying,
      'manager_review_requested'::character varying,
      'escalation_cancelled'::character varying,
      'mention'::character varying,
      'escalation'::character varying,
      'system'::character varying,
      'escalation_approval_required'::character varying,
      'escalation_approved'::character varying,
      'escalation_rejected'::character varying,
      'ticket_auto_assigned'::character varying,
      'transfer_request_received'::character varying,
      'transfer_approved'::character varying,
      'transfer_rejected'::character varying,
      'pending_rejected'::character varying,
      'ticket_reassigned'::character varying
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
  channel character varying DEFAULT 'web'::character varying
    CHECK (channel::text = ANY (ARRAY['web', 'whatsapp', 'telegram', 'sms']::text[])),
  started_at timestamp with time zone DEFAULT now(),
  ended_at timestamp with time zone,
  last_message_at timestamp with time zone DEFAULT now(),
  whatsapp_contact_id uuid,                      -- FK to whatsapp_contacts
  external_id character varying,                 -- Provider session ID
  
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
      'system'::character varying,
      'agent'::character varying
    ]::text[])),
  content text NOT NULL,
  sources jsonb,                                 -- Knowledge base sources used
  embedding vector(768),                         -- Gemini text-embedding-004 for semantic search
  metadata jsonb DEFAULT '{}'::jsonb,
  feedback character varying 
    CHECK (feedback::text = ANY (ARRAY[
      'positive'::character varying, 
      'negative'::character varying
    ]::text[])),
  feedback_at timestamp with time zone,
  created_at timestamp with time zone DEFAULT now(),
  
  -- WhatsApp Integration
  agent_id uuid,                                 -- FK to users (for agent messages)
  delivery_status character varying,             -- sent, delivered, read, failed
  external_message_id character varying,         -- Provider message ID
  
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
  embedding vector(768),                         -- Gemini text-embedding-004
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
-- Enhanced for WhatsApp provider abstraction
-- =====================================================
CREATE TABLE tenant_{name}.messaging_channels (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  channel_type character varying NOT NULL,       -- whatsapp, telegram, sms, etc.
  provider character varying NOT NULL,           -- waha, meta_cloud, twilio, etc.
  provider_type character varying DEFAULT 'waha'::character varying,
  is_enabled boolean DEFAULT false,
  session_name character varying,                -- WAHA session name
  phone_number character varying,                -- WhatsApp business number
  session_status character varying DEFAULT 'disconnected'::character varying,
  last_connected_at timestamp with time zone,
  config jsonb DEFAULT '{}'::jsonb,              -- Provider-specific settings
  auth_settings jsonb DEFAULT '{                 -- WhatsApp auth mode settings
    "allow_guest_tickets": true,
    "require_name_for_guest": true,
    "prompt_linking_after_messages": 5,
    "otp_expiry_minutes": 10,
    "max_otp_attempts": 3,
    "session_timeout_minutes": 30,
    "authenticated_greeting": "مرحباً {name}! كيف يمكنني مساعدتك اليوم؟",
    "unauthenticated_greeting": "مرحباً! أنا مساعدك الذكي. كيف يمكنني مساعدتك؟"
  }'::jsonb,
  rate_limits jsonb DEFAULT '{                   -- Rate limiting config
    "messages_per_minute": 30,
    "messages_per_hour": 500,
    "messages_per_day": 1000
  }'::jsonb,
  webhook_secret text,
  created_at timestamp with time zone DEFAULT now(),
  updated_at timestamp with time zone DEFAULT now(),
  
  CONSTRAINT messaging_channels_pkey PRIMARY KEY (id)
);

-- =====================================================
-- WHATSAPP CONTACTS TABLE
-- Track WhatsApp contacts with authentication status
-- =====================================================
CREATE TABLE tenant_{name}.whatsapp_contacts (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  phone_number character varying NOT NULL,       -- International format: +966XXXXXXXXX
  user_id uuid,                                  -- FK to users (NULL if unauthenticated)
  display_name character varying,                -- WhatsApp profile name
  
  -- Authentication Status
  auth_status character varying NOT NULL DEFAULT 'unauthenticated'
    CHECK (auth_status IN (
      'unauthenticated',       -- Unknown customer, no account link
      'pending_verification',  -- Customer initiated linking, awaiting OTP
      'authenticated',         -- Phone verified and linked to user account
      'blocked'                -- Contact blocked from service
    )),
  
  -- Verification Fields
  verification_code character varying,           -- OTP for phone linking
  verification_expires_at timestamp with time zone,
  verification_attempts integer DEFAULT 0,
  pending_email character varying,               -- Email being verified
  last_verified_at timestamp with time zone,
  
  -- Context Fields
  preferred_language character varying DEFAULT 'ar',
  last_message_at timestamp with time zone,
  total_messages integer DEFAULT 0,
  total_sessions integer DEFAULT 0,
  current_session_id uuid,                       -- Active chat session
  
  metadata jsonb DEFAULT '{}'::jsonb,
  created_at timestamp with time zone DEFAULT now(),
  updated_at timestamp with time zone DEFAULT now(),
  
  CONSTRAINT whatsapp_contacts_pkey PRIMARY KEY (id),
  CONSTRAINT whatsapp_contacts_phone_unique UNIQUE (phone_number),
  CONSTRAINT whatsapp_contacts_user_fkey FOREIGN KEY (user_id) 
    REFERENCES tenant_{name}.users(id) ON DELETE SET NULL
);

-- =====================================================
-- PROCESSED WHATSAPP MESSAGES TABLE
-- Track processed messages to prevent duplicate handling
-- =====================================================
CREATE TABLE tenant_{name}.processed_whatsapp_messages (
  message_id character varying NOT NULL,
  contact_id uuid,
  processed_at timestamp with time zone DEFAULT now(),
  
  CONSTRAINT processed_whatsapp_messages_pkey PRIMARY KEY (message_id),
  CONSTRAINT processed_whatsapp_messages_contact_fkey FOREIGN KEY (contact_id)
    REFERENCES tenant_{name}.whatsapp_contacts(id) ON DELETE SET NULL
);
-- NOTE: Clean up records older than 24 hours daily

-- =====================================================
-- WHATSAPP MESSAGE QUEUE TABLE
-- Queue for outgoing WhatsApp messages with retry logic
-- =====================================================
CREATE TABLE tenant_{name}.whatsapp_message_queue (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  contact_id uuid,                               -- FK to whatsapp_contacts (nullable)
  phone_number character varying NOT NULL,
  message_text text NOT NULL,
  message_type character varying DEFAULT 'text'
    CHECK (message_type IN ('text', 'template', 'status_notification')),
  status character varying DEFAULT 'pending'
    CHECK (status IN ('pending', 'sending', 'sent', 'delivered', 'read', 'failed')),
  external_message_id character varying,
  retry_count integer DEFAULT 0,
  max_retries integer DEFAULT 5,
  last_error text,
  scheduled_at timestamp with time zone DEFAULT now(),
  sent_at timestamp with time zone,
  delivered_at timestamp with time zone,
  read_at timestamp with time zone,
  metadata jsonb DEFAULT '{}'::jsonb,
  created_at timestamp with time zone DEFAULT now(),
  updated_at timestamp with time zone DEFAULT now(),
  
  CONSTRAINT whatsapp_message_queue_pkey PRIMARY KEY (id),
  CONSTRAINT whatsapp_message_queue_contact_fkey FOREIGN KEY (contact_id)
    REFERENCES tenant_{name}.whatsapp_contacts(id) ON DELETE CASCADE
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
  position character varying DEFAULT 'bottom-right'::character varying
    CHECK (position::text = ANY (ARRAY['bottom-right', 'bottom-left']::text[])),
  logo_url text,
  custom_css text,
  metadata jsonb DEFAULT '{}'::jsonb,
  created_at timestamp with time zone DEFAULT now(),
  updated_at timestamp with time zone DEFAULT now(),
  
  CONSTRAINT widget_config_pkey PRIMARY KEY (id)
);

-- =====================================================
-- BUSINESS SETTINGS TABLE
-- Working hours, timezone, holidays
-- NOTE: Escalation settings moved to global_escalation_settings
-- =====================================================
CREATE TABLE tenant_{name}.business_settings (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  
  -- Legacy Working Hours (backward compatibility)
  working_days integer[] NOT NULL DEFAULT ARRAY[0,1,2,3,4], -- 0=Sun, 1=Mon, etc. (Arabic week: Sun-Thu)
  working_hours_start time NOT NULL DEFAULT '08:00',
  working_hours_end time NOT NULL DEFAULT '17:00',
  timezone character varying NOT NULL DEFAULT 'Asia/Riyadh',
  
  -- Legacy Holiday Arrays (backward compatibility)
  holiday_dates date[] DEFAULT ARRAY[]::date[],
  holiday_names text[] DEFAULT ARRAY[]::text[],
  
  -- Enhanced Working Hours (per-day configuration)
  working_hours jsonb DEFAULT '{
    "friday": {"end": "17:00", "start": "09:00", "enabled": true},
    "monday": {"end": "17:00", "start": "09:00", "enabled": true},
    "sunday": {"end": "17:00", "start": "09:00", "enabled": false},
    "tuesday": {"end": "17:00", "start": "09:00", "enabled": true},
    "saturday": {"end": "17:00", "start": "09:00", "enabled": false},
    "thursday": {"end": "17:00", "start": "09:00", "enabled": true},
    "wednesday": {"end": "17:00", "start": "09:00", "enabled": true}
  }'::jsonb,
  
  -- Enhanced Holidays (structured JSONB array)
  holidays jsonb DEFAULT '[]'::jsonb,
  
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  
  CONSTRAINT business_settings_pkey PRIMARY KEY (id)
);
-- NOTE: Singleton table - only one row per tenant (enforced by unique index)
-- NOTE: Escalation settings are in global_escalation_settings table

-- =====================================================
-- TICKET SETTINGS TABLE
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
-- SLA EXTENSION REQUESTS TABLE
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
-- ticket_status_history → tickets, users [NEW - Status Tracking]
-- attachments → tickets, ticket_messages, users
-- notifications → users
-- chat_sessions → users, tickets
-- chat_messages → chat_sessions
-- chat_attachments → chat_messages, chat_sessions
-- chat_handoff_requests → chat_sessions, users
-- knowledge_embeddings → knowledge_articles
-- ticket_categories → ticket_priorities (default_priority_id)
-- ticket_categories → teams (default_team_id)
-- business_settings: singleton config table
-- ticket_settings: singleton config table
-- sla_extension_requests → tickets, users
-- teams → users (manager_id)
-- global_escalation_settings: singleton config table
-- ticket_escalation_history → tickets, teams, users
-- pending_escalation_requests → tickets, teams, users (Manager Approval)
-- pending_transfer_requests → tickets, users [NEW - Agent Transfer]
-- pending_status_notifications → tickets, teams, users [NEW - Pending Status]
-- =====================================================

-- =====================================================
-- TRIGGERS REFERENCE
-- =====================================================
-- tr_validate_team_manager: Ensures teams.manager_id is a support_manager
-- tr_reset_sla_on_reassignment: Resets SLA on assignee_id/team_id change
--   - Fires BEFORE UPDATE on tickets
--   - Resets response_due_at (only if first_response_at IS NULL)
--   - Always resets resolution_due_at and sla_deadline
--   - Clears escalation flags (is_escalated, escalation_reason, escalated_at)
--   - Clears manager_review flags on team change
--   - Cancels pending SLA extension requests on team change
-- =====================================================

-- =====================================================
-- RPC FUNCTIONS REFERENCE
-- =====================================================
-- Phase 2 - SLA Reset:
-- {schema}.reset_ticket_sla(p_ticket_id, p_reset_response, p_reset_resolution, p_reason)
--   - Manual SLA reset by managers
--   - Only system_admin and support_manager can call
--   - Returns previous and new deadlines
--
-- Phase 3 - Escalation:
-- {schema}.escalate_ticket(p_ticket_id, p_target_team_id, p_reason)
--   - Cross-team escalation with full validation
--   - Validates permissions, guardrails, target teams
--   - Triggers SLA reset, cancels pending extensions
--   - Creates escalation history and notifications
--
-- {schema}.get_escalation_targets(p_source_team_id)
--   - Returns allowed escalation targets for UI dropdown
--   - Computes intersection of admin matrix and manager settings
--   - Returns team details with manager name and member count
--
-- {schema}.get_global_escalation_settings()
--   - Get global escalation configuration
--   - Accessible by system_admin and support_manager
--
-- {schema}.update_global_escalation_settings(p_settings)
--   - Update global escalation configuration
--   - Only system_admin can modify
--
-- {schema}.get_team_escalation_settings(p_team_id)
--   - Get team-specific escalation settings
--   - Managers can only view their own teams
--
-- {schema}.update_team_escalation_settings(p_team_id, p_settings)
--   - Update team escalation settings
--   - Validates allowed_target_teams against admin matrix
--
-- {schema}.request_manager_review(p_ticket_id, p_reason)
--   - Intra-team escalation (agent → manager)
--   - Flags ticket for manager review without team change
--   - Creates notification for team manager

-- =====================================================
-- WHATSAPP RPC FUNCTIONS
-- =====================================================
-- {schema}.resolve_whatsapp_contact(p_phone_number, p_whatsapp_name)
--   - Resolves or creates a WhatsApp contact by phone number
--   - Returns contact details, auth status, user info, and recent tickets
--
-- {schema}.create_whatsapp_session(p_contact_id, p_session_timeout_minutes)
--   - Creates a new chat session or resumes an active one
--   - Handles session timeout logic
--   - Returns session_id, is_new_session, user_id
--
-- {schema}.check_message_processed(p_message_id)
--   - Checks if a message has already been processed (deduplification)
--   - Returns boolean
--
-- {schema}.mark_message_processed(p_message_id, p_contact_id)
--   - Marks a message as processed to prevent duplicates
--
-- {schema}.get_whatsapp_config()
--   - Returns the WhatsApp channel configuration for the tenant
--
-- {schema}.update_whatsapp_config(...)
--   - Updates the WhatsApp channel configuration (provider types, settings)
--   - Handles insert or update logic
--
-- {schema}.get_whatsapp_conversation(p_contact_id, p_limit)
--   - Retrieves message history for a WhatsApp contact
--   - Returns messages with role, content, delivery status
--
-- {schema}.initiate_whatsapp_linking(p_contact_id, p_email)
--   - Starts the account linking process (sends OTP to email)
--
-- {schema}.verify_whatsapp_linking(p_contact_id, p_otp)
--   - Verifies the OTP and links the WhatsApp contact to the user account

--
-- {schema}.get_ticket_escalation_history(p_ticket_id)
--   - Returns chronological escalation history
--   - Includes SLA snapshots before/after each escalation
--
-- Admin RPCs:
-- admin_create_tenant_team(tenant_id, team_data) - Creates team with manager_id
-- admin_update_tenant_team(tenant_id, team_id, team_data) - Updates team
-- admin_get_tenant_teams(tenant_id, ...) - Lists teams with manager info
-- admin_delete_tenant_team(tenant_id, team_id) - Deletes team if safe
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
