# Phase 4: Gap Analysis - Missing Implementations

> **Generated:** 2026-01-24  
> **Updated:** 2026-01-25 (Verified Against Codebase)  
> **Based on:** Civil_Services_Update_Specification.md + Civil_Services_System_Design.md  
> **Compared Against:** Phase1, Phase2, Phase3 Implementation Plans + Actual Codebase  
> **Purpose:** Full migration coverage to new Civil Services system design

### Verification Status (Codebase Check)

| Item                                             | Status     | Evidence                                               |
| ------------------------------------------------ | ---------- | ------------------------------------------------------ |
| `districts` table (tenant_taiz)                  | ✅ EXISTS  | Referenced in `reset_tenant_taiz.sql`                  |
| `service_catalog` table (tenant_taiz)            | ✅ EXISTS  | Referenced in `reset_tenant_taiz.sql`                  |
| Admin District RPC functions                     | ✅ EXISTS  | Called in `/api/admin/tenants/[id]/districts/route.ts` |
| Admin Service RPC functions                      | ✅ EXISTS  | Called in `/api/admin/tenants/[id]/services/route.ts`  |
| `list_tickets` function                          | ✅ EXISTS  | Used across 8+ API routes                              |
| TypeScript interfaces (district/service fields)  | ✅ EXISTS  | In `apps/admin/lib/types/tenant.ts`                    |
| `pending_escalation_requests` table              | ✅ EXISTS  | Referenced in `reset_tenant_taiz.sql`                  |
| `sla_extension_requests` table                   | ✅ EXISTS  | Referenced in `reset_tenant_taiz.sql`                  |
| Schema template (tenant_nojomarwa) has districts | ❌ MISSING | `AI_SCHEMA_REFERENCE.sql` has no districts table       |
| `list_tickets` returns district_name             | ❌ MISSING | Function needs modification                            |

---

## Executive Summary

After comparing the master specification (`Civil_Services_Update_Specification.md`) against the three implementation phases, the following items were **NOT COVERED** or were **PARTIALLY COVERED** and require additional implementation.

### What IS Covered in Phase 1-3

| Category                 | Items                                                                    | Phase   |
| ------------------------ | ------------------------------------------------------------------------ | ------- |
| Database Tables          | `districts`, `service_catalog`                                           | Phase 1 |
| Table Modifications      | `users`, `tickets`, `ticket_categories` (new columns)                    | Phase 1 |
| District RPC Functions   | `get_districts`, `create_district`, `update_district`, `delete_district` | Phase 1 |
| Service Catalog RPC      | `create/search/get/update/delete_service_catalog_entry`                  | Phase 1 |
| Admin Category Functions | `admin_create/update_tenant_category` (SLA fields)                       | Phase 2 |
| Admin User Functions     | `admin_create/update_tenant_user` (district_id)                          | Phase 2 |
| Admin Ticket Functions   | `admin_create/update_tenant_ticket` (district/service)                   | Phase 2 |
| SLA Trigger              | `set_ticket_sla_deadline` (category SLA priority)                        | Phase 2 |
| Admin District RPC       | `admin_get/create/update/delete_tenant_district(s)`                      | Phase 2 |
| Admin Service RPC        | `admin_get/create/update/delete_tenant_service(s)`                       | Phase 2 |
| KB Article Generation    | `generate_service_kb_article` function                                   | Phase 2 |
| API Routes (New)         | Districts + Services (4 new route files)                                 | Phase 2 |
| API Routes (Modified)    | Categories, Users, Tickets (6 files with new fields)                     | Phase 2 |
| Frontend Components      | 8 new + 12 modified components                                           | Phase 3 |
| TypeScript Interfaces    | TenantTicket, TenantUser, TenantCategory updates                         | Phase 3 |
| Districts Seed Data      | 23 Taiz districts                                                        | Phase 1 |

### Coverage Summary (Gaps)

