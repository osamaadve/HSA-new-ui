# Templates Feature Implementation - Task Tracker

## Overview

Add a Templates Management feature to allow creating industry-specific templates (Hospitals, Hotels, Software Companies, etc.) with pre-populated seed data. When creating tenants, users can select a template to copy.

---

## Phase 1: Database Schema & Migrations

### 1.1 Create `tenant_templates` Table Migration

**Status:** ⏳ Pending  
**Priority:** High  
**File:** `supabase/migrations/20241202000000_tenant_templates.sql`

**Tasks:**

- [ ] Create `tenant_templates` table with fields:
  - `id` (UUID, PK)
  - `name` (VARCHAR) - Display name (e.g., "Hospital Template")
  - `slug` (VARCHAR, UNIQUE) - URL-safe identifier (e.g., "hospital")
  - `schema_name` (VARCHAR, UNIQUE) - Actual schema name (e.g., "template_hospital")
  - `description` (TEXT) - Template description
  - `industry` (VARCHAR) - Industry category
  - `icon` (VARCHAR) - Icon identifier for UI
  - `is_default` (BOOLEAN) - Mark one as default template
  - `is_active` (BOOLEAN) - Enable/disable templates
  - `seed_data_tables` (TEXT[]) - Tables to copy data from
  - `metadata` (JSONB) - Additional configuration
  - `created_at`, `updated_at` (TIMESTAMPTZ)
- [ ] Add indexes for common queries
- [ ] Insert default template record pointing to existing `template` schema

---

### 1.2 Create Industry Template Schemas

**Status:** ⏳ Pending  
**Priority:** High  
**Files:**

- `supabase/migrations/20241202000001_template_hospital.sql`
- `supabase/migrations/20241202000002_template_hotel.sql`
- `supabase/migrations/20241202000003_template_software.sql`

**Tasks:**

- [ ] Create `template_hospital` schema with:
  - Same table structure as `template`
  - Hospital-specific seed data:
    - Teams: Emergency, Outpatient, Inpatient, Administration
    - Ticket Categories: Patient Care, Equipment, Scheduling, Billing, Pharmacy
    - Ticket Priorities: Critical (1hr), Urgent (2hr), Standard (8hr), Low (24hr)
    - Sample tickets with medical terminology
- [ ] Create `template_hotel` schema with:
  - Hotel-specific seed data:
    - Teams: Front Desk, Housekeeping, Maintenance, Concierge
    - Ticket Categories: Reservations, Room Service, Maintenance, Guest Complaints
    - Sample tickets with hospitality scenarios
- [ ] Create `template_software` schema with:
  - Software company seed data:
    - Teams: Engineering, QA, DevOps, Customer Success
    - Ticket Categories: Bug Reports, Feature Requests, Documentation, Security
    - Sample tickets with software development scenarios

---

### 1.3 Update Clone Schema Function

**Status:** ⏳ Pending  
**Priority:** High  
**File:** `supabase/migrations/20241202000004_update_clone_schema.sql`

**Tasks:**

- [ ] Modify `clone_schema` to accept dynamic `data_tables` parameter
- [ ] Add validation that source schema exists in `tenant_templates`
- [ ] Update to copy ALL data from specified tables (not just ticket_priorities, ticket_categories)

---

### 1.4 Update Tenant Provisioning Function

**Status:** ⏳ Pending  
**Priority:** High  
**File:** `supabase/migrations/20241202000005_update_provisioning.sql`

**Tasks:**

- [ ] Add `template_id` parameter to `create_tenant_with_schema`
- [ ] Lookup template schema from `tenant_templates` table
- [ ] Pass template's `seed_data_tables` to `clone_schema`
- [ ] Store `template_id` reference in tenant record
- [ ] Update audit logging to include template info

---

### 1.5 Add Template CRUD Functions

**Status:** ⏳ Pending  
**Priority:** Medium  
**File:** `supabase/migrations/20241202000006_template_functions.sql`

**Tasks:**

- [ ] `list_templates()` - List all active templates
- [ ] `get_template(id)` - Get template details
- [ ] `create_template()` - Create new template (admin only)
- [ ] `update_template()` - Update template metadata
- [ ] `delete_template()` - Soft delete (set is_active = false)
- [ ] `duplicate_template_schema()` - Clone a template for customization

---

## Phase 2: Backend API

### 2.1 Templates API Routes

