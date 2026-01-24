# Phase 4: Gap Analysis - Missing Implementations

> **Generated:** 2026-01-24  
> **Based on:** Civil_Services_Update_Specification.md  
> **Compared Against:** Phase1, Phase2, Phase3 Implementation Plans  
> **Purpose:** Full migration coverage to new Civil Services system design

---

## Executive Summary

After comparing the master specification (`Civil_Services_Update_Specification.md`) against the three implementation phases, the following items were **NOT COVERED** or were **PARTIALLY COVERED** and require additional implementation.

### Coverage Summary

| Category               | Specified | Implemented | Gap            |
| ---------------------- | --------- | ----------- | -------------- |
| Database Tables        | 2         | 2           | ✅ Complete    |
| Table Modifications    | 3         | 3           | ✅ Complete    |
| New RPC Functions      | 10+       | 10+         | ✅ Complete    |
| Modified RPC Functions | 37+       | ~12         | ⚠️ 25+ Missing |
| Schema Provisioning    | 4         | 0           | ❌ Not Covered |
| Seed Data              | 3 types   | 1 type      | ⚠️ 2 Missing   |
| Admin UI Components    | 20+       | 20+         | ✅ Complete    |
| Customer Portal        | 3         | 0           | ❌ Not Covered |
| Support Portal         | 3         | 0           | ❌ Not Covered |
| AI/RAG Integration     | 2         | 0           | ❌ Not Covered |

---

## 1. CRITICAL: Schema Provisioning Functions

### NOT IMPLEMENTED - Required for New Tenant Creation

These functions control how new tenant schemas are created. Without updating them, **new tenants will NOT have the districts and service_catalog tables**.

#### 1.1 `create_template_schema` (public schema)

**Purpose:** Creates base schema structure for templates and new tenants.

**Required Additions:**

```sql
-- Add districts table creation
EXECUTE format('
    CREATE TABLE %I.districts (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        code VARCHAR(50) UNIQUE NOT NULL,
        name_ar VARCHAR(100) NOT NULL,
        name_en VARCHAR(100),
        parent_district_id UUID REFERENCES %I.districts(id),
        district_type VARCHAR(20) DEFAULT ''district'',
        display_order INTEGER DEFAULT 0,
        is_active BOOLEAN DEFAULT true,
        created_at TIMESTAMPTZ DEFAULT NOW(),
        updated_at TIMESTAMPTZ DEFAULT NOW()
    )', schema_name, schema_name);

-- Add service_catalog table creation
EXECUTE format('
    CREATE TABLE %I.service_catalog (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        section_code VARCHAR(20) NOT NULL,
        section_name_ar VARCHAR(100) NOT NULL,
        agency_name_ar VARCHAR(200),
        service_name_ar VARCHAR(200) NOT NULL,
        description_ar TEXT,
        conditions JSONB DEFAULT ''[]''::jsonb,
        required_documents JSONB DEFAULT ''[]''::jsonb,
        fees_text VARCHAR(100),
        fees_amount INTEGER,
        duration_text VARCHAR(100),
        duration_hours INTEGER,
        workflow JSONB DEFAULT ''[]''::jsonb,
        category_id UUID REFERENCES %I.ticket_categories(id),
        knowledge_article_id UUID REFERENCES %I.knowledge_articles(id),
        legal_reference TEXT,
        display_order INTEGER DEFAULT 0,
        is_active BOOLEAN DEFAULT true,
        created_at TIMESTAMPTZ DEFAULT NOW(),
        updated_at TIMESTAMPTZ DEFAULT NOW()
    )', schema_name, schema_name, schema_name);

-- Add column to users table
EXECUTE format('
    ALTER TABLE %I.users ADD COLUMN district_id UUID REFERENCES %I.districts(id)
', schema_name, schema_name);

-- Add columns to tickets table
EXECUTE format('
    ALTER TABLE %I.tickets
    ADD COLUMN district_id UUID REFERENCES %I.districts(id),
    ADD COLUMN service_catalog_id UUID REFERENCES %I.service_catalog(id)
', schema_name, schema_name, schema_name);

-- Add SLA columns to ticket_categories
EXECUTE format('
    ALTER TABLE %I.ticket_categories
    ADD COLUMN sla_response_hours INTEGER,
    ADD COLUMN sla_resolution_hours INTEGER,
    ADD COLUMN icon VARCHAR(50),
    ADD COLUMN section_code VARCHAR(20)
', schema_name);
```