| Category                      | Specified | Implemented | Gap             |
| ----------------------------- | --------- | ----------- | --------------- |
| Database Tables (tenant_taiz) | 2         | 2           | ✅ VERIFIED     |
| Table Modifications           | 3         | 3           | ✅ Complete     |
| New Admin RPC Functions       | 12        | 12          | ✅ VERIFIED     |
| Modified Admin RPC Functions  | 6         | 6           | ✅ Complete     |
| Schema Provisioning Functions | 4         | 0           | ❌ CRITICAL     |
| Ticket Listing Functions      | 5         | 5 exist     | ✅ Script Ready |
| User Listing Functions        | 5         | 5 exist     | ✅ Script Ready |
| Category Listing Functions    | 1         | 1 exists    | ✅ Script Ready |
| SLA Helper Functions          | 3         | 3           | ✅ Script Ready |
| Tenant Update Functions       | 3         | 3           | ✅ Script Ready |
| Seed Data (Categories)        | 37        | 37          | ✅ Complete     |
| Seed Data (Services)          | 29+       | 29+         | ✅ Complete     |
| Admin UI Components           | 20        | 20          | ✅ VERIFIED     |
| Customer Portal               | 3         | 3           | ✅ Implemented  |
| Support Portal                | 3         | 3           | ✅ Implemented  |
| Dashboard Functions           | 5         | 5           | ✅ Script Ready |
| AI/RAG Functions              | 2         | 0           | ⏳ Optional     |
| Teams Seed Data               | 5         | 5           | ✅ Complete     |
| Database Indexes              | 7         | 7           | ✅ Script Ready |
| Auto-Routing Logic            | 4 steps   | 4           | ✅ Script Ready |
| Category Auto-Creation Script | 1         | 1           | ✅ Script Ready |
| Approval Workflow Tables      | 2         | 2           | ✅ VERIFIED     |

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

## 2. HIGH: RPC Function Modifications Required

> **Status:** ✅ Migration script created: `supabase/migrations/phase4_update_ticket_listing_functions.sql`

### 2.1 Ticket Listing Functions - Add District/Service JOINs

| Function                   | Exists? | Migration Ready | Changes Made                                                    |
| -------------------------- | ------- | --------------- | --------------------------------------------------------------- |
| `list_tickets`             | ✅ Yes  | ✅ Created      | Added district filter + `district_name`, `service_name` columns |
| `list_agent_tickets`       | ✅ Yes  | ✅ Created      | Added `district`, `service` JSON objects                        |
| `get_ticket`               | ✅ Yes  | ✅ Created      | Added `district`, `service` JSON objects with full details      |
| `get_queue_tickets`        | ✅ Yes  | ✅ Created      | Added `p_district_id` filter + `district`, `service` objects    |
| `get_customer_all_tickets` | ✅ Yes  | ✅ Created      | Added `district`, `service` JSON objects                        |

**To Apply:** Run `supabase/migrations/phase4_update_ticket_listing_functions.sql` in the database.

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

> **Status:** ✅ Migration script created: `supabase/migrations/phase4_update_user_listing_functions.sql`

| Function                 | Migration Ready | Changes Made                                                        |
| ------------------------ | --------------- | ------------------------------------------------------------------- |
| `list_tenant_users`      | ✅ Created      | Added `district_id` filter + `district_id`, `district_name` columns |
| `get_user_by_id`         | ✅ Created      | Added `district_id`, `district_name`, `district` JSON object        |
| `get_user_with_team`     | ✅ Created      | Added `district_id`, `district_name`, `district` JSON object        |
| `get_users_with_details` | ✅ Created      | Added `district_id`, `district_name` (tenant schema function)       |
| `get_tenant_user`        | ✅ Created      | Added `district` object + `district_tickets` statistic              |

**To Apply:** Run `supabase/migrations/phase4_update_user_listing_functions.sql` in the database.

### 2.3 Category Listing Functions - Add SLA Fields

> **Status:** ✅ Migration script created: `supabase/migrations/phase4_update_category_sla_functions.sql`

| Function                 | Migration Ready | Changes Made                                                                                                     |
| ------------------------ | --------------- | ---------------------------------------------------------------------------------------------------------------- |
| `list_ticket_categories` | ✅ Created      | Added `sla_response_hours`, `sla_resolution_hours`, `icon`, `section_code`, `effective_*_hours`, `service_count` |

**To Apply:** Run `supabase/migrations/phase4_update_category_sla_functions.sql` in the database.

### 2.4 SLA Calculation Functions

> **Status:** ✅ Migration script created: `supabase/migrations/phase4_update_category_sla_functions.sql`

| Function                    | Migration Ready | Changes Made                                                   |
| --------------------------- | --------------- | -------------------------------------------------------------- |
| `reset_sla_on_reassignment` | ✅ Created      | Category SLA now takes precedence over priority SLA            |
| `calculate_sla_deadline`    | ✅ Created      | Added `p_category_id`, `p_priority_id`, `p_team_id` parameters |
| `get_effective_sla` (NEW)   | ✅ Created      | Helper function returns effective SLA hours and source         |