**Status:** ⏳ Pending  
**Priority:** High  
**File:** `apps/admin/app/api/admin/templates/route.ts`

**Tasks:**

- [ ] GET `/api/admin/templates` - List all templates
- [ ] POST `/api/admin/templates` - Create new template
- [ ] Add validation schemas with Zod

---

### 2.2 Template Details API

**Status:** ⏳ Pending  
**Priority:** High  
**File:** `apps/admin/app/api/admin/templates/[id]/route.ts`

**Tasks:**

- [ ] GET `/api/admin/templates/[id]` - Get template details
- [ ] PATCH `/api/admin/templates/[id]` - Update template
- [ ] DELETE `/api/admin/templates/[id]` - Delete template

---

### 2.3 Template Preview API

**Status:** ⏳ Pending  
**Priority:** Medium  
**File:** `apps/admin/app/api/admin/templates/[id]/preview/route.ts`

**Tasks:**

- [ ] GET `/api/admin/templates/[id]/preview` - Get template seed data preview
  - Returns sample teams, categories, priorities
  - Used for template selection UI preview

---

### 2.4 Update Tenant Creation API

**Status:** ⏳ Pending  
**Priority:** High  
**File:** `apps/admin/app/api/admin/tenants/route.ts`

**Tasks:**

- [ ] Add `template_id` to create tenant schema
- [ ] Update RPC call to pass template_id
- [ ] Add validation that template exists and is active

---

## Phase 3: Frontend - Templates Management Page

### 3.1 Templates Types

**Status:** ⏳ Pending  
**Priority:** High  
**File:** `apps/admin/lib/types/template.ts`

**Tasks:**

- [ ] Create `Template` interface
- [ ] Create `CreateTemplateRequest` interface
- [ ] Create `UpdateTemplateRequest` interface
- [ ] Create `TemplatePreview` interface

---

### 3.2 Templates List Page

**Status:** ⏳ Pending  
**Priority:** High  
**File:** `apps/admin/app/templates/page.tsx`

**Tasks:**

- [ ] Create templates list page with:
  - Grid view of template cards
  - Template name, description, industry badge
  - Icon/preview image
  - Active/inactive status
  - Tenant count using this template
  - Create, Edit, Delete actions
- [ ] Add search and filter by industry
- [ ] Add "Create Template" button

---

### 3.3 Templates Table Component

**Status:** ⏳ Pending  
**Priority:** Medium  
**File:** `apps/admin/components/templates/templates-table.tsx`

**Tasks:**

- [ ] Create DataTable for templates
- [ ] Columns: Name, Industry, Schema, Status, Tenants Count, Actions
- [ ] Row actions: Edit, Duplicate, Delete

---

### 3.4 Create Template Modal

**Status:** ⏳ Pending  
**Priority:** High  
**File:** `apps/admin/components/templates/create-template-modal.tsx`

**Tasks:**

- [ ] Modal with form fields:
  - Template name
  - Slug (auto-generated from name)
  - Description
  - Industry dropdown
  - Icon selector
  - Base template selection (to clone from)
- [ ] Schema creation options
- [ ] Seed data configuration

---

### 3.5 Edit Template Modal

**Status:** ⏳ Pending  
**Priority:** Medium  
**File:** `apps/admin/components/templates/edit-template-modal.tsx`

**Tasks:**

- [ ] Edit template metadata
- [ ] Toggle active status
- [ ] View associated tenants

---

### 3.6 Template Preview Component

**Status:** ⏳ Pending  
**Priority:** Medium  
**File:** `apps/admin/components/templates/template-preview.tsx`

**Tasks:**

- [ ] Card component showing:
  - Teams list preview
  - Categories list preview
  - Priorities with colors
  - Sample ticket preview

---

## Phase 4: Frontend - Update Tenant Creation

### 4.1 Update Tenant Creation Modal

**Status:** ⏳ Pending  
**Priority:** High  
**File:** `apps/admin/app/tenants/page.tsx`

**Tasks:**

- [ ] Add template selection step/field to create modal
- [ ] Fetch available templates on modal open
- [ ] Show template cards for selection
- [ ] Update form data to include `template_id`
- [ ] Update API call payload

---

### 4.2 Template Selector Component

**Status:** ⏳ Pending  
**Priority:** High  
**File:** `apps/admin/components/tenants/template-selector.tsx`

**Tasks:**

- [ ] Grid of template cards for selection
- [ ] Highlight selected template
- [ ] Show template preview on hover/click
- [ ] Filter by industry
- [ ] Default template pre-selected