#### 1.2 `clone_schema` (public schema)

**Current Default:** `data_tables DEFAULT ARRAY['ticket_priorities', 'ticket_categories']`

**Required Change:**

```sql
data_tables text[] DEFAULT ARRAY['ticket_priorities', 'ticket_categories', 'districts']
```

#### 1.3 `sync_template_to_current_schema` (public schema)

**Purpose:** Syncs schema changes to existing tenant schemas.

**Required Addition:** Migration logic to add missing tables/columns to existing tenants.

#### 1.4 `validate_tenant_provisioning` (public schema)

**Required Change:** Add validation for new tables (districts, service_catalog).

---

## 2. HIGH: Missing RPC Function Modifications

### 2.1 Ticket Listing Functions - Add District/Service JOINs

| Function                   | Current State       | Required Change                                        |
| -------------------------- | ------------------- | ------------------------------------------------------ |
| `list_tickets`             | No district/service | Add LEFT JOINs, return `district_name`, `service_name` |
| `list_agent_tickets`       | No district/service | Add LEFT JOINs                                         |
| `get_ticket`               | No district/service | Include district/service objects in response           |
| `get_queue_tickets`        | No district filter  | Add district filter parameter                          |
| `get_customer_all_tickets` | No district/service | Include in response                                    |

**Example Enhancement for `list_tickets`:**

```sql
-- Add to RETURNS TABLE:
district_id uuid,
district_name character varying,
service_catalog_id uuid,
service_name character varying,

-- Add to SELECT:
t.district_id,
d.name_ar as district_name,
t.service_catalog_id,
sc.service_name_ar as service_name,

-- Add JOINs:
LEFT JOIN %I.districts d ON t.district_id = d.id
LEFT JOIN %I.service_catalog sc ON t.service_catalog_id = sc.id
```

### 2.2 User Listing Functions - Add District JOINs

| Function                 | Current State | Required Change                       |
| ------------------------ | ------------- | ------------------------------------- |
| `list_tenant_users`      | No district   | Add LEFT JOIN, return `district_name` |
| `get_user_by_id`         | No district   | Include district info                 |
| `get_user_with_team`     | No district   | Include `district_name`               |
| `get_users_with_details` | No district   | Join districts table                  |
| `get_tenant_user`        | No district   | Include district assignment           |

### 2.3 Category Listing Functions - Add SLA Fields

| Function                 | Current State | Required Change                                                          |
| ------------------------ | ------------- | ------------------------------------------------------------------------ |
| `list_ticket_categories` | Missing SLA   | Add `sla_response_hours`, `sla_resolution_hours`, `icon`, `section_code` |

### 2.4 SLA Calculation Functions

| Function                    | Current State     | Required Change                                         |
| --------------------------- | ----------------- | ------------------------------------------------------- |
| `reset_sla_on_reassignment` | Priority SLA only | Check category SLA first                                |
| `calculate_sla_deadline`    | Priority SLA only | Add `p_category_id` parameter, check category SLA first |

### 2.5 Ticket Creation - Customer Portal

| Function                   | Current State | Required Change                                  |
| -------------------------- | ------------- | ------------------------------------------------ |
| `create_ticket` (customer) | No district   | Add `p_district_id`, auto-inherit from requester |

---

## 3. MEDIUM: Seed Data Missing

### 3.1 Parent Categories (8 Sections) - NOT SEEDED

