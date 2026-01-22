# Civil Services Integration - System Design Document

> **Version:** 1.0  
> **Last Updated:** 2026-01-22  
> **Status:** Draft - Pending Approval

---

## Table of Contents

1. [Overview](#1-overview)
2. [Architecture Overview](#2-architecture-overview)
3. [Database Schema](#3-database-schema)
4. [Service Sections](#4-service-sections-8-sections)
5. [Team Structure](#5-team-structure-taiz-example)
6. [District Management](#6-district-management-23-districts---taiz)
7. [Role Permissions](#7-role-permissions)
8. [Ticket Categories](#8-ticket-categories-structure)
9. [Auto-Routing](#9-auto-routing-configuration)
10. [Sample Services](#10-sample-services-seed-data)
11. [Admin UI Components](#11-admin-ui-components)
12. [Ticket Workflow](#12-ticket-workflow)
13. [AI Chatbot Integration](#13-ai-chatbot-integration)
14. [Manager Dashboard](#14-manager-dashboard)
15. [Implementation Phases](#15-implementation-phases)

---

## 1. Overview

### 1.1 Problem Statement

Citizens seeking government services in Yemen face significant challenges:

- **Fragmented Information**: Requirements, fees, and procedures are scattered across multiple sources
- **Language Barriers**: No centralized Arabic reference in digital format
- **Bureaucratic Complexity**: Multi-step procedures with varying documentation requirements
- **Regional Variations**: Different processes between governorates and districts

### 1.2 Solution

Integrate comprehensive Yemeni civil services reference data into the HSA support ticketing system, providing:

```
┌─────────────────────────────────────────────────────────────────────┐
│                        CITIZEN BENEFITS                             │
├─────────────────────────────────────────────────────────────────────┤
│  🤖 AI Chatbot     │  24/7 instant answers about any civil service │
│  📋 Service Guide  │  Complete requirements, fees, and procedures  │
│  🎫 Smart Tickets  │  Auto-routed to correct team with SLA         │
│  📍 Location Aware │  District-specific guidance and tracking      │
│  📊 Transparency   │  Real-time ticket status updates              │
└─────────────────────────────────────────────────────────────────────┘
```

### 1.3 Project Scope

| In Scope                             | Out of Scope                         |
| ------------------------------------ | ------------------------------------ |
| ✅ 8 service sections (50+ services) | ❌ Online payment processing         |
| ✅ 23 districts (Taiz example)       | ❌ Direct government API integration |
| ✅ AI chatbot with RAG               | ❌ Mobile app (future phase)         |
| ✅ Admin UI for service management   | ❌ SMS notifications (future)        |
| ✅ Auto-routing and SLA              | ❌ Multi-language (Arabic only v1)   |

### 1.4 Key Decisions

| Decision             | Choice               | Rationale                                |
| -------------------- | -------------------- | ---------------------------------------- |
| Integration Approach | **Option D: Hybrid** | KB for AI + Categories for routing       |
| District Handling    | **Option 3: Hybrid** | Central teams + District tagging         |
| Deployment Model     | **Template for All** | Consistency + per-tenant customization   |
| Admin UI             | **Full Management**  | Non-technical admins can update services |

### 1.5 Stakeholders

```
┌──────────────────────────────────────────────────────────────────────┐
│                           STAKEHOLDERS                                │
├──────────────────────────────────────────────────────────────────────┤
│                                                                      │
│  👥 CITIZENS               👤 AGENTS                👔 MANAGERS       │
│  ─────────────            ────────                 ──────────        │
│  • Submit requests         • Handle tickets         • Approve actions │
│  • Chat with AI            • Respond to queries     • Manage team     │
│  • Track status            • Escalate issues        • View reports    │
│  • Rate service            • Update knowledge       • SLA oversight   │
│                                                                      │
│  🛡️ SYSTEM ADMIN          📊 LEADERSHIP            🔧 DEVELOPERS     │
│  ────────────────         ───────────              ───────────       │
│  • Configure system        • Analytics & KPIs       • Maintain system │
│  • Manage services         • Strategic decisions    • Bug fixes       │
│  • Manage districts        • Resource allocation    • Enhancements    │
│  • User management                                                   │
│                                                                      │
└──────────────────────────────────────────────────────────────────────┘
```

---

## 2. Architecture Overview

### 2.1 High-Level Architecture

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                         HSA CIVIL SERVICES SYSTEM                            │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                             │
│                            ┌─────────────────┐                              │
│                            │   🌐 FRONTEND   │                              │
│   ┌──────────────────┬─────┴─────────────────┴─────┬───────────────────┐   │
│   │                  │                             │                   │   │
│   │  📱 Customer     │       🤖 AI Chat            │  👥 Support       │   │
│   │     Portal       │         Widget              │     Portal        │   │
│   │                  │                             │                   │   │
│   │  • View services │  • Natural language        │  • Ticket queue   │   │
│   │  • Submit ticket │  • Service lookup          │  • Agent tools    │   │
│   │  • Track status  │  • Create tickets          │  • Manager dash   │   │
│   │  • Chat history  │  • Knowledge answers       │  • Admin config   │   │
│   │                  │                             │                   │   │
│   └────────┬─────────┴──────────────┬──────────────┴─────────┬─────────┘   │
│            │                        │                        │             │
│            ▼                        ▼                        ▼             │
│   ┌────────────────────────────────────────────────────────────────────┐   │
│   │                        🔌 API LAYER (Next.js/Supabase)              │   │
│   │  ┌─────────────┐ ┌─────────────┐ ┌─────────────┐ ┌─────────────┐   │   │
│   │  │  REST API   │ │  RPC Funcs  │ │  Realtime   │ │   Storage   │   │   │
│   │  │  /api/*     │ │  search_kb  │ │  Subscript. │ │  Attachmts  │   │   │
│   │  └─────────────┘ └─────────────┘ └─────────────┘ └─────────────┘   │   │
│   └────────────────────────────────────────────────────────────────────┘   │
│                                    │                                       │
│                                    ▼                                       │
│   ┌────────────────────────────────────────────────────────────────────┐   │
│   │                    💾 DATABASE (Supabase/PostgreSQL)                │   │
│   │                                                                     │   │
│   │  ┌─────────────┐ ┌─────────────┐ ┌─────────────┐ ┌─────────────┐   │   │
│   │  │  tickets    │ │   teams     │ │  service_   │ │  knowledge_ │   │   │
│   │  │             │ │   users     │ │  catalog    │ │  articles   │   │   │
│   │  └─────────────┘ └─────────────┘ └─────────────┘ └─────────────┘   │   │
│   │  ┌─────────────┐ ┌─────────────┐ ┌─────────────┐ ┌─────────────┐   │   │
│   │  │ categories  │ │  districts  │ │    sla_     │ │  knowledge_ │   │   │
│   │  │             │ │             │ │  settings   │ │  embeddings │   │   │
│   │  └─────────────┘ └─────────────┘ └─────────────┘ └─────────────┘   │   │
│   └────────────────────────────────────────────────────────────────────┘   │
│                                    │                                       │
│                                    ▼                                       │
│   ┌────────────────────────────────────────────────────────────────────┐   │
│   │                    🧠 AI LAYER (Gemini API)                         │   │
│   │  ┌──────────────────────────────────────────────────────────────┐  │   │
│   │  │  Embeddings (768-dim)  │  RAG Search  │  Response Generation │  │   │
│   │  └──────────────────────────────────────────────────────────────┘  │   │
│   └────────────────────────────────────────────────────────────────────┘   │
│                                                                             │
└─────────────────────────────────────────────────────────────────────────────┘
```

### 2.2 Data Flow Diagram

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                              DATA FLOW                                       │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                             │
│  ━━━ CITIZEN JOURNEY ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━  │
│                                                                             │
│   👤 Citizen                                                                │
│      │                                                                      │
│      ├──► [Asks Question] ──► 🤖 AI Chat ──► 🔍 RAG Search                  │
│      │                              │              │                        │
│      │                              │              ▼                        │
│      │                              │       📚 Knowledge Base               │
│      │                              │              │                        │
│      │                              ◄──────────────┘                        │
│      │                              │                                       │
│      │                         [AI Response with service info]              │
│      │                              │                                       │
│      ├──► [Needs Help] ───────────► │                                       │
│      │                              ▼                                       │
│      │                        🎫 Create Ticket                              │
│      │                              │                                       │
│      │                              ▼                                       │
│      │    ┌─────────────────────────────────────────────────────┐          │
│      │    │              AUTO-ROUTING ENGINE                     │          │
│      │    │  ┌───────────┐ ┌───────────┐ ┌───────────┐          │          │
│      │    │  │ Category  │→│   Team    │→│ Priority  │→ SLA     │          │
│      │    │  └───────────┘ └───────────┘ └───────────┘          │          │
│      │    └─────────────────────────────────────────────────────┘          │
│      │                              │                                       │
│      │                              ▼                                       │
│      │                        👤 Agent Assigned                             │
│      │                              │                                       │
│      │◄───── [Updates] ◄────────────┤                                       │
│      │                              │                                       │
│      ├──► [Reply] ──────────────────►                                       │
│      │                              │                                       │
│      │◄───── [Resolved] ◄───────────┤                                       │
│      │                              │                                       │
│      └──► [Rate Service] ───────────► 📊 Analytics                          │
│                                                                             │
└─────────────────────────────────────────────────────────────────────────────┘
```

### 2.3 Multi-Tenant Architecture

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                         MULTI-TENANT STRUCTURE                               │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                             │
│   public schema                                                             │
│   ┌──────────────────────────────────────────────────────────────────────┐ │
│   │  tenants table                                                        │ │
│   │  ┌────────────────────────────────────────────────────────────────┐  │ │
│   │  │ id: uuid | name: "Taiz Gov" | schema_name: "tenant_taiz_gov"   │  │ │
│   │  │ id: uuid | name: "Aden Gov" | schema_name: "tenant_aden_gov"   │  │ │
│   │  │ id: uuid | name: "Sanaa"    | schema_name: "tenant_sanaa_gov"  │  │ │
│   │  └────────────────────────────────────────────────────────────────┘  │ │
│   └──────────────────────────────────────────────────────────────────────┘ │
│                     │                    │                    │             │
│                     ▼                    ▼                    ▼             │
│   ┌────────────────────────┐ ┌────────────────────────┐ ┌────────────────┐ │
│   │   tenant_taiz_gov      │ │   tenant_aden_gov      │ │ tenant_sanaa   │ │
│   │   ──────────────────   │ │   ──────────────────   │ │ ────────────   │ │
│   │   • users              │ │   • users              │ │ • users        │ │
│   │   • tickets            │ │   • tickets            │ │ • tickets      │ │
│   │   • teams              │ │   • teams              │ │ • teams        │ │
│   │   • service_catalog    │ │   • service_catalog    │ │ • service_cat. │ │
│   │   • districts (23)     │ │   • districts (8)      │ │ • districts    │ │
│   │   • knowledge_articles │ │   • knowledge_articles │ │ • knowledge_a. │ │
│   │   • categories         │ │   • categories         │ │ • categories   │ │
│   └────────────────────────┘ └────────────────────────┘ └────────────────┘ │
│                                                                             │
│   Each tenant has ISOLATED data with SHARED structure                       │
│   Template seed data applied at tenant creation                             │
│                                                                             │
└─────────────────────────────────────────────────────────────────────────────┘
```

## 3. Database Schema

### 3.1 Entity Relationship Diagram

```
┌─────────────────────────────────────────────────────────────────────────────────┐
│                        ENTITY RELATIONSHIP DIAGRAM                               │
├─────────────────────────────────────────────────────────────────────────────────┤
│                                                                                 │
│  ┌─────────────────┐         ┌─────────────────┐         ┌─────────────────┐   │
│  │    districts    │         │     users       │         │     teams       │   │
│  ├─────────────────┤         ├─────────────────┤         ├─────────────────┤   │
│  │ id (PK)         │◄────────┤ district_id (FK)│──────►  │ id (PK)         │   │
│  │ code            │         │ id (PK)         │◄────────┤ name            │   │
│  │ name_ar         │         │ full_name       │         │ description     │   │
│  │ name_en         │         │ email           │         │ manager_id (FK) │───┤
│  │ is_active       │         │ role            │         │ is_active       │   │
│  └─────────────────┘         │ team_id (FK)    │─────────┘                     │
│                              └─────────────────┘                               │
│         │                           │                            │             │
│         │                           │                            │             │
│         ▼                           ▼                            ▼             │
│  ┌─────────────────┐         ┌─────────────────┐         ┌─────────────────┐   │
│  │    tickets      │◄────────┤ ticket_messages │         │ticket_categories│   │
│  ├─────────────────┤         ├─────────────────┤         ├─────────────────┤   │
│  │ id (PK)         │         │ id (PK)         │         │ id (PK)         │   │
│  │ subject         │◄────────┤ ticket_id (FK)  │         │ name            │   │
│  │ description     │         │ sender_id (FK)  │         │ parent_id (FK)  │───┤
│  │ status          │         │ content         │         │ default_team_id │───┤
│  │ priority_id (FK)│         │ created_at      │         │ default_priority│   │
│  │ category_id (FK)│─────────┴─────────────────┘         │ sla_response_hrs│   │
│  │ team_id (FK)    │                                     │ sla_resolve_hrs │   │
│  │ assignee_id (FK)│                                     └─────────────────┘   │
│  │ requester_id(FK)│                                              │            │
│  │ district_id (FK)│◄─────────────────────────────────────────────┘            │
│  │ service_id (FK) │◄─────────────────────────────────────────────┐            │
│  └─────────────────┘                                              │            │
│                                                                   │            │
│  ┌─────────────────┐         ┌─────────────────┐                  │            │
│  │ service_catalog │◄────────┤knowledge_articles│                 │            │
│  ├─────────────────┤         ├─────────────────┤                  │            │
│  │ id (PK)         │─────────┤ id (PK)         │         ┌────────┘            │
│  │ section_code    │         │ title           │         │                     │
│  │ service_name_ar │         │ content         │         │                     │
│  │ conditions[]    │         │ category        │         │                     │
│  │ documents[]     │         │ tags[]          │         │                     │
│  │ fees_text       │         │ is_published    │         │                     │
│  │ workflow[]      │         │                 │         │                     │
│  │ category_id (FK)│─────────┴─────────────────┴─────────┘                     │
│  └─────────────────┘                                                           │
│         │                                                                       │
│         ▼                                                                       │
│  ┌─────────────────┐                                                           │
│  │knowledge_embed. │                                                           │
│  ├─────────────────┤                                                           │
│  │ id (PK)         │                                                           │
│  │ article_id (FK) │                                                           │
│  │ chunk_text      │                                                           │
│  │ embedding[768]  │  ← Vector for RAG semantic search                         │
│  └─────────────────┘                                                           │
│                                                                                 │
└─────────────────────────────────────────────────────────────────────────────────┘
```

### 3.2 New Tables

#### `districts` - Administrative Districts

Stores governorate districts (مديريات) for location tagging.

```sql
CREATE TABLE tenant_{name}.districts (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    code varchar(50) UNIQUE NOT NULL,        -- 'jabal_habashy' (URL-safe)
    name_ar varchar(100) NOT NULL,           -- 'جبل حبشي'
    name_en varchar(100) NOT NULL,           -- 'Jabal Habashy'
    parent_district_id uuid REFERENCES districts(id),  -- For sub-districts
    district_type varchar(20) DEFAULT 'district',      -- 'governorate'|'district'|'subdistrict'
    display_order integer DEFAULT 0,
    is_active boolean DEFAULT true,
    created_at timestamptz DEFAULT now()
);

-- Index for active districts query
CREATE INDEX idx_districts_active ON tenant_{name}.districts(is_active) WHERE is_active = true;
```

**Field Descriptions:**

| Field                | Type         | Description                                        |
| -------------------- | ------------ | -------------------------------------------------- |
| `id`                 | uuid         | Primary key                                        |
| `code`               | varchar(50)  | Unique URL-safe identifier (e.g., `jabal_habashy`) |
| `name_ar`            | varchar(100) | Arabic name for display                            |
| `name_en`            | varchar(100) | English name for reports/exports                   |
| `parent_district_id` | uuid         | Reference to parent (for sub-districts)            |
| `district_type`      | varchar(20)  | Level: `governorate`, `district`, `subdistrict`    |
| `display_order`      | integer      | Sort order in dropdowns                            |
| `is_active`          | boolean      | Soft delete flag                                   |

---

#### `service_catalog` - Civil Services

Stores all civil services with requirements, fees, and procedures.

```sql
CREATE TABLE tenant_{name}.service_catalog (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),

    -- Classification
    section_code varchar(20) NOT NULL,       -- 'traffic', 'civil_id', etc.
    section_name_ar varchar(100) NOT NULL,   -- 'المرور والنقل'
    agency_name_ar varchar(200),             -- 'الإدارة العامة للمرور'

    -- Service Details
    service_name_ar varchar(200) NOT NULL,   -- 'إصدار رخصة قيادة جديدة'
    description_ar text,                     -- Full description

    -- Requirements (stored as JSON arrays)
    conditions jsonb DEFAULT '[]'::jsonb,           -- ["بلوغ 18 سنة", ...]
    required_documents jsonb DEFAULT '[]'::jsonb,   -- ["البطاقة الشخصية", ...]

    -- Fees & Duration
    fees_text varchar(100),                  -- 'مجاني' or '2,050 ريال'
    fees_amount integer,                     -- 2050 (numeric for filtering)
    duration_text varchar(100),              -- 'يوم واحد'
    duration_hours integer,                  -- 8 (for SLA calculation)

    -- Workflow Steps (ordered JSON array)
    workflow jsonb DEFAULT '[]'::jsonb,      -- [{"step":1,"text":"تقديم الطلب"},...]

    -- Linking to other entities
    category_id uuid REFERENCES ticket_categories(id),      -- Auto-routing
    knowledge_article_id uuid REFERENCES knowledge_articles(id),  -- AI/RAG

    -- Legal & Meta
    legal_reference text,                    -- 'قانون المرور رقم 46'
    display_order integer DEFAULT 0,
    is_active boolean DEFAULT true,
    created_at timestamptz DEFAULT now(),
    updated_at timestamptz DEFAULT now()
);

-- Indexes
CREATE INDEX idx_service_catalog_section ON tenant_{name}.service_catalog(section_code);
CREATE INDEX idx_service_catalog_category ON tenant_{name}.service_catalog(category_id);
CREATE INDEX idx_service_catalog_active ON tenant_{name}.service_catalog(is_active) WHERE is_active = true;
```

**Field Descriptions:**

| Field                  | Type         | Description                                  |
| ---------------------- | ------------ | -------------------------------------------- |
| `section_code`         | varchar(20)  | Service section: `traffic`, `civil_id`, etc. |
| `section_name_ar`      | varchar(100) | Arabic section name                          |
| `agency_name_ar`       | varchar(200) | Government agency handling this service      |
| `service_name_ar`      | varchar(200) | Service title in Arabic                      |
| `conditions`           | jsonb        | Array of eligibility requirements            |
| `required_documents`   | jsonb        | Array of required documents                  |
| `fees_text`            | varchar(100) | Human-readable fee description               |
| `fees_amount`          | integer      | Numeric fee for filtering/sorting            |
| `duration_text`        | varchar(100) | Human-readable duration                      |
| `duration_hours`       | integer      | Duration in hours for SLA                    |
| `workflow`             | jsonb        | Ordered array of procedure steps             |
| `category_id`          | uuid         | Links to ticket category for routing         |
| `knowledge_article_id` | uuid         | Links to KB article for AI                   |
| `legal_reference`      | text         | Legal basis for service                      |

---

### 3.3 Table Modifications

#### `users` - Add District Reference

```sql
ALTER TABLE tenant_{name}.users
ADD COLUMN district_id uuid REFERENCES districts(id);

-- Add index for district-based queries
CREATE INDEX idx_users_district ON tenant_{name}.users(district_id);
```

#### `tickets` - Add District and Service Reference

```sql
ALTER TABLE tenant_{name}.tickets
ADD COLUMN district_id uuid REFERENCES districts(id),
ADD COLUMN service_catalog_id uuid REFERENCES service_catalog(id);

-- Indexes for filtering
CREATE INDEX idx_tickets_district ON tenant_{name}.tickets(district_id);
CREATE INDEX idx_tickets_service ON tenant_{name}.tickets(service_catalog_id);
```

---

### 3.4 RPC Functions

#### Create Service Catalog Entry

```sql
CREATE OR REPLACE FUNCTION public.create_service_catalog_entry(
    p_tenant_id uuid,
    p_section_code varchar,
    p_section_name_ar varchar,
    p_service_name_ar varchar,
    p_conditions jsonb DEFAULT '[]',
    p_required_documents jsonb DEFAULT '[]',
    p_fees_text varchar DEFAULT NULL,
    p_fees_amount integer DEFAULT NULL,
    p_duration_text varchar DEFAULT NULL,
    p_duration_hours integer DEFAULT NULL,
    p_workflow jsonb DEFAULT '[]',
    p_category_id uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER
AS $$
DECLARE
    v_schema TEXT;
    v_service_id uuid;
BEGIN
    SELECT schema_name INTO v_schema FROM public.tenants WHERE id = p_tenant_id;

    EXECUTE format('
        INSERT INTO %I.service_catalog
        (section_code, section_name_ar, service_name_ar, conditions,
         required_documents, fees_text, fees_amount, duration_text,
         duration_hours, workflow, category_id)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
        RETURNING id
    ', v_schema)
    INTO v_service_id
    USING p_section_code, p_section_name_ar, p_service_name_ar, p_conditions,
          p_required_documents, p_fees_text, p_fees_amount, p_duration_text,
          p_duration_hours, p_workflow, p_category_id;

    RETURN jsonb_build_object('success', true, 'id', v_service_id);
END;
$$;
```

#### Search Services

```sql
CREATE OR REPLACE FUNCTION public.search_service_catalog(
    p_tenant_id uuid,
    p_search_text varchar DEFAULT NULL,
    p_section_code varchar DEFAULT NULL,
    p_is_active boolean DEFAULT true
)
RETURNS TABLE(
    id uuid,
    section_code varchar,
    section_name_ar varchar,
    service_name_ar varchar,
    fees_text varchar,
    duration_text varchar,
    category_id uuid
)
LANGUAGE plpgsql STABLE SECURITY DEFINER
AS $$
DECLARE
    v_schema TEXT;
BEGIN
    SELECT schema_name INTO v_schema FROM public.tenants WHERE id = p_tenant_id;

    RETURN QUERY EXECUTE format('
        SELECT id, section_code, section_name_ar, service_name_ar,
               fees_text, duration_text, category_id
        FROM %I.service_catalog
        WHERE is_active = $1
          AND ($2 IS NULL OR section_code = $2)
          AND ($3 IS NULL OR service_name_ar ILIKE ''%%'' || $3 || ''%%'')
        ORDER BY section_code, display_order
    ', v_schema)
    USING p_is_active, p_section_code, p_search_text;
END;
$$;
```

## 4. Service Sections (8 Sections)

### 4.1 Section Overview

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                           8 SERVICE SECTIONS                                 │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                             │
│  ┌─────────────┐ ┌─────────────┐ ┌─────────────┐ ┌─────────────┐           │
│  │ 🏛️ الحكم    │ │ 🪪 الأحوال  │ │ 🛂 الجوازات │ │ 🚗 المرور   │           │
│  │   المحلي    │ │  المدنية   │ │  والهجرة   │ │  والنقل    │           │
│  │  ─────────  │ │  ─────────  │ │  ─────────  │ │  ─────────  │           │
│  │  4 خدمات   │ │  4 خدمات   │ │  3 خدمات   │ │  4 خدمات   │           │
│  └─────────────┘ └─────────────┘ └─────────────┘ └─────────────┘           │
│                                                                             │
│  ┌─────────────┐ ┌─────────────┐ ┌─────────────┐ ┌─────────────┐           │
│  │ 💰 الضرائب  │ │ ⚡ الخدمات  │ │ 🏥 الخدمات  │ │ 🏢 السجل   │           │
│  │  والجمارك  │ │  العامة    │ │ الاجتماعية │ │  التجاري   │           │
│  │  ─────────  │ │  ─────────  │ │  ─────────  │ │  ─────────  │           │
│  │  3 خدمات   │ │  4 خدمات   │ │  3 خدمات   │ │  4 خدمات   │           │
│  └─────────────┘ └─────────────┘ └─────────────┘ └─────────────┘           │
│                                                                             │
│                      Total: 29+ Services                                    │
│                                                                             │
└─────────────────────────────────────────────────────────────────────────────┘
```

### 4.2 Section Reference Table

| Code         | Arabic             | English                 | Icon | Service Count |
| ------------ | ------------------ | ----------------------- | :--: | :-----------: |
| `local_gov`  | الحكم المحلي       | Local Governance        |  🏛️  |       4       |
| `civil_id`   | الأحوال المدنية    | Civil Affairs           |  🪪  |       4       |
| `passport`   | الجوازات والهجرة   | Passports & Immigration |  🛂  |       3       |
| `traffic`    | المرور والنقل      | Traffic & Transport     |  🚗  |       4       |
| `tax`        | الضرائب والجمارك   | Tax & Customs           |  💰  |       3       |
| `utilities`  | الخدمات العامة     | Utilities               |  ⚡  |       4       |
| `social`     | الخدمات الاجتماعية | Social Services         |  🏥  |       3       |
| `commercial` | السجل التجاري      | Commercial Registration |  🏢  |       4       |

### 4.3 Services Per Section (Detailed)

#### 🏛️ Section: الحكم المحلي (Local Governance)

| Service            | Fees  | Duration  | Team            |
| ------------------ | ----- | --------- | --------------- |
| تقديم شكوى أو تظلم | مجاني | حسب النوع | الشكاوى         |
| رخصة بناء          | متغير | 3-5 أيام  | الخدمات البلدية |
| رخصة مهنة          | متغير | يوم واحد  | الخدمات البلدية |
| طلب مشروع تنموي    | مجاني | متغير     | الشكاوى         |

#### 🪪 Section: الأحوال المدنية (Civil Affairs)

| Service                 | Fees       | Duration | Team            |
| ----------------------- | ---------- | -------- | --------------- |
| استخراج البطاقة الشخصية | 15,000 ر.ي | يوم واحد | الأحوال المدنية |
| استخراج شهادة ميلاد     | مجاني\*    | ساعة     | الأحوال المدنية |
| استخراج شهادة وفاة      | مجاني      | ساعة     | الأحوال المدنية |
| توثيق عقد زواج          | متغير      | يوم واحد | الأحوال المدنية |

#### 🛂 Section: الجوازات والهجرة (Passports)

| Service             | Fees      | Duration | Team     |
| ------------------- | --------- | -------- | -------- |
| إصدار جواز سفر جديد | 6,500 ر.ي | 3-7 أيام | الجوازات |
| تجديد جواز سفر      | 6,500 ر.ي | 3-7 أيام | الجوازات |
| بدل فاقد/تالف       | + غرامة   | 7-15 يوم | الجوازات |

#### 🚗 Section: المرور والنقل (Traffic)

| Service                | Fees      | Duration | Team   |
| ---------------------- | --------- | -------- | ------ |
| إصدار رخصة قيادة جديدة | 2,050 ر.ي | يوم واحد | المرور |
| تجديد رخصة قيادة       | 1,050 ر.ي | ساعة     | المرور |
| ترقيم مركبة جديدة      | 8,050 ر.ي | 1-2 يوم  | المرور |
| استعلام عن مخالفات     | مجاني     | فوري     | المرور |

#### 💰 Section: الضرائب والجمارك (Tax & Customs)

| Service                  | Fees       | Duration | Team    |
| ------------------------ | ---------- | -------- | ------- |
| استخراج البطاقة الضريبية | مجاني      | ساعة     | الضرائب |
| تقديم الإقرار الضريبي    | حسب النشاط | متغير    | الضرائب |
| التخليص الجمركي          | حسب السلعة | 1-3 أيام | الضرائب |

#### ⚡ Section: الخدمات العامة (Utilities)

| Service            | Fees        | Duration   | Team           |
| ------------------ | ----------- | ---------- | -------------- |
| اشتراك كهرباء جديد | ~5,000 ر.ي+ | 3-5 أيام   | الخدمات العامة |
| اشتراك مياه جديد   | ~3,000 ر.ي  | 2-3 أيام   | الخدمات العامة |
| خط هاتف/إنترنت     | متغير       | 1-3 أيام   | الخدمات العامة |
| خدمات البريد       | متغير       | حسب الخدمة | الخدمات العامة |

#### 🏥 Section: الخدمات الاجتماعية (Social Services)

| Service                      | Fees  | Duration   | Team               |
| ---------------------------- | ----- | ---------- | ------------------ |
| توثيق شهادة الثانوية/الجامعة | رمزي  | 3-5 أيام   | الخدمات الاجتماعية |
| ترخيص منشأة طبية             | متغير | 1-2 أسبوع  | الخدمات الاجتماعية |
| تسجيل جمعية أهلية            | رمزي  | 2-4 أسابيع | الخدمات الاجتماعية |

#### 🏢 Section: السجل التجاري (Commercial Registration)

| Service           | Fees              | Duration   | Team          |
| ----------------- | ----------------- | ---------- | ------------- |
| تسجيل منشأة فردية | 15,000-30,000 ر.ي | 3 أيام     | السجل التجاري |
| تسجيل شركة محدودة | 40,000-60,000 ر.ي | 5-7 أيام   | السجل التجاري |
| تسجيل شركة مساهمة | متغير             | 2-4 أسابيع | السجل التجاري |
| تجديد سجل تجاري   | 10,000 ر.ي        | يوم واحد   | السجل التجاري |

---

## 5. Team Structure (Taiz Example)

### 5.1 Team Organization

```
┌──────────────────────────────────────────────────────────────────────────┐
│  محافظة تعز - Taiz Governorate                                          │
│  ════════════════════════════════════════════════════════════════════════│
│                                                                          │
│  🛡️ System Admin                                                         │
│  └── مدير النظام                                                         │
│                                                                          │
│  ┌────────────────┐ ┌────────────────┐ ┌────────────────┐               │
│  │ 🪪 الأحوال المدنية│ │ 🚗 المرور     │ │ 📝 الشكاوى    │               │
│  │ Manager: أحمد  │ │ Manager: محمد  │ │ Manager: سارة  │               │
│  │ Agents: 2      │ │ Agents: 1      │ │ Agents: 2      │               │
│  └────────────────┘ └────────────────┘ └────────────────┘               │
│                                                                          │
│  ┌────────────────┐ ┌────────────────┐                                  │
│  │ 🏛️ الخدمات البلدية│ │ 💰 الضرائب    │                                  │
│  │ Manager: يوسف  │ │ Manager: عبدالله│                                  │
│  │ Agents: 1      │ │ Agents: 1      │                                  │
│  └────────────────┘ └────────────────┘                                  │
│                                                                          │
└──────────────────────────────────────────────────────────────────────────┘
```

### 5.2 Teams Data

```json
[
  {
    "name": "فريق الأحوال المدنية",
    "services": ["البطاقة الشخصية", "شهادة الميلاد", "شهادة الوفاة"],
    "manager": "أحمد محمد",
    "agents": ["علي سالم", "فاطمة أحمد"]
  },
  {
    "name": "فريق المرور",
    "services": ["رخصة قيادة", "ترقيم مركبة"],
    "manager": "محمد عبدالله",
    "agents": ["خالد يحيى"]
  },
  {
    "name": "فريق الشكاوى",
    "services": ["شكوى", "تظلم", "استفسار"],
    "manager": "سارة علي",
    "agents": ["عبدالرحمن صالح", "نورا محمد"]
  }
]
```

---

## 6. District Management (23 Districts - Taiz)

### 6.1 Districts Data

```json
[
  { "code": "al_mukha", "name_ar": "المخا", "name_en": "Al Mukha" },
  { "code": "al_maafer", "name_ar": "المعافر", "name_en": "Al Ma'afer" },
  { "code": "al_mawasit", "name_ar": "المواسط", "name_en": "Al Mawasit" },
  { "code": "al_misrakh", "name_ar": "المسراخ", "name_en": "Al Misrakh" },
  { "code": "al_mudhaffar", "name_ar": "المظفر", "name_en": "Al Mudhaffar" },
  { "code": "al_qahirah", "name_ar": "القاهرة", "name_en": "Al Qahirah" },
  { "code": "al_waziyah", "name_ar": "الوازعية", "name_en": "Al Wazi'iyah" },
  { "code": "as_silw", "name_ar": "الصلو", "name_en": "As Silw" },
  {
    "code": "ash_shamayatayn",
    "name_ar": "الشمايتين",
    "name_en": "Ash Shamayatayn"
  },
  { "code": "at_taiziyah", "name_ar": "التعزية", "name_en": "At Ta'iziyah" },
  { "code": "dhubab", "name_ar": "ذباب", "name_en": "Dhubab" },
  { "code": "dimnat_khadir", "name_ar": "خدير", "name_en": "Dimnat Khadir" },
  { "code": "hayfan", "name_ar": "حيفان", "name_en": "Hayfan" },
  {
    "code": "jabal_habashy",
    "name_ar": "جبل حبشي",
    "name_en": "Jabal Habashy"
  },
  { "code": "maqbanah", "name_ar": "مقبنة", "name_en": "Maqbanah" },
  {
    "code": "mashraa_hadnan",
    "name_ar": "مشرعة وحدنان",
    "name_en": "Mashra'a Wa Hadnan"
  },
  { "code": "mawiyah", "name_ar": "ماوية", "name_en": "Mawiyah" },
  { "code": "mawza", "name_ar": "موزع", "name_en": "Mawza" },
  {
    "code": "sabir_al_mawadim",
    "name_ar": "صبر الموادم",
    "name_en": "Sabir Al Mawadim"
  },
  { "code": "salh", "name_ar": "صالة", "name_en": "Salh" },
  { "code": "sama", "name_ar": "سامع", "name_en": "Sama" },
  {
    "code": "sharab_ar_rawnah",
    "name_ar": "شرعب الرونة",
    "name_en": "Shara'b Ar Rawnah"
  },
  {
    "code": "sharab_as_salam",
    "name_ar": "شرعب السلام",
    "name_en": "Shara'b As Salam"
  }
]
```

### 6.2 District Usage Flow

```
Customer Registration → Select District → Saved to Profile
                                              ↓
                        Ticket Created → District auto-inherited
                                              ↓
                        Reports → Filter by District
```

---

## 7. Role Permissions

### 7.1 Role Hierarchy

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                           ROLE HIERARCHY                                     │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                             │
│                          ┌─────────────────┐                                │
│                          │  🛡️ System Admin │                               │
│                          │  ───────────────  │                               │
│                          │ Full system access│                               │
│                          │ All tenants       │                               │
│                          └────────┬──────────┘                               │
│                                   │                                          │
│              ┌────────────────────┼────────────────────┐                    │
│              │                    │                    │                    │
│              ▼                    ▼                    ▼                    │
│   ┌─────────────────┐  ┌─────────────────┐  ┌─────────────────┐            │
│   │  👔 Manager 1    │  │  👔 Manager 2    │  │  👔 Manager 3    │            │
│   │  ─────────────   │  │  ─────────────   │  │  ─────────────   │            │
│   │ Team: الأحوال    │  │ Team: المرور     │  │ Team: الشكاوى    │            │
│   │ Approve actions  │  │ Approve actions  │  │ Approve actions  │            │
│   └────────┬─────────┘  └────────┬─────────┘  └────────┬─────────┘            │
│            │                     │                     │                    │
│       ┌────┴────┐           ┌────┴────┐           ┌────┴────┐              │
│       ▼         ▼           ▼         ▼           ▼         ▼              │
│   ┌───────┐ ┌───────┐   ┌───────┐ ┌───────┐   ┌───────┐ ┌───────┐          │
│   │👤Agent│ │👤Agent│   │👤Agent│ │👤Agent│   │👤Agent│ │👤Agent│          │
│   └───────┘ └───────┘   └───────┘ └───────┘   └───────┘ └───────┘          │
│                                                                             │
│   ════════════════════════════════════════════════════════════════════     │
│                                                                             │
│                          ┌─────────────────┐                                │
│                          │  👥 Customer     │                                │
│                          │  ─────────────   │                                │
│                          │ Submit requests  │                                │
│                          │ Track status     │                                │
│                          │ Rate service     │                                │
│                          └─────────────────┘                                │
│                                                                             │
└─────────────────────────────────────────────────────────────────────────────┘
```

### 7.2 Role Descriptions

#### 👥 Customer (المواطن)

- Submit service requests and tickets
- Chat with AI for service information
- Track ticket status in real-time
- Respond to agent questions
- Rate service quality after resolution

#### 👤 Support Agent (موظف الدعم)

- View and claim team tickets
- Respond to customer queries
- Update ticket status (open → in_progress → solved)
- Request escalation to other teams
- Request SLA extension (requires manager approval)
- Add internal notes

#### 👔 Support Manager (مدير الفريق)

- All Agent permissions, plus:
- View all team tickets and metrics
- Assign tickets to agents
- Approve/reject escalation requests
- Approve/reject SLA extensions
- Close tickets
- Manage team schedule and workload
- Edit knowledge base for their team's services

#### 🛡️ System Admin (مدير النظام)

- Full system access
- Manage all teams and users
- Configure service catalog
- Manage districts
- View all reports and analytics
- System configuration

### 7.3 Permission Matrix

| Permission             | 👥 Customer | 👤 Agent | 👔 Manager | 🛡️ Admin |
| ---------------------- | :---------: | :------: | :--------: | :------: |
| **Tickets**            |
| Create ticket          |     ✅      |    ✅    |     ✅     |    ✅    |
| View own tickets       |     ✅      |    ✅    |     ✅     |    ✅    |
| View team tickets      |     ❌      |    ✅    |     ✅     |    ✅    |
| View ALL tickets       |     ❌      |    ❌    |     ❌     |    ✅    |
| Claim/Assign self      |     ❌      |    ✅    |     ✅     |    ✅    |
| Assign to others       |     ❌      |    ❌    |     ✅     |    ✅    |
| **Status Changes**     |
| Open → In Progress     |     ❌      |    ✅    |     ✅     |    ✅    |
| In Progress → Solved   |     ❌      |    ✅    |     ✅     |    ✅    |
| Solved → Closed        |     ❌      |    ❌    |     ✅     |    ✅    |
| Reopen ticket          |     ✅      |    ✅    |     ✅     |    ✅    |
| **Approvals**          |
| Request escalation     |     ❌      |    ✅    |     ✅     |    ✅    |
| Approve escalation     |     ❌      |    ❌    |     ✅     |    ✅    |
| Request SLA extension  |     ❌      |    ✅    |     ✅     |    ✅    |
| Approve SLA extension  |     ❌      |    ❌    |     ✅     |    ✅    |
| **Management**         |
| Manage team members    |     ❌      |    ❌    |     ✅     |    ✅    |
| Manage service catalog |     ❌      |    ❌    |     ❌     |    ✅    |
| Manage districts       |     ❌      |    ❌    |     ❌     |    ✅    |
| Manage knowledge base  |     ❌      |    ❌    |     ✅     |    ✅    |
| Manage categories      |     ❌      |    ❌    |     ❌     |    ✅    |
| View reports           |     ❌      |    ❌    |  ✅ team   |  ✅ all  |

### 7.4 Approval Workflows

#### Escalation Flow

```
┌──────────────────────────────────────────────────────────────────────────┐
│                        ESCALATION WORKFLOW                                │
├──────────────────────────────────────────────────────────────────────────┤
│                                                                          │
│  👤 Agent                      👔 Manager                   👔 Target Mgr │
│     │                             │                             │        │
│     │── Request Escalation ──────►│                             │        │
│     │   (to: فريق الشكاوى)        │                             │        │
│     │   (reason: خارج اختصاصي)    │                             │        │
│     │                             │                             │        │
│     │                             │── Review Request ──────────►│        │
│     │                             │                             │        │
│     │                             │   ┌───────────────────┐     │        │
│     │                             │   │ Decision:         │     │        │
│     │                             │   │ ✅ Approve        │     │        │
│     │                             │   │ ❌ Reject + reason│     │        │
│     │                             │   └───────────────────┘     │        │
│     │                             │                             │        │
│     │◄── Notification ────────────│                             │        │
│     │    (approved/rejected)      │◄── Accept Transfer ────────│        │
│     │                             │                             │        │
│     │                    Ticket moved to new team               │        │
│                                                                          │
└──────────────────────────────────────────────────────────────────────────┘
```

#### SLA Extension Flow

```
┌──────────────────────────────────────────────────────────────────────────┐
│                        SLA EXTENSION WORKFLOW                             │
├──────────────────────────────────────────────────────────────────────────┤
│                                                                          │
│  ⏱️ System                👤 Agent                 👔 Manager              │
│     │                        │                        │                  │
│     │── SLA Warning ────────►│                        │                  │
│     │   (2 hours left)       │                        │                  │
│     │                        │                        │                  │
│     │                        │── Request Extension ──►│                  │
│     │                        │   (hours: 24)          │                  │
│     │                        │   (reason: انتظار وثائق) │                  │
│     │                        │                        │                  │
│     │                        │                        │── Review ──┐     │
│     │                        │                        │            │     │
│     │                        │                        │    ┌───────▼───┐ │
│     │                        │                        │    │ ✅ Approve │ │
│     │                        │                        │    │ ❌ Reject  │ │
│     │                        │                        │    └───────────┘ │
│     │                        │                        │                  │
│     │◄── Update SLA ◄────────│◄── Notification ───────│                  │
│     │   deadline             │    (approved/rejected) │                  │
│                                                                          │
└──────────────────────────────────────────────────────────────────────────┘
```

---

## 8. Ticket Categories Structure

### 8.1 Category Hierarchy Overview

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                        CATEGORY HIERARCHY                                    │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                             │
│                        ┌─────────────────────┐                              │
│                        │    🎯 ROOT LEVEL     │                              │
│                        │   (8 Parent Cats)   │                              │
│                        └──────────┬──────────┘                              │
│                                   │                                          │
│   ┌───────────┬───────────┬───────┴───────┬───────────┬───────────┐        │
│   │           │           │               │           │           │        │
│   ▼           ▼           ▼               ▼           ▼           ▼        │
│ ┌─────┐   ┌─────┐   ┌─────────┐     ┌─────┐   ┌─────┐   ┌─────────┐       │
│ │🏛️    │   │🪪    │   │🛂       │     │🚗    │   │💰    │   │ ⚡🏥🏢 │       │
│ │local │   │civil │   │passport │     │traffic│   │tax   │   │ ...   │       │
│ │_gov  │   │_id   │   │         │     │       │   │      │   │       │       │
│ └──┬──┘   └──┬──┘   └────┬────┘     └──┬──┘   └──┬──┘   └───────┘       │
│    │         │           │              │         │                        │
│    ▼         ▼           ▼              ▼         ▼                        │
│ ┌──────┐ ┌──────┐   ┌────────┐    ┌────────┐ ┌────────┐                   │
│ │4 sub │ │4 sub │   │ 3 sub  │    │ 4 sub  │ │ 3 sub  │                   │
│ │cats  │ │cats  │   │ cats   │    │ cats   │ │ cats   │                   │
│ └──────┘ └──────┘   └────────┘    └────────┘ └────────┘                   │
│                                                                             │
│                   Total: 8 Parents + 29 Subcategories                       │
│                                                                             │
└─────────────────────────────────────────────────────────────────────────────┘
```

### 8.2 Complete Category Tree

```
📁 الحكم المحلي (local_gov)                     ← Team: فريق الشكاوى
│   ├── 📄 تقديم شكوى                           Priority: High    SLA: 24h
│   ├── 📄 رخصة بناء                            Priority: Medium  SLA: 48h
│   ├── 📄 رخصة مهنة                            Priority: Medium  SLA: 24h
│   └── 📄 طلب مشروع تنموي                       Priority: Low     SLA: 72h

📁 الأحوال المدنية (civil_id)                   ← Team: فريق الأحوال المدنية
│   ├── 📄 البطاقة الشخصية                       Priority: High    SLA: 24h
│   ├── 📄 شهادة الميلاد                         Priority: Medium  SLA: 8h
│   ├── 📄 شهادة الوفاة                          Priority: High    SLA: 4h
│   └── 📄 توثيق زواج                           Priority: Medium  SLA: 24h

📁 الجوازات والهجرة (passport)                  ← Team: فريق الجوازات
│   ├── 📄 إصدار جواز سفر                        Priority: High    SLA: 48h
│   ├── 📄 تجديد جواز                           Priority: Medium  SLA: 48h
│   └── 📄 بدل فاقد/تالف                        Priority: High    SLA: 72h

📁 المرور والنقل (traffic)                      ← Team: فريق المرور
│   ├── 📄 رخصة قيادة جديدة                      Priority: Medium  SLA: 24h
│   ├── 📄 تجديد رخصة                           Priority: Low     SLA: 8h
│   ├── 📄 ترقيم مركبة                          Priority: Medium  SLA: 48h
│   └── 📄 استعلام مخالفات                       Priority: Low     SLA: 4h

📁 الضرائب والجمارك (tax)                       ← Team: فريق الضرائب
│   ├── 📄 البطاقة الضريبية                      Priority: Medium  SLA: 8h
│   ├── 📄 الإقرار الضريبي                       Priority: High    SLA: 24h
│   └── 📄 التخليص الجمركي                       Priority: High    SLA: 48h

📁 الخدمات العامة (utilities)                   ← Team: فريق الخدمات العامة
│   ├── 📄 اشتراك كهرباء                         Priority: Medium  SLA: 72h
│   ├── 📄 اشتراك مياه                          Priority: Medium  SLA: 48h
│   ├── 📄 هاتف/إنترنت                          Priority: Low     SLA: 48h
│   └── 📄 خدمات بريدية                         Priority: Low     SLA: 24h

📁 الخدمات الاجتماعية (social)                  ← Team: فريق الخدمات الاجتماعية
│   ├── 📄 توثيق شهادات                         Priority: Medium  SLA: 72h
│   ├── 📄 ترخيص منشأة طبية                     Priority: High    SLA: 120h
│   └── 📄 تسجيل جمعية                          Priority: Low     SLA: 240h

📁 السجل التجاري (commercial)                   ← Team: فريق السجل التجاري
    ├── 📄 منشأة فردية                          Priority: Medium  SLA: 48h
    ├── 📄 شركة محدودة                          Priority: High    SLA: 96h
    ├── 📄 شركة مساهمة                          Priority: High    SLA: 168h
    └── 📄 تجديد سجل                            Priority: Low     SLA: 24h
```

### 8.3 Category Properties

| Property               | Description             | Example          |
| ---------------------- | ----------------------- | ---------------- |
| `name`                 | Category name (Arabic)  | رخصة قيادة جديدة |
| `parent_id`            | Link to parent category | المرور > NULL    |
| `default_team_id`      | Auto-assigned team      | فريق المرور      |
| `default_priority_id`  | Default priority        | medium           |
| `sla_response_hours`   | Response time SLA       | 4                |
| `sla_resolution_hours` | Resolution time SLA     | 24               |
| `is_active`            | Enable/disable          | true             |

### 8.4 Category Auto-Creation Query

```sql
-- Auto-create parent categories from service sections
INSERT INTO tenant_{name}.ticket_categories (name, description, is_active)
SELECT DISTINCT
    section_name_ar as name,
    'Parent category for ' || section_name_ar as description,
    true
FROM tenant_{name}.service_catalog
WHERE is_active = true
ON CONFLICT (name) DO NOTHING;

-- Auto-create subcategories from services
INSERT INTO tenant_{name}.ticket_categories
    (name, description, parent_id, default_team_id, is_active)
SELECT
    s.service_name_ar as name,
    s.description_ar as description,
    p.id as parent_id,
    t.id as default_team_id,
    true
FROM tenant_{name}.service_catalog s
JOIN tenant_{name}.ticket_categories p ON p.name = s.section_name_ar
LEFT JOIN tenant_{name}.teams t ON t.name ILIKE '%' || s.section_name_ar || '%'
WHERE s.is_active = true
ON CONFLICT (name, parent_id) DO NOTHING;
```

---

## 9. Auto-Routing Configuration

### 9.1 Routing Engine Overview

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                         AUTO-ROUTING ENGINE                                  │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                             │
│  📥 New Ticket                                                              │
│      │                                                                      │
│      │  ┌─────────────────────────────────────────────────────────────┐    │
│      └──►│                    ROUTING PIPELINE                         │    │
│          │                                                             │    │
│          │  ①────────────►②────────────►③────────────►④             │    │
│          │  Service       Category      Team          Agent            │    │
│          │  Detection     Assignment    Assignment    Assignment       │    │
│          │                                                             │    │
│          └─────────────────────────────────────────────────────────────┘    │
│                                    │                                        │
│          ┌─────────────────────────┼─────────────────────────┐             │
│          │                         │                         │             │
│          ▼                         ▼                         ▼             │
│    ┌──────────┐             ┌──────────┐             ┌──────────┐         │
│    │ Priority │             │   SLA    │             │ District │         │
│    │   Set    │             │  Starts  │             │  Tagged  │         │
│    └──────────┘             └──────────┘             └──────────┘         │
│                                    │                                        │
│                                    ▼                                        │
│                            🎫 Ticket Ready                                  │
│                                                                             │
└─────────────────────────────────────────────────────────────────────────────┘
```

### 9.2 Routing Steps Detail

| Step | Input                                      | Logic                                      | Output               |
| :--: | ------------------------------------------ | ------------------------------------------ | -------------------- |
|  ①   | Ticket subject/content OR selected service | Match to `service_catalog.service_name_ar` | `service_catalog_id` |
|  ②   | `service_catalog.category_id`              | Direct FK lookup                           | `category_id` set    |
|  ③   | `ticket_categories.default_team_id`        | From category config                       | `team_id` assigned   |
|  ④   | `team_id` + agent availability             | Round-robin / Least-busy                   | `assignee_id` set    |

### 9.3 Agent Assignment Methods

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                      ASSIGNMENT METHODS                                      │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                             │
│  ┌──────────────────┐    ┌──────────────────┐    ┌──────────────────┐      │
│  │  🔄 ROUND ROBIN   │    │  📊 LEAST BUSY   │    │  🔓 UNASSIGNED   │      │
│  │  ───────────────  │    │  ──────────────  │    │  ──────────────  │      │
│  │                   │    │                  │    │                  │      │
│  │  Agent 1 → ✓     │    │  Agent 1: 5 📋  │    │  Team Queue      │      │
│  │  Agent 2 →       │    │  Agent 2: 3 📋 ✓│    │  ✓ First claim   │      │
│  │  Agent 3 →       │    │  Agent 3: 8 📋  │    │    wins          │      │
│  │                   │    │                  │    │                  │      │
│  │  Next: Agent 2    │    │  Pick: lowest    │    │  No auto-assign  │      │
│  │                   │    │  active count    │    │                  │      │
│  └──────────────────┘    └──────────────────┘    └──────────────────┘      │
│                                                                             │
│  ⚙️ Configured per team in tenant settings                                  │
│                                                                             │
└─────────────────────────────────────────────────────────────────────────────┘
```

### 9.4 Routing Configuration Example

```json
{
  "service": "إصدار رخصة قيادة جديدة",
  "routing_config": {
    "category_path": "المرور والنقل > رخصة قيادة جديدة",
    "team": "فريق المرور",
    "priority": "medium",
    "sla": {
      "response_hours": 4,
      "resolution_hours": 24,
      "business_hours_only": true
    }
  },
  "assignment": {
    "method": "round_robin",
    "fallback_on_unavailable": "unassigned",
    "notify_manager_if_unassigned": true
  },
  "auto_actions": {
    "add_tags": ["traffic", "license"],
    "set_custom_fields": {
      "document_type": "رخصة قيادة"
    }
  }
}
```

### 9.5 Complete Routing Flow Example

```
┌─────────────────────────────────────────────────────────────────────────────┐
│              EXAMPLE: Customer asks for Driver's License                     │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                             │
│  👤 Customer: "أريد استخراج رخصة قيادة"                                      │
│        │                                                                    │
│        ▼                                                                    │
│  ┌──────────────────────────────────────────────────────────────────────┐  │
│  │ 🤖 AI Detects: Service = "إصدار رخصة قيادة جديدة"                     │  │
│  │    └── service_catalog_id = 'svc-traffic-001'                         │  │
│  └──────────────────────────────────────────────────────────────────────┘  │
│        │                                                                    │
│        ▼                                                                    │
│  ┌──────────────────────────────────────────────────────────────────────┐  │
│  │ 📁 Category Lookup:                                                    │  │
│  │    └── Parent: المرور والنقل (id: cat-traffic)                         │  │
│  │    └── Child:  رخصة قيادة جديدة (id: cat-traffic-license)              │  │
│  └──────────────────────────────────────────────────────────────────────┘  │
│        │                                                                    │
│        ▼                                                                    │
│  ┌──────────────────────────────────────────────────────────────────────┐  │
│  │ 👥 Team Assignment:                                                    │  │
│  │    └── category.default_team_id → فريق المرور (id: team-traffic)       │  │
│  └──────────────────────────────────────────────────────────────────────┘  │
│        │                                                                    │
│        ▼                                                                    │
│  ┌──────────────────────────────────────────────────────────────────────┐  │
│  │ 👤 Agent Assignment (Round Robin):                                     │  │
│  │    └── Team members: خالد يحيى (last assigned 2 tickets ago)          │  │
│  │    └── Assigned to: خالد يحيى                                          │  │
│  └──────────────────────────────────────────────────────────────────────┘  │
│        │                                                                    │
│        ▼                                                                    │
│  ┌──────────────────────────────────────────────────────────────────────┐  │
│  │ 📋 Final Ticket State:                                                 │  │
│  │    ├── service_catalog_id: svc-traffic-001                            │  │
│  │    ├── category_id: cat-traffic-license                               │  │
│  │    ├── team_id: team-traffic                                          │  │
│  │    ├── assignee_id: user-khaled                                       │  │
│  │    ├── priority: medium                                               │  │
│  │    ├── sla_response_at: NOW() + 4 hours                               │  │
│  │    ├── sla_resolution_at: NOW() + 24 hours                            │  │
│  │    └── district_id: (inherited from customer profile)                 │  │
│  └──────────────────────────────────────────────────────────────────────┘  │
│                                                                             │
└─────────────────────────────────────────────────────────────────────────────┘
```

### 9.6 Fallback Logic

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                         FALLBACK SCENARIOS                                   │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                             │
│  Scenario                           │ Fallback Action                       │
│  ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━┿━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ │
│  Service not matched                │ Use "General Inquiry" category        │
│  No team configured for category    │ Assign to default team                │
│  All agents offline                 │ Leave unassigned + notify manager     │
│  Customer has no district           │ prompt to select during ticket        │
│  SLA config missing                 │ Use tenant default SLA                │
│                                                                             │
└─────────────────────────────────────────────────────────────────────────────┘
```

---

## 10. Sample Services (Seed Data)

```json
[
  {
    "section_code": "traffic",
    "section_name_ar": "المرور والنقل",
    "service_name_ar": "إصدار رخصة قيادة جديدة",
    "description_ar": "استخراج رخصة قيادة جديدة للمركبات",
    "conditions": [
      "بلوغ 18 سنة",
      "اجتياز الفحص الطبي",
      "اجتياز الامتحان العملي"
    ],
    "required_documents": ["البطاقة الشخصية", "4 صور 4×6", "شهادة فحص نظر"],
    "fees_text": "2,050 ريال",
    "fees_amount": 2050,
    "duration_text": "يوم واحد",
    "duration_hours": 8,
    "workflow": [
      { "step": 1, "text": "تقديم الطلب" },
      { "step": 2, "text": "الفحص الطبي" },
      { "step": 3, "text": "اختبار القيادة" },
      { "step": 4, "text": "دفع الرسوم" },
      { "step": 5, "text": "استلام الرخصة" }
    ]
  },
  {
    "section_code": "civil_id",
    "section_name_ar": "الأحوال المدنية",
    "service_name_ar": "استخراج البطاقة الشخصية",
    "description_ar": "إصدار بطاقة شخصية جديدة",
    "conditions": ["بلوغ 16 سنة", "الجنسية اليمنية"],
    "required_documents": ["شهادة ميلاد", "4 صور شخصية"],
    "fees_text": "15,000 ريال",
    "fees_amount": 15000,
    "duration_text": "يوم واحد",
    "duration_hours": 8,
    "workflow": [
      { "step": 1, "text": "تقديم الوثائق" },
      { "step": 2, "text": "التحقق" },
      { "step": 3, "text": "البصمة والتصوير" },
      { "step": 4, "text": "الدفع" },
      { "step": 5, "text": "الاستلام" }
    ]
  }
]
```

---

## 11. Admin UI Components

### 11.1 Navigation Structure

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                      ADMIN PANEL NAVIGATION                                  │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                             │
│  Admin Panel                                                                │
│  ├── 🏠 Dashboard                                                           │
│  ├── 📋 Tenants                                                             │
│  │   └── [Select Tenant]                                                    │
│  │       ├── Overview                                                       │
│  │       ├── Users                                                          │
│  │       ├── Teams                                                          │
│  │       ├── Categories                                                     │
│  │       ├── Knowledge Base                                                 │
│  │       ├── Integrations                                                   │
│  │       └── ⚙️ Settings ◄────────────────── NEW TABS                       │
│  │           ├── General                                                    │
│  │           ├── 📦 Service Catalog  ← NEW                                  │
│  │           ├── 📍 Districts        ← NEW                                  │
│  │           └── Branding                                                   │
│  └── ⚙️ System Settings                                                     │
│                                                                             │
└─────────────────────────────────────────────────────────────────────────────┘
```

### 11.2 Service Catalog Tab

**Location:** Admin → Tenants → [Tenant] → Settings → Service Catalog

```
┌─────────────────────────────────────────────────────────────────────────────┐
│  📦 Service Catalog                                              [+ Add Service]
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                             │
│  🔍 Search services...          Section: [All Sections ▼]  Status: [All ▼] │
│                                                                             │
│  ┌─────────────────────────────────────────────────────────────────────┐   │
│  │ Section          │ Service Name         │ Fees      │ SLA   │ Status│   │
│  ├─────────────────────────────────────────────────────────────────────┤   │
│  │ 🚗 المرور        │ رخصة قيادة جديدة      │ 2,050 ر.ي │ 24h   │ 🟢    │ ⋮│   │
│  │ 🚗 المرور        │ تجديد رخصة           │ 1,050 ر.ي │ 8h    │ 🟢    │ ⋮│   │
│  │ 🪪 الأحوال       │ البطاقة الشخصية       │ 15,000 ر.ي│ 24h   │ 🟢    │ ⋮│   │
│  │ 🪪 الأحوال       │ شهادة ميلاد          │ مجاني     │ 8h    │ 🟢    │ ⋮│   │
│  │ 🛂 جوازات       │ جواز سفر جديد         │ 6,500 ر.ي │ 48h   │ 🟡    │ ⋮│   │
│  │ 💰 ضرائب        │ بطاقة ضريبية         │ مجاني     │ 8h    │ 🟢    │ ⋮│   │
│  └─────────────────────────────────────────────────────────────────────┘   │
│                                                                             │
│  Showing 6 of 29 services                          ◀ 1 2 3 4 ▶             │
│                                                                             │
└─────────────────────────────────────────────────────────────────────────────┘
```

### 11.3 Add/Edit Service Dialog

```
┌─────────────────────────────────────────────────────────────────────────────┐
│  📄 Add New Service                                                    [X]  │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                             │
│  ┌─ Basic Information ─────────────────────────────────────────────────┐   │
│  │                                                                      │   │
│  │  Section *           [المرور والنقل          ▼]                      │   │
│  │                                                                      │   │
│  │  Service Name *      [رخصة قيادة جديدة                 ]             │   │
│  │                                                                      │   │
│  │  Description         [استخراج رخصة قيادة للمركبات      ]             │   │
│  │                      [الخفيفة والثقيلة                 ]             │   │
│  │                                                                      │   │
│  │  Agency              [الإدارة العامة للمرور            ]             │   │
│  │                                                                      │   │
│  └──────────────────────────────────────────────────────────────────────┘   │
│                                                                             │
│  ┌─ Requirements ──────────────────────────────────────────────────────┐   │
│  │                                                                      │   │
│  │  Conditions:                           Required Documents:           │   │
│  │  ┌────────────────────────────┐       ┌────────────────────────────┐│   │
│  │  │ • بلوغ 18 سنة            [x]│       │ • البطاقة الشخصية        [x]││   │
│  │  │ • اجتياز الفحص الطبي     [x]│       │ • 4 صور 4×6             [x]││   │
│  │  │ • اجتياز الامتحان العملي  [x]│       │ • شهادة فحص نظر         [x]││   │
│  │  │ [+ Add condition          ]│       │ [+ Add document           ]││   │
│  │  └────────────────────────────┘       └────────────────────────────┘│   │
│  │                                                                      │   │
│  └──────────────────────────────────────────────────────────────────────┘   │
│                                                                             │
│  ┌─ Fees & Duration ───────────────────────────────────────────────────┐   │
│  │                                                                      │   │
│  │  Fees Text    [2,050 ريال يمني     ]    Amount  [2050    ] YER      │   │
│  │                                                                      │   │
│  │  Duration     [يوم واحد             ]    Hours   [8       ] hrs      │   │
│  │                                                                      │   │
│  └──────────────────────────────────────────────────────────────────────┘   │
│                                                                             │
│  ┌─ Workflow Steps ────────────────────────────────────────────────────┐   │
│  │  ┌────┬─────────────────────────────────────────────┬───────────┐   │   │
│  │  │ #  │ Step                                        │           │   │   │
│  │  ├────┼─────────────────────────────────────────────┼───────────┤   │   │
│  │  │ 1  │ تقديم الطلب والوثائق                        │ ☰ ✏️ 🗑️   │   │   │
│  │  │ 2  │ الفحص الطبي                                │ ☰ ✏️ 🗑️   │   │   │
│  │  │ 3  │ اختبار القيادة                              │ ☰ ✏️ 🗑️   │   │   │
│  │  │ 4  │ دفع الرسوم                                  │ ☰ ✏️ 🗑️   │   │   │
│  │  │ 5  │ استلام الرخصة                              │ ☰ ✏️ 🗑️   │   │   │
│  │  └────┴─────────────────────────────────────────────┴───────────┘   │   │
│  │  [+ Add Step]                                                       │   │
│  └──────────────────────────────────────────────────────────────────────┘   │
│                                                                             │
│  ┌─ Linking ───────────────────────────────────────────────────────────┐   │
│  │                                                                      │   │
│  │  Category      [المرور والنقل > رخصة قيادة جديدة    ▼]              │   │
│  │                                                                      │   │
│  │  Legal Ref     [قانون المرور رقم 46 لسنة 1991      ]                │   │
│  │                                                                      │   │
│  │  Status        [✓] Active                                           │   │
│  │                                                                      │   │
│  └──────────────────────────────────────────────────────────────────────┘   │
│                                                                             │
│                                              [Cancel]  [Save Service]       │
│                                                                             │
└─────────────────────────────────────────────────────────────────────────────┘
```

### 11.4 Districts Tab

**Location:** Admin → Tenants → [Tenant] → Settings → Districts

```
┌─────────────────────────────────────────────────────────────────────────────┐
│  📍 Districts Management                                     [+ Add District]
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                             │
│  Governorate: محافظة تعز                     Total: 23 districts           │
│                                                                             │
│  ┌─────────────────────────────────────────────────────────────────────┐   │
│  │ ☰ │ Arabic Name     │ English Name          │ Status  │ Actions    │   │
│  ├─────────────────────────────────────────────────────────────────────┤   │
│  │ ☰ │ المخا           │ Al Mukha              │ 🟢 Active│ ✏️ 🗑️      │   │
│  │ ☰ │ المعافر         │ Al Ma'afer            │ 🟢 Active│ ✏️ 🗑️      │   │
│  │ ☰ │ المواسط        │ Al Mawasit            │ 🟢 Active│ ✏️ 🗑️      │   │
│  │ ☰ │ المسراخ         │ Al Misrakh            │ 🟢 Active│ ✏️ 🗑️      │   │
│  │ ☰ │ المظفر          │ Al Mudhaffar          │ 🟢 Active│ ✏️ 🗑️      │   │
│  │ ☰ │ القاهرة         │ Al Qahirah            │ 🟢 Active│ ✏️ 🗑️      │   │
│  │ ☰ │ الوازعية        │ Al Wazi'iyah          │ 🟡 Inactive│ ✏️ 🗑️    │   │
│  │ ☰ │ الصلو          │ As Silw               │ 🟢 Active│ ✏️ 🗑️      │   │
│  │ ☰ │ ...            │ ...                   │ ...     │ ...        │   │
│  └─────────────────────────────────────────────────────────────────────┘   │
│                                                                             │
│  💡 Drag ☰ to reorder. Order affects dropdown display.                     │
│                                                                             │
└─────────────────────────────────────────────────────────────────────────────┘
```

### 11.5 Categories Management (Enhanced)

**Location:** Admin → Tenants → [Tenant] → Categories

```
┌─────────────────────────────────────────────────────────────────────────────┐
│  📁 Ticket Categories                                        [+ Add Category]
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                             │
│  ┌─ Category Tree ─────────────────────────────────────────────────────┐   │
│  │                                                                      │   │
│  │  📁 الحكم المحلي                          Team: فريق الشكاوى      │   │
│  │  │  ├── 📄 تقديم شكوى                     SLA: 24h   Priority: High│   │
│  │  │  ├── 📄 رخصة بناء                      SLA: 48h   Priority: Med │   │
│  │  │  └── 📄 رخصة مهنة                      SLA: 24h   Priority: Med │   │
│  │  │                                                                   │   │
│  │  📁 الأحوال المدنية                      Team: فريق الأحوال       │   │
│  │  │  ├── 📄 البطاقة الشخصية                 SLA: 24h   Priority: High│   │
│  │  │  ├── 📄 شهادة الميلاد                   SLA: 8h    Priority: Med │   │
│  │  │  └── 📄 شهادة الوفاة                    SLA: 4h    Priority: High│   │
│  │  │                                                                   │   │
│  │  📁 المرور والنقل                        Team: فريق المرور        │   │
│  │  │  ├── 📄 رخصة قيادة جديدة                SLA: 24h   Priority: Med │   │
│  │  │  ├── 📄 تجديد رخصة                     SLA: 8h    Priority: Low │   │
│  │  │  └── 📄 ترقيم مركبة                    SLA: 48h   Priority: Med │   │
│  │  │                                                                   │   │
│  │  📁 ⚡💰🏥🏢 ... (more sections)                                    │   │
│  │                                                                      │   │
│  └──────────────────────────────────────────────────────────────────────┘   │
│                                                                             │
│  Selected: رخصة قيادة جديدة                                                │
│  ┌─ Category Details ──────────────────────────────────────────────────┐   │
│  │  Parent Category    │ المرور والنقل                                 │   │
│  │  Default Team       │ [فريق المرور               ▼]                  │   │
│  │  Default Priority   │ [Medium                    ▼]                  │   │
│  │  Response SLA (hrs) │ [4     ]                                       │   │
│  │  Resolution SLA     │ [24    ]                                       │   │
│  │  Status            │ [✓] Active                                     │   │
│  └──────────────────────────────────────────────────────────────────────┘   │
│                                                                             │
└─────────────────────────────────────────────────────────────────────────────┘
```

### 11.6 UI Component Details

| Component         | File Location                                                | Framework     |
| ----------------- | ------------------------------------------------------------ | ------------- |
| ServiceCatalogTab | `apps/admin/components/tenants/tabs/service-catalog-tab.tsx` | React/Next.js |
| DistrictsTab      | `apps/admin/components/tenants/tabs/districts-tab.tsx`       | React/Next.js |
| ServiceDialog     | `apps/admin/components/services/service-dialog.tsx`          | Shadcn Dialog |
| DistrictDialog    | `apps/admin/components/districts/district-dialog.tsx`        | Shadcn Dialog |

---

## 12. Ticket Workflow

```
## 12. Ticket Workflow

### 12.1 Complete Ticket Lifecycle

```

┌─────────────────────────────────────────────────────────────────────────────┐
│ TICKET LIFECYCLE │
├─────────────────────────────────────────────────────────────────────────────┤
│ │
│ │
│ ┌───────┐ ┌──────────┐ ┌──────────┐ ┌────────┐ │
│ ─────► NEW ├─────► OPEN ├─────►│IN_PROGRESS├─────►│ SOLVED │ │
│ └───────┘ └────┬─────┘ └─────┬────┘ └───┬────┘ │
│ │ │ │ │
│ │ │ ▼ │
│ │ │ ┌────────┐ │
│ │ │ │ CLOSED │ │
│ │ │ └───┬────┘ │
│ │ │ │ │
│ │ ▼ │ │
│ │ ┌───────────┐ │ │
│ └──────────►│ ESCALATED │◄────────┘ │
│ └───────────┘ │
│ │ │
│ ▼ │
│ ┌───────────┐ │
│ │ TRANSFERRED│ │
│ └───────────┘ │
│ │
└─────────────────────────────────────────────────────────────────────────────┘

```

### 12.2 Status Descriptions

| Status | Description | Next Actions |
|--------|-------------|--------------|
| `new` | Just created, not yet viewed | Auto-route, assign |
| `open` | Assigned but not started | Claim, start work |
| `in_progress` | Agent working on it | Reply, update, solve |
| `solved` | Agent marked resolved | Customer confirm or reopen |
| `closed` | Confirmed resolved | Archive (auto after 7 days) |
| `escalated` | Moved to different team | Re-assign, transfer |
| `on_hold` | Waiting for customer/external | Resume when ready |

### 12.3 Detailed Workflow Sequence

```

┌─────────────────────────────────────────────────────────────────────────────┐
│ COMPLETE TICKET WORKFLOW │
├─────────────────────────────────────────────────────────────────────────────┤
│ │
│ 👤 Customer ⚙️ System 👤 Agent 👔 Manager│
│ │ │ │ │ │
│ │ │ │ │ │
│ ╔══╧═════════════════════╧═════════════════════╧═════════════════════╧═══╗ │
│ ║ TICKET CREATION PHASE ║ │
│ ╚══╤═════════════════════╤═════════════════════╤═════════════════════╤═══╝ │
│ │ │ │ │ │
│ │── Create Ticket ───►│ │ │ │
│ │ (via chat/form) │ │ │ │
│ │ │── Service Detection─┤ │ │
│ │ │── Category Assign ──┤ │ │
│ │ │── Team Assign ──────┤ │ │
│ │ │── Priority Set ─────┤ │ │
│ │ │── SLA Calculate ────┤ │ │
│ │ │── Agent Assign ─────┤ │ │
│ │ │ │ │ │
│ │◄── Ticket #1234 ────│───── Notification ──►│ │ │
│ │ Created │ │ │ │
│ │ │ │ │ │
│ ╔══╧═════════════════════╧═════════════════════╧═════════════════════╧═══╗ │
│ ║ PROCESSING PHASE ║ │
│ ╚══╤═════════════════════╤═════════════════════╤═════════════════════╤═══╝ │
│ │ │ │ │ │
│ │ │ │── Claim Ticket ────►│ │
│ │◄── Status Update ───│◄────────────────────│ (in_progress) │ │
│ │ │ │ │ │
│ │ │ │── Request Info ────►│ │
│ │◄── Agent Message ───│◄────────────────────│ │ │
│ │ │ │ │ │
│ │── Reply ────────────►│ │ │ │
│ │ │────────────────────►│ │ │
│ │ │ │ │ │
│ │ │ │── SLA Warning ◄─────│ │
│ │ │ │ (if approaching) │ │
│ │ │ │ │ │
│ ╔══╧═════════════════════╧═════════════════════╧═════════════════════╧═══╗ │
│ ║ ESCALATION (if needed) ║ │
│ ╚══╤═════════════════════╤═════════════════════╤═════════════════════╤═══╝ │
│ │ │ │ │ │
│ │ │ │── Request Escalation►│ │
│ │ │ │ (reason, target) │ │
│ │ │ │ │ │
│ │ │ │◄── Approve/Reject ──│ │
│ │ │ │ │ │
│ │ │── Transfer Ticket ──►│ (new team) │ │
│ │◄── Team Changed ────│ │ │ │
│ │ │ │ │ │
│ ╔══╧═════════════════════╧═════════════════════╧═════════════════════╧═══╗ │
│ ║ RESOLUTION PHASE ║ │
│ ╚══╤═════════════════════╤═════════════════════╤═════════════════════╤═══╝ │
│ │ │ │ │ │
│ │ │ │── Mark Solved ──────┤ │
│ │◄── Status: Solved ──│◄────────────────────│ + resolution note │ │
│ │ │ │ │ │
│ │── Confirm / Reopen ►│ │ │ │
│ │ │ │ │ │
│ │◄── Status: Closed ──│ │ │ │
│ │ │ │ │ │
│ │── Rate Service ────►│ │ │ │
│ │ (1-5 stars) │── Store Rating ────►│ │ │
│ │ │ │ │ │
│ │
└─────────────────────────────────────────────────────────────────────────────┘

```

### 12.4 SLA Timer Flow

```

┌─────────────────────────────────────────────────────────────────────────────┐
│ SLA TIMER MANAGEMENT │
├─────────────────────────────────────────────────────────────────────────────┤
│ │
│ ⏰ Ticket Created (09:00) │
│ │ │
│ ├── Response SLA: 4 hours → Due: 13:00 │
│ ├── Resolution SLA: 24 hours → Due: 09:00 next day │
│ │ │
│ │ ┌─────────────────────────────────────────────────────────────┐ │
│ │ │ BUSINESS HOURS: Sun-Thu 08:00-16:00 (Yemen timezone) │ │
│ │ │ ─────────────────────────────────────────────────────────── │ │
│ │ │ • Timer PAUSES outside business hours │ │
│ │ │ • Timer PAUSES on Fridays/Saturdays │ │
│ │ │ • Timer PAUSES when status = on_hold │ │
│ │ └─────────────────────────────────────────────────────────────┘ │
│ │ │
│ ├── [75% elapsed] → Yellow warning badge │
│ │ │
│ ├── [100% elapsed] → Red SLA breach indicator │
│ │ └── Manager notified │
│ │ │
│ └── [Resolved] → SLA timer stops, metrics logged │
│ │
└─────────────────────────────────────────────────────────────────────────────┘

```

---

## 13. AI Chatbot Integration

### 13.1 RAG Pipeline Overview

```

┌─────────────────────────────────────────────────────────────────────────────┐
│ RAG PIPELINE │
├─────────────────────────────────────────────────────────────────────────────┤
│ │
│ ┌─────────────────┐ │
│ │ 📦 Service │ │
│ │ Catalog │──┬── Generate KB Article ───────────────────┐ │
│ └─────────────────┘ │ │ │
│ │ ┌──────────────────────────────────────┐│ │
│ │ │ # رخصة القيادة ││ │
│ │ │ ││ │
│ │ │ ## الشروط ││ │
│ │ │ - بلوغ 18 سنة ││ │
│ │ │ - اجتياز الفحص الطبي ││ │
│ │ │ ││ │
│ │ │ ## الوثائق المطلوبة ││ │
│ │ │ - البطاقة الشخصية ││ │
│ │ │ - 4 صور 4×6 ││ │
│ │ │ ││ │
│ │ │ ## الرسوم: 2,050 ريال ││ │
│ │ │ ## المدة: يوم واحد ││ │
│ │ └──────────────────────────────────────┘│ │
│ │ ▼ │
│ └─────────────────────────────────► ┌─────────────┐ │
│ │ Knowledge │ │
│ │ Articles │ │
│ └──────┬──────┘ │
│ │ │
│ Chunk + Embed │ │
│ ▼ │
│ ┌─────────────┐ │
│ │ Embeddings │ │
│ │ (768-dim) │ │
│ └──────┬──────┘ │
│ │ │
│ ┌─────────────────┐ ┌─────────────────┐ │ │
│ │ 👤 User Query │───────►│ 🔍 Vector Search│◄────────────────┘ │
│ │ "رخصة قيادة" │ └────────┬────────┘ │
│ └─────────────────┘ │ │
│ │ Top 5 matches │
│ ▼ │
│ ┌─────────────────┐ │
│ │ 🤖 LLM Context │ │
│ │ + Query │ │
│ └────────┬────────┘ │
│ │ │
│ ▼ │
│ ┌─────────────────┐ │
│ │ 📤 AI Response │ │
│ └─────────────────┘ │
│ │
└─────────────────────────────────────────────────────────────────────────────┘

````

### 13.2 Knowledge Article Template

Each service in `service_catalog` generates a structured KB article:

```markdown
# [service_name_ar]

## الوصف
[description_ar]

## الشروط
[conditions - bullet list]

## الوثائق المطلوبة
[required_documents - bullet list]

## الرسوم
[fees_text]

## المدة المتوقعة
[duration_text]

## خطوات الإجراء
[workflow - numbered list]

## المرجع القانوني
[legal_reference]

---
القسم: [section_name_ar]
الجهة: [agency_name_ar]
````

### 13.3 Chat Interaction Examples

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                      CHAT EXAMPLES                                           │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                             │
│  ═══════════════════════════════════════════════════════════════════════   │
│  EXAMPLE 1: Service Inquiry                                                 │
│  ═══════════════════════════════════════════════════════════════════════   │
│                                                                             │
│  👤 User: كيف أستخرج رخصة قيادة؟                                            │
│                                                                             │
│  🤖 Bot: مرحباً! للحصول على رخصة قيادة جديدة:                               │
│                                                                             │
│         📋 **الشروط:**                                                      │
│         • بلوغ 18 سنة                                                      │
│         • اجتياز الفحص الطبي                                                │
│         • اجتياز الامتحان العملي                                            │
│                                                                             │
│         📎 **الوثائق المطلوبة:**                                             │
│         • البطاقة الشخصية                                                   │
│         • 4 صور مقاس 4×6                                                   │
│         • شهادة فحص النظر                                                   │
│                                                                             │
│         💰 **الرسوم:** 2,050 ريال يمني                                      │
│         ⏱️ **المدة:** يوم واحد                                              │
│                                                                             │
│         هل تريد أن أفتح لك تذكرة للمتابعة مع فريق المرور؟                    │
│                                                                             │
│         [✅ نعم، افتح تذكرة]    [❌ لا، شكراً]                               │
│                                                                             │
│  ═══════════════════════════════════════════════════════════════════════   │
│  EXAMPLE 2: Ticket Creation from Chat                                       │
│  ═══════════════════════════════════════════════════════════════════════   │
│                                                                             │
│  👤 User: [Clicks "نعم، افتح تذكرة"]                                         │
│                                                                             │
│  🤖 Bot: ممتاز! سأقوم بإنشاء تذكرة لك.                                      │
│                                                                             │
│         ┌───────────────────────────────────────────┐                      │
│         │ 🎫 معاينة التذكرة                          │                      │
│         ├───────────────────────────────────────────┤                      │
│         │ المستفيد: محمد علي                         │                      │
│         │ الخدمة: إصدار رخصة قيادة جديدة              │                      │
│         │ الفريق: فريق المرور                        │                      │
│         │ الأولوية: متوسطة                           │                      │
│         │ SLA: الرد خلال 4 ساعات                     │                      │
│         └───────────────────────────────────────────┘                      │
│                                                                             │
│         [تأكيد وإرسال]    [تعديل]    [إلغاء]                                 │
│                                                                             │
│  👤 User: [Clicks "تأكيد وإرسال"]                                           │
│                                                                             │
│  🤖 Bot: ✅ تم إنشاء التذكرة رقم #1234 بنجاح!                               │
│         سيتواصل معك أحد موظفي فريق المرور قريباً.                           │
│         يمكنك متابعة حالة طلبك من قسم "تذاكري".                             │
│                                                                             │
└─────────────────────────────────────────────────────────────────────────────┘
```

### 13.4 AI System Prompt Enhancement

```javascript
const serviceAwarePrompt = `
أنت مساعد ذكي لخدمة المواطنين في ${tenant.name}.
لديك معرفة شاملة بالخدمات الحكومية التالية:

${serviceList.map((s) => `- ${s.service_name_ar}: ${s.section_name_ar}`).join("\n")}

عند الإجابة على استفسارات الخدمات:
1. قدم الشروط والوثائق المطلوبة بوضوح
2. اذكر الرسوم والمدة المتوقعة
3. اعرض فتح تذكرة إذا كان المستخدم بحاجة لمساعدة
4. استخدم الإيموجي لتحسين القراءة
5. كن مختصراً ومفيداً
`;
```

---

## 14. Manager Dashboard

### 14.1 Dashboard Overview

```
┌─────────────────────────────────────────────────────────────────────────────┐
│  👔 Manager Dashboard - أحمد محمد                   Team: فريق الأحوال المدنية │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                             │
│  ┌─ Quick Stats ────────────────────────────────────────────────────────┐  │
│  │                                                                       │  │
│  │   ┌────────────┐  ┌────────────┐  ┌────────────┐  ┌────────────┐     │  │
│  │   │ 📥 Open    │  │ 🔄 In Work │  │ ⚠️ SLA Risk │  │ ✅ Resolved │     │  │
│  │   │            │  │            │  │            │  │   (Today)  │     │  │
│  │   │     12     │  │      8     │  │      3     │  │     45     │     │  │
│  │   │  ▲ +3 today│  │  ─ same    │  │  ▼ -2     │  │  ▲ +12     │     │  │
│  │   └────────────┘  └────────────┘  └────────────┘  └────────────┘     │  │
│  │                                                                       │  │
│  └───────────────────────────────────────────────────────────────────────┘  │
│                                                                             │
│  ┌─ Pending Approvals (2) ──────────────────────────────────────────────┐  │
│  │                                                                       │  │
│  │  ┌────────┬──────────┬────────────┬─────────────────┬──────────────┐ │  │
│  │  │ Type   │ Ticket   │ Requested  │ Reason           │ Actions      │ │  │
│  │  ├────────┼──────────┼────────────┼─────────────────┼──────────────┤ │  │
│  │  │ 📤 Esc.│ #1236    │ علي سالم   │ خارج اختصاصي    │  [✅] [❌] [👁️]│ │  │
│  │  │ ⏱️ SLA │ #1237    │ فاطمة      │ انتظار وثائق    │  [✅] [❌] [👁️]│ │  │
│  │  └────────┴──────────┴────────────┴─────────────────┴──────────────┘ │  │
│  │                                                                       │  │
│  └───────────────────────────────────────────────────────────────────────┘  │
│                                                                             │
│  ┌─ Agent Performance ──────────────────────────────────────────────────┐  │
│  │                                                                       │  │
│  │  ┌──────────────┬──────────┬──────────┬──────────┬────────┬───────┐  │  │
│  │  │ Agent        │ Active   │ Resolved │ Avg Time │ Rating │ Trend │  │  │
│  │  ├──────────────┼──────────┼──────────┼──────────┼────────┼───────┤  │  │
│  │  │ علي سالم     │    5     │    22    │  2.5h    │ ⭐ 4.5 │  📈   │  │  │
│  │  │ فاطمة أحمد   │    3     │    23    │  1.8h    │ ⭐ 4.8 │  📈   │  │  │
│  │  │ خالد يحيى    │    4     │    18    │  3.1h    │ ⭐ 4.2 │  📉   │  │  │
│  │  └──────────────┴──────────┴──────────┴──────────┴────────┴───────┘  │  │
│  │                                                                       │  │
│  └───────────────────────────────────────────────────────────────────────┘  │
│                                                                             │
│  ┌─ By District ────────────────────────────────────────────────────────┐  │
│  │                                                                       │  │
│  │    المظفر        ████████████████████████░░░░░  45 tickets            │  │
│  │    جبل حبشي       ██████████████████░░░░░░░░░░░  32 tickets            │  │
│  │    المخا          ███████████████░░░░░░░░░░░░░░  28 tickets            │  │
│  │    القاهرة        ███████████░░░░░░░░░░░░░░░░░░  20 tickets            │  │
│  │    الصلو         ████████░░░░░░░░░░░░░░░░░░░░░  15 tickets            │  │
│  │                                                                       │  │
│  └───────────────────────────────────────────────────────────────────────┘  │
│                                                                             │
│  ┌─ Recent SLA Breaches ────────────────────────────────────────────────┐  │
│  │                                                                       │  │
│  │  ⏱️ #1198 │ البطاقة الشخصية │ Breached 2h ago │ Still open │ [View]   │  │
│  │  ⏱️ #1201 │ شهادة ميلاد     │ Breached 1h ago │ Resolved   │ [View]   │  │
│  │                                                                       │  │
│  └───────────────────────────────────────────────────────────────────────┘  │
│                                                                             │
└─────────────────────────────────────────────────────────────────────────────┘
```

### 14.2 Dashboard Data Sources

| Widget            | Data Source                                     | Refresh Rate |
| ----------------- | ----------------------------------------------- | ------------ |
| Quick Stats       | `tickets` aggregate query                       | 30 seconds   |
| Pending Approvals | `escalation_requests`, `sla_extension_requests` | Real-time    |
| Agent Performance | `tickets` + `ratings` join                      | 5 minutes    |
| By District       | `tickets` group by `district_id`                | 1 minute     |
| SLA Breaches      | `tickets` where `sla_breached_at` IS NOT NULL   | Real-time    |

---

## 15. Implementation Phases

### 15.1 Phase Overview

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                      IMPLEMENTATION TIMELINE                                 │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                             │
│  Week 1                          │ Week 2                                   │
│  ────────────────────────────────│──────────────────────────────────────── │
│                                  │                                          │
│  ┌────────────┐ ┌────────────┐  │  ┌────────────────┐ ┌──────────────────┐ │
│  │  Phase 1   │ │  Phase 2   │  │  │   Phase 3      │ │    Phase 4       │ │
│  │  Database  │ │  KB Import │  │  │   Categories   │ │    Admin UI      │ │
│  │  2 days    │ │  2 days    │  │  │   1 day        │ │    3 days        │ │
│  └────────────┘ └────────────┘  │  └────────────────┘ └──────────────────┘ │
│  ████████████   ████████████    │  ██████             ██████████████████   │
│  Mon-Tue       Wed-Thu          │  Sun                Mon-Wed              │
│                                 │                                          │
│                                 │                     ┌──────────────────┐ │
│                                 │                     │    Phase 5       │ │
│                                 │                     │    Testing       │ │
│                                 │                     │    2 days        │ │
│                                 │                     └──────────────────┘ │
│                                 │                      ████████████        │
│                                 │                      Thu-Fri             │
│                                                                             │
│                      Total: 10 days                                         │
│                                                                             │
└─────────────────────────────────────────────────────────────────────────────┘
```

### 15.2 Phase 1: Database & Schema (2 days)

**Goal:** Set up all database tables and functions

| Task                                               | Time | Dependencies    |
| -------------------------------------------------- | ---- | --------------- |
| Create `districts` table                           | 2h   | None            |
| Create `service_catalog` table                     | 2h   | None            |
| Seed Taiz districts (23)                           | 1h   | districts table |
| Add `district_id` to users                         | 1h   | districts table |
| Add `district_id`, `service_catalog_id` to tickets | 2h   | Both tables     |
| Create RPC functions                               | 4h   | All tables      |
| Migration testing                                  | 2h   | All above       |

**Deliverables:**

- [ ] `20260122_civil_services_schema.sql` migration file
- [ ] `districts` table with 23 Taiz districts
- [ ] `service_catalog` table with indexes
- [ ] RPC: `create_service_catalog_entry`, `search_service_catalog`
- [ ] Modified users and tickets tables

### 15.3 Phase 2: Knowledge Base Import (2 days)

**Goal:** Parse seed files and populate KB for RAG

| Task                          | Time | Dependencies    |
| ----------------------------- | ---- | --------------- |
| Parse master seed file        | 3h   | None            |
| Extract 29+ services to JSON  | 2h   | Parsing         |
| Insert into `service_catalog` | 2h   | Phase 1         |
| Generate KB articles          | 3h   | service_catalog |
| Create embeddings             | 4h   | KB articles     |
| Test RAG search               | 2h   | Embeddings      |

**Deliverables:**

- [ ] Script: `parse_seed_reference.ts`
- [ ] JSON: `services_seed_data.json`
- [ ] 29+ KB articles in `knowledge_articles`
- [ ] Embeddings in `knowledge_embeddings`

### 15.4 Phase 3: Categories (1 day)

**Goal:** Auto-create hierarchical ticket categories

| Task                        | Time | Dependencies |
| --------------------------- | ---- | ------------ |
| Create 8 parent categories  | 1h   | None         |
| Create ~29 subcategories    | 2h   | Parents      |
| Link to default teams       | 1h   | Teams exist  |
| Set SLA configs             | 2h   | Categories   |
| Link services to categories | 2h   | Both exist   |

**Deliverables:**

- [ ] 8 parent categories (sections)
- [ ] 29 subcategories (services)
- [ ] All categories linked to teams
- [ ] Default SLAs configured
- [ ] Services linked to categories

### 15.5 Phase 4: Admin UI (3 days)

**Goal:** Build management interfaces

| Task                      | Time | Dependencies |
| ------------------------- | ---- | ------------ |
| Service Catalog list page | 4h   | None         |
| Service add/edit dialog   | 4h   | List page    |
| Districts list page       | 2h   | None         |
| District reorder/toggle   | 2h   | List page    |
| Categories tree view      | 4h   | None         |
| Category detail editor    | 2h   | Tree view    |
| API routes                | 4h   | All UI       |
| Integration testing       | 2h   | All above    |

**Deliverables:**

- [ ] `ServiceCatalogTab` component
- [ ] `DistrictsTab` component
- [ ] `ServiceDialog` component
- [ ] API: `/api/admin/services`, `/api/admin/districts`

### 15.6 Phase 5: Testing & Verification (2 days)

**Goal:** Ensure everything works together

| Task                           | Time | Dependencies   |
| ------------------------------ | ---- | -------------- |
| E2E: Create service            | 2h   | Admin UI       |
| E2E: AI chat with new service  | 2h   | KB import      |
| E2E: Ticket from chat          | 2h   | AI integration |
| E2E: Auto-routing verification | 2h   | Categories     |
| E2E: District filtering        | 2h   | Districts      |
| Performance testing            | 2h   | All            |
| Bug fixes buffer               | 4h   | Testing        |

**Deliverables:**

- [ ] Test: Admin can CRUD services
- [ ] Test: AI responds with service info
- [ ] Test: Ticket routes correctly
- [ ] Test: Manager sees district filter
- [ ] Documentation updates

### 15.7 Success Criteria

| Metric               | Target                    |
| -------------------- | ------------------------- |
| Services imported    | 29+                       |
| Categories created   | 37 (8 parent + 29 sub)    |
| RAG accuracy         | >80% correct answers      |
| Auto-routing success | 100% for known services   |
| Admin UI response    | <500ms for all operations |

---

_Document Version: 2.0 | Last Updated: 2026-01-22 | Author: System Design Team_