**SLA Priority Order (after update):**

1. Category SLA (if set) - Civil Services specific
2. Priority SLA (if set) - Standard ticket priority
3. Default (4h response, 24h resolution)

### 2.5 Ticket/User Update Functions - Tenant Schema

> **Status:** ✅ Migration script created: `supabase/migrations/phase4_update_ticket_user_mutations.sql`

| Function             | Migration Ready | Changes Made                                                       |
| -------------------- | --------------- | ------------------------------------------------------------------ |
| `update_ticket`      | ✅ Created      | Added `district_id`, `service_catalog_id` to SET + audit log       |
| `update_tenant_user` | ✅ Created      | Added `district_id` to allowed update fields + audit log           |
| `create_ticket`      | ✅ Created      | Added district/service params, auto-inherit district, category SLA |

**Key Features in `create_ticket`:**

- Auto-inherit `district_id` from requester if not provided
- Auto-set `category_id` from service catalog if `service_catalog_id` provided
- Category SLA takes precedence over priority SLA
- Returns `sla_source` ('category' or 'priority') in response

**To Apply:** Run `supabase/migrations/phase4_update_ticket_user_mutations.sql` in the database.

---

## 3. ~~HIGH~~ Seed Data - COMPLETE ✅

> **Status:** ✅ All seed data has been created and applied.

### 3.1 Parent Categories (8 Sections) - ✅ SEEDED

All 8 parent categories with section codes are now seeded:

- الحكم المحلي (`local_gov`)
- الأحوال المدنية (`civil_id`)
- الجوازات والهجرة (`passport`)
- المرور والنقل (`traffic`)
- الضرائب والجمارك (`tax`)
- الخدمات العامة (`utilities`)
- الخدمات الاجتماعية (`social`)
- السجل التجاري (`commercial`)

### 3.2 Subcategories (29) - ✅ SEEDED

All 29 subcategories with team assignments and SLA settings are seeded.

### 3.3 Service Catalog Entries (29+) - ✅ SEEDED

Service catalog entries seeded via `seed_service_catalog.sql` with:

- Section classification
- Conditions & required documents
- Fees & duration
- Workflow steps
- Category linkage

---

## 4. ~~LOW~~ Customer Portal Updates - IMPLEMENTED ✅

> **Status:** ✅ All customer portal updates have been implemented.

| Component         | Status         | Changes Made                                            |
| ----------------- | -------------- | ------------------------------------------------------- |
| Ticket Creation   | ✅ Implemented | Added `CustomerServiceSelect` for optional service link |
| Profile Page      | ✅ Implemented | Added `CustomerDistrictSelect` for district editing     |
| Registration Form | ⏳ Optional    | District can be set later in profile                    |

**Files Created/Modified:**

- `app/api/customer/districts/route.ts` - API for customer districts
- `app/api/customer/services/route.ts` - API for customer services
- `app/api/customer/profile/route.ts` - API with district support
- `components/customer/district-select.tsx` - Customer district dropdown
- `components/customer/service-select.tsx` - Customer service dropdown
- `app/(customer)/my-tickets/new/page.tsx` - Added service selection
- `app/(customer)/my-profile/page.tsx` - Added district editing

---

## 5. ~~LOW~~ Support Portal Updates - IMPLEMENTED ✅

> **Status:** ✅ Support portal components created.

| Component          | Status     | Changes Made                                |
| ------------------ | ---------- | ------------------------------------------- |
| District Filter    | ✅ Created | `DistrictFilter` component for ticket lists |
| By District Widget | ✅ Created | `TicketsByDistrict` dashboard widget        |
| Districts API      | ✅ Created | Support portal districts endpoint           |

**Files Created:**

- `app/api/support/districts/route.ts` - Support portal districts API
- `components/shared/district-filter.tsx` - Reusable district filter
- `components/dashboard/tickets-by-district.tsx` - Dashboard widget

**Integration Required:**

To fully integrate, add the following to manager dashboard and ticket lists:

```tsx
// In manager-tickets/page.tsx or agent-tickets/page.tsx
import { DistrictFilter } from "@/components/shared/district-filter";

// Add to filters:
<DistrictFilter value={selectedDistrict} onValueChange={setSelectedDistrict} />;

// In manager dashboard
import { TicketsByDistrict } from "@/components/dashboard/tickets-by-district";

// Add to dashboard:
<TicketsByDistrict
  onDistrictClick={(id) => router.push(`/tickets?district=${id}`)}
/>;
```

---

## 6. LOW: Dashboard & Analytics Functions

> **Status:** ✅ Migration script created: `supabase/migrations/phase4_update_dashboard_functions.sql`

| Function                        | Migration Ready | Changes Made                                              |
| ------------------------------- | --------------- | --------------------------------------------------------- |
| `get_manager_dashboard_stats`   | ✅ Created      | Added `tickets_by_district`, `tickets_by_section` arrays  |
| `get_ticket_trends`             | ✅ Created      | Added `p_district_id` optional filter parameter           |
| `get_ticket_stats_comparison`   | ✅ Created      | Added `p_district_id` filter + `district_breakdown` array |
| `get_queue_stats`               | ✅ Created      | Added `p_district_id` filter + `by_district` breakdown    |
| `get_enhanced_team_performance` | ✅ Created      | Added agent district info + `district_distribution`       |

**To Apply:** Run `supabase/migrations/phase4_update_dashboard_functions.sql` in the database.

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

## 10. Additional Items from System Design Document

### 10.1 Teams Seed Data - NOT SEEDED

The design document (Section 5.2) specifies 5 teams for Taiz with service assignments:

| Team Name            | Services Handled                             | Agents |
| -------------------- | -------------------------------------------- | ------ |
| فريق الأحوال المدنية | البطاقة الشخصية، شهادة الميلاد، شهادة الوفاة | 2      |
| فريق المرور          | رخصة قيادة، ترقيم مركبة                      | 1      |
| فريق الشكاوى         | شكوى، تظلم، استفسار                          | 2      |
| فريق الخدمات البلدية | رخصة بناء، رخصة مهنة                         | 1      |
| فريق الضرائب         | البطاقة الضريبية، الإقرار الضريبي            | 1      |

### 10.2 Performance Indexes - IMPLEMENTED

> **Status:** Migration script created: `supabase/migrations/phase4_indexes_and_category_sync.sql`

| Index                             | Table           | Status                               |
| --------------------------------- | --------------- | ------------------------------------ |
| `idx_districts_active`            | districts       | Created                              |
| `idx_districts_code`              | districts       | Created                              |
| `idx_service_catalog_section`     | service_catalog | Created                              |
| `idx_service_catalog_category`    | service_catalog | Created                              |
| `idx_service_catalog_active`      | service_catalog | Created                              |
| `idx_service_catalog_name_search` | service_catalog | Created (GIN for Arabic text search) |
| `idx_users_district`              | users           | Created                              |
| `idx_tickets_district`            | tickets         | Created                              |
| `idx_tickets_service`             | tickets         | Created                              |

**To Apply:** Run `supabase/migrations/phase4_indexes_and_category_sync.sql`

### 10.3 Auto-Routing/Service Detection - IMPLEMENTED

> **Status:** Migration script created: `supabase/migrations/phase4_auto_routing_functions.sql`

The design (Section 9) describes a 4-step routing pipeline:

| Step | Function                   | Status     | Description                                            |
| ---- | -------------------------- | ---------- | ------------------------------------------------------ |
| 1    | `detect_service_from_text` | ✅ Created | Match ticket text to `service_catalog.service_name_ar` |
| 2    | `auto_route_ticket`        | ✅ Created | Use `service_catalog.category_id`                      |
| 3    | `auto_route_ticket`        | ✅ Created | Use `ticket_categories.default_team_id`                |
| 4    | `get_next_available_agent` | ✅ Created | Round-robin or least-busy assignment                   |

**Additional Functions Created:**

| Function                        | Purpose                                     |
| ------------------------------- | ------------------------------------------- |
| `preview_ticket_routing`        | Preview routing without applying (for UI)   |
| `trigger_auto_route_new_ticket` | Optional trigger for auto-routing on INSERT |

**Fallback Logic Implemented:**

- ✅ Service not matched → Use "General Inquiry" category
- ✅ No team configured → Assign to default team
- ✅ All agents offline → Leave unassigned (no agent returned)
- ✅ Customer has no district → Inherit from requester profile

**To Apply:** Run `supabase/migrations/phase4_auto_routing_functions.sql` in the database.

**Usage Examples:**