The spec defines 8 parent categories that should be seeded:

```sql
INSERT INTO tenant_taiz.ticket_categories (name, description, icon, section_code, is_active) VALUES
('الحكم المحلي', 'خدمات الحكم المحلي والشكاوى والتراخيص', '🏛️', 'local_gov', true),
('الأحوال المدنية', 'البطاقات والشهادات والوثائق المدنية', '🪪', 'civil_id', true),
('الجوازات والهجرة', 'جوازات السفر وخدمات الهجرة', '🛂', 'passport', true),
('المرور والنقل', 'رخص القيادة وتسجيل المركبات', '🚗', 'traffic', true),
('الضرائب والجمارك', 'الخدمات الضريبية والجمركية', '💰', 'tax', true),
('الخدمات العامة', 'الكهرباء والمياه والاتصالات', '⚡', 'utilities', true),
('الخدمات الاجتماعية', 'التعليم والصحة والجمعيات', '🏥', 'social', true),
('السجل التجاري', 'تسجيل الشركات والمنشآت التجارية', '🏢', 'commercial', true);
```

### 3.2 Subcategories (29) - NOT SEEDED

The spec defines 29 subcategories with team assignments and SLA settings.

### 3.3 Service Catalog Entries (29+) - NOT SEEDED

The spec includes 29+ civil service entries with:

- Section classification
- Conditions & required documents
- Fees & duration
- Workflow steps
- Category linkage

**Note:** `seed_service_catalog.sql` exists but may need verification.

---

## 4. LOW: Customer Portal Updates

### NOT IMPLEMENTED - For Future Phase

| Component         | Change Required                  |
| ----------------- | -------------------------------- |
| Registration Form | Add district dropdown selection  |
| Ticket Creation   | Add service selection (optional) |
| Profile Page      | Display/edit district            |

**Files to Create/Modify:**

- Customer registration component
- Customer ticket creation form
- Customer profile component

---

## 5. LOW: Support Portal Updates

### NOT IMPLEMENTED - For Future Phase

| Component         | Change Required            |
| ----------------- | -------------------------- |
| Ticket Detail     | Show linked service info   |
| Ticket List       | Add district filter column |
| Manager Dashboard | Add "By District" widget   |

**Files to Modify:**

- Agent ticket detail view
- Agent ticket list
- Manager dashboard components

---

## 6. LOW: Dashboard & Analytics Functions

### Optional Enhancements for Civil Services Reporting

| Function                        | Enhancement                       |
| ------------------------------- | --------------------------------- |
| `get_manager_dashboard_stats`   | Add `tickets_by_district` count   |
| `get_ticket_trends`             | Add optional `district_id` filter |
| `get_ticket_stats_comparison`   | Add district breakdown            |
| `get_queue_stats`               | Add district filter parameter     |
| `get_enhanced_team_performance` | Include district distribution     |

---

## 7. LOW: AI/RAG Integration

### NOT IMPLEMENTED - For Future Phase

| Function                          | Enhancement                  |
| --------------------------------- | ---------------------------- |
| `get_categories_for_ai_context`   | Include service catalog data |
| `format_categories_for_ai_prompt` | Add section_code, SLA info   |

**Purpose:** Enable AI chat to answer questions about civil services based on service catalog data.

---

## 8. PARTIAL: Districts Table Schema

### Missing Columns (Optional Features)

The spec includes hierarchical district support that was partially implemented:

| Column               | Specified | Implemented | Notes                                  |
| -------------------- | --------- | ----------- | -------------------------------------- |
| `id`                 | ✓         | ✓           | -                                      |
| `code`               | ✓         | ✓           | -                                      |
| `name_ar`            | ✓         | ✓           | -                                      |
| `name_en`            | ✓         | ✓           | -                                      |
| `parent_district_id` | ✓         | ✓           | Self-reference for hierarchy           |
| `district_type`      | ✓         | ✓           | 'governorate'/'district'/'subdistrict' |
| `display_order`      | ✓         | ✓           | -                                      |
| `is_active`          | ✓         | ✓           | -                                      |
| `created_at`         | ✓         | ✓           | -                                      |
| `updated_at`         | ✓         | ✓           | Added in implementation                |