---

### 4.3 Update Tenant Types

**Status:** ⏳ Pending  
**Priority:** High  
**File:** `apps/admin/lib/types/tenant.ts`

**Tasks:**

- [ ] Add `template_id` to `Tenant` interface
- [ ] Add `template_id` to `CreateTenantRequest`
- [ ] Add `template_name` for display purposes

---

## Phase 5: Navigation & Polish

### 5.1 Add Navigation Item

**Status:** ⏳ Pending  
**Priority:** Medium  
**File:** `apps/admin/lib/navigation.ts`

**Tasks:**

- [ ] Add "Templates" to system admin navigation
- [ ] Add appropriate icon (e.g., `LayoutTemplate`)

---

### 5.2 Add Templates to Dashboard

**Status:** ⏳ Pending  
**Priority:** Low  
**File:** `apps/admin/app/dashboard/page.tsx`

**Tasks:**

- [ ] Add template count stat card
- [ ] Add quick link to templates management

---

### 5.3 Testing

**Status:** ⏳ Pending  
**Priority:** High

**Tasks:**

- [ ] Test template creation
- [ ] Test tenant creation with each template
- [ ] Verify seed data is copied correctly
- [ ] Test template editing/deletion
- [ ] Test default template fallback

---

## Implementation Order

1. **Phase 1.1** - Create tenant_templates table
2. **Phase 1.4** - Update provisioning to accept template_id
3. **Phase 2.1** - Templates API routes
4. **Phase 3.1** - Template types
5. **Phase 4.1-4.3** - Update tenant creation (critical path)
6. **Phase 1.2** - Create industry template schemas
7. **Phase 3.2-3.6** - Templates management page
8. **Phase 5** - Navigation and polish

---

## Notes

- The existing `template` schema becomes the "Default" template
- New templates can be created by cloning existing template schemas
- Seed data is stored in the template schema itself, not in JSON
- `clone_schema` already handles all table structures, we just need to extend data copying

---

## Progress Tracking

| Phase               | Tasks  | Completed | Status      |
| ------------------- | ------ | --------- | ----------- |
| 1 - Database        | 6      | 6         | ✅ Complete |
| 2 - API             | 4      | 4         | ✅ Complete |
| 3 - Templates UI    | 6      | 6         | ✅ Complete |
| 4 - Tenant Creation | 3      | 3         | ✅ Complete |
| 5 - Polish          | 3      | 3         | ✅ Complete |
| **Total**           | **22** | **22**    | **100%** ✅ |

---

## Files Created

### Migrations (Phase 1)

- `supabase/migrations/20241202000000_tenant_templates.sql` - Templates table
- `supabase/migrations/20241202000001_update_clone_schema.sql` - Dynamic data tables
- `supabase/migrations/20241202000002_update_tenant_provisioning.sql` - Template support
- `supabase/migrations/20241202000003_template_functions.sql` - CRUD functions
- `supabase/migrations/20241202000004_template_hospital.sql` - Hospital template
- `supabase/migrations/20241202000005_template_hotel.sql` - Hotel template
- `supabase/migrations/20241202000006_template_software.sql` - Software template

### API Routes (Phase 2)

- `apps/admin/app/api/admin/templates/route.ts` - List & Create
- `apps/admin/app/api/admin/templates/[id]/route.ts` - Get, Update, Delete
- `apps/admin/app/api/admin/templates/[id]/preview/route.ts` - Preview

### Frontend (Phase 3-4)

- `apps/admin/lib/types/template.ts` - TypeScript types
- `apps/admin/components/tenants/template-selector.tsx` - Template selector
- `apps/admin/components/templates/template-preview.tsx` - Preview component
- `apps/admin/components/templates/create-template-modal.tsx` - Create modal
- `apps/admin/components/templates/edit-template-modal.tsx` - Edit modal
- `apps/admin/components/templates/index.ts` - Export barrel
- `apps/admin/app/templates/page.tsx` - Templates management page

### Updated Files

- `apps/admin/app/api/admin/tenants/route.ts` - Added template_id support
- `apps/admin/app/tenants/page.tsx` - Added template selector to modal
- `apps/admin/lib/types/tenant.ts` - Added template_id fields
- `apps/admin/lib/navigation.tsx` - Added Templates nav item
- `apps/admin/app/dashboard/page.tsx` - Added template stats

---

_Last Updated: December 2, 2024_