```sql
-- Test service detection:
SELECT * FROM detect_service_from_text('tenant_taiz', 'أريد استخراج رخصة قيادة', NULL, 0.3);

-- Preview routing (without applying):
SELECT * FROM preview_ticket_routing('tenant_taiz', 'مشكلة في رخصة القيادة');

-- Apply routing to existing ticket:
SELECT * FROM auto_route_ticket('tenant_taiz', '<ticket-uuid>', 'استفسار عن شهادة الميلاد');
```

### 10.4 Category Auto-Creation Script - IMPLEMENTED ✅

> **Status:** ✅ Function created: `sync_categories_from_services()` in `phase4_indexes_and_category_sync.sql`

**Function Features:**

- Creates parent categories from `service_catalog.section_name_ar`
- Creates child categories from `service_catalog.service_name_ar`
- Auto-links categories to services (`service_catalog.category_id`)
- Matches teams by section name
- Supports dry-run mode for preview

**Usage:**

```sql
-- Preview changes (dry run):
SELECT * FROM sync_categories_from_services('tenant_taiz', true);

-- Apply changes:
SELECT * FROM sync_categories_from_services('tenant_taiz', false);
```

**Also Included:**

- Adds missing SLA columns to `ticket_categories` if not present
  - `sla_response_hours`
  - `sla_resolution_hours`
  - `icon`
  - `section_code`

### 10.5 SLA Business Hours Configuration - NOT VERIFIED

Section 12.4 specifies:

- **Business Hours:** Sun-Thu 08:00-16:00 (Yemen timezone)
- **Timer pauses:** Outside business hours, Fridays/Saturdays, when status = on_hold

### 10.6 AI Service-Aware Prompt - NOT IMPLEMENTED

Section 13.4 shows an enhanced system prompt that includes service list context for the AI chatbot.

### 10.7 Approval Workflow Tables - NOT VERIFIED

Section 14.2 references tables that may not exist:

- `escalation_requests`
- `sla_extension_requests`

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

### Functions to Modify (Public/Tenant Schema)

| Function                          | Priority | Schema |
| --------------------------------- | -------- | ------ |
| `create_template_schema`          | Critical | public |
| `clone_schema`                    | Critical | public |
| `sync_template_to_current_schema` | Critical | public |
| `validate_tenant_provisioning`    | Critical | public |
| `list_tickets`                    | High     | tenant |
| `list_agent_tickets`              | High     | tenant |
| `get_ticket`                      | High     | tenant |
| `get_queue_tickets`               | High     | tenant |
| `get_customer_all_tickets`        | High     | tenant |
| `list_tenant_users`               | Medium   | tenant |
| `get_user_by_id`                  | Medium   | tenant |
| `get_user_with_team`              | Medium   | tenant |
| `list_ticket_categories`          | Medium   | tenant |
| `reset_sla_on_reassignment`       | Medium   | tenant |
| `calculate_sla_deadline`          | Medium   | public |
| `create_ticket`                   | Medium   | tenant |
| `update_ticket`                   | Medium   | tenant |
| `update_tenant_user`              | Medium   | tenant |
| `get_manager_dashboard_stats`     | Low      | tenant |
| `get_ticket_trends`               | Low      | tenant |
| `get_categories_for_ai_context`   | Low      | tenant |

### SQL Scripts to Create

| Script                           | Purpose                              |
| -------------------------------- | ------------------------------------ |
| `seed_parent_categories.sql`     | Seed 8 parent categories             |
| `seed_subcategories.sql`         | Seed 29 subcategories                |
| `seed_service_catalog.sql`       | Seed 29+ services (verify existing)  |
| `seed_teams.sql`                 | Seed 5 teams with service mappings   |
| `update_schema_provisioning.sql` | Update template/clone functions      |
| `create_indexes.sql`             | Create 7 recommended indexes         |
| `category_auto_create.sql`       | Auto-create categories from services |

### Verification Checklist

- [ ] Teams seed data exists for tenant_taiz
- [ ] Database indexes exist on districts, service_catalog, users, tickets
- [ ] `escalation_requests` table exists
- [ ] `sla_extension_requests` table exists
- [ ] Business hours configuration is set (Sun-Thu 08:00-16:00)

---

_Document Version: 1.4 (Verified) | Generated: 2026-01-24 | Verified: 2026-01-25 | Sources: Spec + Design + Codebase | Remaining Gaps: ~15 items_