**UI Gap:** The frontend does not currently display or manage the district hierarchy (parent-child relationships).

---

## 9. PARTIAL: Service Catalog Table Schema

### Missing Columns (Verify Implementation)

| Column            | Specified | Status   | Notes                |
| ----------------- | --------- | -------- | -------------------- |
| `section_name_en` | ✓         | ⚠️ Check | English section name |
| `service_name_en` | ✓         | ⚠️ Check | English service name |
| `description_en`  | ✓         | ⚠️ Check | English description  |

**Note:** The spec focuses on Arabic, but English translations may be needed for multilingual support.

---

## Implementation Priority

### Phase 4A: Critical (Must Fix)

1. **Schema Provisioning Functions** - Without this, new tenants won't work
   - `create_template_schema`
   - `clone_schema`
   - `sync_template_to_current_schema`

### Phase 4B: High Priority

2. **Ticket Listing Functions** - Affects agent/manager workflows

   - `list_tickets`
   - `list_agent_tickets`
   - `get_ticket`
   - `get_queue_tickets`

3. **Seed Data** - Required for functional demo
   - Parent categories (8)
   - Subcategories (29)
   - Service catalog entries (29+)

### Phase 4C: Medium Priority

4. **User Listing Functions**

   - `list_tenant_users`
   - `get_user_by_id`

5. **SLA Functions**
   - `reset_sla_on_reassignment`
   - `calculate_sla_deadline`

### Phase 4D: Low Priority (Future)

6. Customer Portal updates
7. Support Portal updates
8. Dashboard analytics enhancements
9. AI/RAG integration

---

## Estimated Effort

| Phase | Items                         | Duration |
| ----- | ----------------------------- | -------- |
| 4A    | Schema provisioning           | 0.5 day  |
| 4B    | Ticket/User listing functions | 1 day    |
| 4B    | Seed data                     | 0.5 day  |
| 4C    | SLA functions                 | 0.5 day  |
| 4D    | Portal updates                | 2-3 days |
| 4D    | Analytics                     | 1 day    |
| 4D    | AI/RAG                        | 1-2 days |

**Total for Critical + High:** ~2 days  
**Total for Complete Coverage:** ~7-8 days

---

## Files Summary

### Functions to Modify (Public Schema)

| Function                          | Priority |
| --------------------------------- | -------- |
| `create_template_schema`          | Critical |
| `clone_schema`                    | Critical |
| `sync_template_to_current_schema` | Critical |
| `validate_tenant_provisioning`    | Critical |
| `list_tickets`                    | High     |
| `list_agent_tickets`              | High     |
| `get_ticket`                      | High     |
| `get_queue_tickets`               | High     |
| `get_customer_all_tickets`        | High     |
| `list_tenant_users`               | Medium   |
| `get_user_by_id`                  | Medium   |
| `get_user_with_team`              | Medium   |
| `list_ticket_categories`          | Medium   |
| `reset_sla_on_reassignment`       | Medium   |
| `calculate_sla_deadline`          | Medium   |
| `create_ticket` (customer)        | Medium   |
| `get_manager_dashboard_stats`     | Low      |
| `get_ticket_trends`               | Low      |
| `get_categories_for_ai_context`   | Low      |

### SQL Scripts to Create

| Script                           | Purpose                             |
| -------------------------------- | ----------------------------------- |
| `seed_parent_categories.sql`     | Seed 8 parent categories            |
| `seed_subcategories.sql`         | Seed 29 subcategories               |
| `seed_service_catalog.sql`       | Seed 29+ services (verify existing) |
| `update_schema_provisioning.sql` | Update template/clone functions     |

---

_Document Version: 1.0 | Generated: 2026-01-24_
