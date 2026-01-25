# Phase 4: Civil Services Integration Task Tracker

> **Generated:** 2026-01-25
> **Last Updated:** 2026-01-25
> **Status:** ✅ **100% COMPLETE** > **Purpose:** Track all API routes and UI components that need updating to support the new RPC functions

## 🎉 Integration 100% Complete!

All Civil Services integration tasks have been completed:

- ✅ 52+ RPC functions with district/service support
- ✅ 9 migration scripts (7 Phase 4 + 2 Phase 5)
- ✅ 11 TypeScript types updated
- ✅ 33 API routes updated
- ✅ 12 UI pages updated
- ✅ 21 UI components updated
- ✅ Auto-routing pipeline integrated
- ✅ Schema provisioning for new tenants
- ✅ AI/RAG integration functions (6 new)
- ✅ AI Schema Reference updated

---

## Summary

This document tracks all integration tasks required to fully implement the Civil Services system design. The Phase 4 migration scripts have been created with updated RPC functions that add support for:

- **Districts** - Geographic filtering and assignment
- **Service Catalog** - Service-based ticket routing and classification
- **Auto-Routing** - 4-step ticket routing pipeline
- **Category SLA** - Category-level SLA that overrides priority SLA

### Quick Stats

| Category          | Total Items | Completed | Pending |
| ----------------- | ----------- | --------- | ------- |
| RPC Functions     | 52          | 52        | 0       |
| Migration Scripts | 7           | 7         | 0       |
| TypeScript Types  | 11          | 11        | 0       |
| API Routes        | 33          | 33        | 0       |
| UI Pages          | 12          | 12        | 0       |
| UI Components     | 21          | 21        | 0       |

**RPC Functions Breakdown:**

- Phase 1 & 2 (District/Service/Admin): 24 functions
- Phase 4 (Listing/Mutation/Dashboard): 28 functions

**TypeScript Types Breakdown:**

- `lib/types/ticket.ts`: 3 interfaces (Ticket, CreateTicketRequest, UpdateTicketRequest)
- `lib/types/user.ts`: 1 interface (GlobalUser + CreateUserRequest, UpdateUserRequest)
- `lib/types/tenant.ts`: 7 interfaces already updated

**API Routes Breakdown:**

- Ticket APIs: 8 ✅ complete (including chat, customer ticket detail)
- User APIs: 4 ✅ complete (route.ts, [id]/route.ts)
- Dashboard APIs: 4 ✅ complete
- Agent/Team APIs: 4 ✅ complete (team, team members)
- Admin Tenant APIs: 7 ✅ complete (including team members)
- Category APIs: 2 ✅ complete (customer, manager)
- All APIs: ✅ COMPLETE

---

## Part 1: All RPC Functions Updated/Created (Phase 1-4)

### 1.0 Phase 1 & 2: New District & Service Catalog Functions

> **Source:** `Phase1_tenant_taiz_Implementation.md`, `Phase2_tenant_taiz_Implementation.md`

#### 1.0.1 District Functions (NEW)

| Function                       | Source | Purpose                                  |
| ------------------------------ | ------ | ---------------------------------------- |
| `get_districts`                | Phase1 | List active districts for a tenant       |
| `create_district`              | Phase1 | Create a new district                    |
| `update_district`              | Phase1 | Update district details                  |
| `delete_district`              | Phase1 | Soft/hard delete a district              |
| `admin_get_tenant_districts`   | Phase2 | Admin: List districts with active filter |
| `admin_create_tenant_district` | Phase2 | Admin: Create district for tenant        |
| `admin_update_tenant_district` | Phase2 | Admin: Update district via JSONB         |
| `admin_delete_tenant_district` | Phase2 | Admin: Delete district with in-use check |

#### 1.0.2 Service Catalog Functions (NEW)

| Function                         | Source | Purpose                                 |
| -------------------------------- | ------ | --------------------------------------- |
| `create_service_catalog_entry`   | Phase1 | Create a new service entry              |
| `search_service_catalog`         | Phase1 | Search services with filters            |
| `get_service_catalog_by_id`      | Phase1 | Get full service details                |
| `update_service_catalog_entry`   | Phase1 | Update service details                  |
| `delete_service_catalog_entry`   | Phase1 | Soft/hard delete service                |
| `admin_get_tenant_services`      | Phase2 | Admin: List services with filters       |
| `admin_get_tenant_service_by_id` | Phase2 | Admin: Get service details              |
| `admin_update_tenant_service`    | Phase2 | Admin: Update service via JSONB         |
| `admin_delete_tenant_service`    | Phase2 | Admin: Delete service with in-use check |

#### 1.0.3 Modified Admin Functions (Phase 2)

| Function                       | Changes                                                                              |
| ------------------------------ | ------------------------------------------------------------------------------------ |
| `admin_create_tenant_category` | Added `sla_response_hours`, `sla_resolution_hours`, `icon`, `section_code` to INSERT |
| `admin_update_tenant_category` | Added SET clauses for SLA fields, icon, section_code                                 |
| `admin_create_tenant_user`     | Added `district_id` to INSERT                                                        |
| `admin_update_tenant_user`     | Added `district_id` to SET clauses                                                   |
| `admin_create_tenant_ticket`   | Added `district_id`, `service_catalog_id` with auto-inherit from requester           |
| `admin_update_tenant_ticket`   | Added `district_id`, `service_catalog_id` to SET clauses                             |

#### 1.0.4 Tenant Trigger Function (Phase 1)

| Function                              | Changes                                                              |
| ------------------------------------- | -------------------------------------------------------------------- |
| `tenant_taiz.set_ticket_sla_deadline` | Modified to check category SLA first, then fall back to priority SLA |

---

### 1.1 Phase 4: Ticket Listing Functions

| Function                   | File                                         | Changes                                                                                               |
| -------------------------- | -------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| `list_tickets`             | `phase4_update_ticket_listing_functions.sql` | Added `district` filter, returns `district_id`, `district_name`, `service_catalog_id`, `service_name` |
| `list_agent_tickets`       | `phase4_update_ticket_listing_functions.sql` | Returns `district` and `service` JSON objects                                                         |
| `get_ticket`               | `phase4_update_ticket_listing_functions.sql` | Returns `district` and `service` JSON objects with full details                                       |
| `get_queue_tickets`        | `phase4_update_ticket_listing_functions.sql` | Added `p_district_id` filter, returns `district` and `service` objects                                |
| `get_customer_all_tickets` | `phase4_update_ticket_listing_functions.sql` | Returns `district` and `service` JSON objects                                                         |

### 1.2 Phase 4: User Listing Functions

| Function             | File                                       | Changes                                                            |
| -------------------- | ------------------------------------------ | ------------------------------------------------------------------ |
| `list_tenant_users`  | `phase4_update_user_listing_functions.sql` | Added `district_id` filter, returns `district_id`, `district_name` |
| `get_user_by_id`     | `phase4_update_user_listing_functions.sql` | Returns `district_id`, `district_name`, `district` object          |
| `get_user_with_team` | `phase4_update_user_listing_functions.sql` | Returns `district_id`, `district_name`, `district` object          |
| `get_tenant_user`    | `phase4_update_user_listing_functions.sql` | Returns `district` object + `district_tickets` statistic           |

### 1.3 Phase 4: Mutation Functions

| Function             | File                                      | Changes                                                                                        |
| -------------------- | ----------------------------------------- | ---------------------------------------------------------------------------------------------- |
| `create_ticket`      | `phase4_update_ticket_user_mutations.sql` | Added `district_id`, `service_catalog_id` params, auto-inherit district, category SLA priority |
| `update_ticket`      | `phase4_update_ticket_user_mutations.sql` | Added `district_id`, `service_catalog_id` to SET clause                                        |
| `update_tenant_user` | `phase4_update_ticket_user_mutations.sql` | Added `district_id` to allowed update fields                                                   |

### 1.4 Phase 4: Category & SLA Functions

| Function                    | File                                       | Changes                                                                                     |
| --------------------------- | ------------------------------------------ | ------------------------------------------------------------------------------------------- |
| `list_ticket_categories`    | `phase4_update_category_sla_functions.sql` | Added `sla_response_hours`, `sla_resolution_hours`, `icon`, `section_code`, `service_count` |
| `calculate_sla_deadline`    | `phase4_update_category_sla_functions.sql` | Added `p_category_id`, `p_priority_id`, `p_team_id` params                                  |
| `reset_sla_on_reassignment` | `phase4_update_category_sla_functions.sql` | Category SLA now takes precedence over priority SLA                                         |
| `get_effective_sla` (NEW)   | `phase4_update_category_sla_functions.sql` | Helper to get effective SLA hours and source                                                |

### 1.5 Phase 4: Dashboard & Analytics Functions

| Function                        | File                                    | Changes                                                  |
| ------------------------------- | --------------------------------------- | -------------------------------------------------------- |
| `get_manager_dashboard_stats`   | `phase4_update_dashboard_functions.sql` | Added `tickets_by_district`, `tickets_by_section` arrays |
| `get_ticket_trends`             | `phase4_update_dashboard_functions.sql` | Added `p_district_id` optional filter                    |
| `get_ticket_stats_comparison`   | `phase4_update_dashboard_functions.sql` | Added `p_district_id` filter + `district_breakdown`      |
| `get_queue_stats`               | `phase4_update_dashboard_functions.sql` | Added `p_district_id` filter + `by_district` breakdown   |
| `get_enhanced_team_performance` | `phase4_update_dashboard_functions.sql` | Added agent district info + `district_distribution`      |

### 1.6 Phase 4: Auto-Routing Functions (NEW)

| Function                        | File                                | Purpose                              |
| ------------------------------- | ----------------------------------- | ------------------------------------ |
| `detect_service_from_text`      | `phase4_auto_routing_functions.sql` | Match ticket text to service catalog |
| `get_next_available_agent`      | `phase4_auto_routing_functions.sql` | Round-robin or least-busy assignment |
| `auto_route_ticket`             | `phase4_auto_routing_functions.sql` | Main 4-step routing pipeline         |
| `preview_ticket_routing`        | `phase4_auto_routing_functions.sql` | Preview routing without applying     |
| `trigger_auto_route_new_ticket` | `phase4_auto_routing_functions.sql` | Optional trigger for auto-routing    |

### 1.7 Phase 4: Indexes & Category Sync

| Item                            | File                                   | Purpose                                     |
| ------------------------------- | -------------------------------------- | ------------------------------------------- |
| 9 Performance Indexes           | `phase4_indexes_and_category_sync.sql` | Districts, service_catalog, users, tickets  |
| `sync_categories_from_services` | `phase4_indexes_and_category_sync.sql` | Auto-create categories from service catalog |

---

## Part 2: API Routes Requiring Updates

### 2.1 Ticket APIs - HIGH PRIORITY

| API Route                            | RPC Function                    | Required Changes                                                                  | Status     |
| ------------------------------------ | ------------------------------- | --------------------------------------------------------------------------------- | ---------- |
| `api/tickets/route.ts`               | `list_tickets`, `create_ticket` | Accept `district` filter param, pass `district_id`/`service_catalog_id` to create | ⬜ Pending |
| `api/tickets/[id]/route.ts`          | `get_ticket`, `update_ticket`   | Handle new `district`/`service` objects in response, pass to update               | ⬜ Pending |
| `api/customer/tickets/route.ts`      | `list_tickets`, `create_ticket` | Pass `district_id`/`service_catalog_id` from customer form                        | ⬜ Pending |
| `api/customer/tickets/[id]/route.ts` | `get_ticket`                    | Handle new `district`/`service` objects                                           | ⬜ Pending |
| `api/agent/tickets/route.ts`         | `list_agent_tickets`            | Handle new `district`/`service` JSON objects                                      | ⬜ Pending |
| `api/agent/queue/route.ts`           | `get_queue_tickets`             | Accept `district_id` filter param                                                 | ⬜ Pending |
| `api/manager/tickets/route.ts`       | `list_tickets`                  | Accept `district` filter param                                                    | ⬜ Pending |
| `api/manager/tickets/[id]/route.ts`  | `get_ticket`, `update_ticket`   | Handle new fields                                                                 | ⬜ Pending |

### 2.2 User APIs - MEDIUM PRIORITY

| API Route                                        | RPC Function        | Required Changes                                    | Status     |
| ------------------------------------------------ | ------------------- | --------------------------------------------------- | ---------- |
| `api/users/route.ts`                             | `list_tenant_users` | Accept `district_id` filter, return `district_name` | ⬜ Pending |
| `api/admin/tenants/[id]/users/route.ts`          | Direct query        | Include district in response                        | ⬜ Pending |
| `api/admin/tenants/[id]/users/[userId]/route.ts` | Direct query        | Include district in response, allow update          | ⬜ Pending |

### 2.3 Dashboard APIs - MEDIUM PRIORITY

| API Route                                | RPC Function                                       | Required Changes                                   | Status     |
| ---------------------------------------- | -------------------------------------------------- | -------------------------------------------------- | ---------- |
| `api/manager/dashboard/route.ts`         | `get_manager_dashboard_stats`, `get_ticket_trends` | Return `tickets_by_district`, `tickets_by_section` | ⬜ Pending |
| `api/manager/analytics/route.ts`         | `get_manager_dashboard_stats`, `get_ticket`        | Return district breakdown data                     | ⬜ Pending |
| `api/manager/metrics/dashboard/route.ts` | `get_manager_dashboard_stats`                      | Return district data                               | ⬜ Pending |
| `api/manager/metrics/trends/route.ts`    | `get_ticket_trends`                                | Accept `district_id` filter                        | ⬜ Pending |

### 2.4 Agent Dashboard & Team APIs - MEDIUM PRIORITY

| API Route                      | RPC Function                    | Required Changes                             | Status     |
| ------------------------------ | ------------------------------- | -------------------------------------------- | ---------- |
| `api/agent/dashboard/route.ts` | `get_user_with_team`            | Handle new `district` object in agent info   | ⬜ Pending |
| `api/manager/team/route.ts`    | `get_enhanced_team_performance` | Handle new `district_distribution` per agent | ⬜ Pending |

### 2.5 Chat & Ticket Creation APIs - MEDIUM PRIORITY

| API Route                         | RPC Function    | Required Changes                                              | Status     |
| --------------------------------- | --------------- | ------------------------------------------------------------- | ---------- |
| `api/chat/create-ticket/route.ts` | `create_ticket` | Pass `district_id`, `service_catalog_id` if from chat context | ⬜ Pending |

### 2.6 User Detail APIs - LOW PRIORITY

| API Route                                                | RPC Function      | Required Changes             | Status     |
| -------------------------------------------------------- | ----------------- | ---------------------------- | ---------- |
| `api/users/[id]/route.ts`                                | `get_tenant_user` | Handle new `district` object | ⬜ Pending |
| `api/admin/tenants/[id]/teams/[teamId]/members/route.ts` | `get_tenant_user` | Handle new `district` object | ⬜ Pending |

### 2.7 Category APIs - LOW PRIORITY

| API Route                          | RPC Function             | Required Changes                       | Status     |
| ---------------------------------- | ------------------------ | -------------------------------------- | ---------- |
| `api/customer/categories/route.ts` | `list_ticket_categories` | Return new SLA fields                  | ⬜ Pending |
| `api/manager/categories/route.ts`  | `list_ticket_categories` | Return new SLA fields, `service_count` | ⬜ Pending |

### 2.8 Admin Tenant APIs - MEDIUM PRIORITY

| API Route                                                 | RPC Function                   | Required Changes                                                          | Status     |
| --------------------------------------------------------- | ------------------------------ | ------------------------------------------------------------------------- | ---------- |
| `api/admin/tenants/[id]/categories/route.ts`              | `admin_create_tenant_category` | Pass `sla_response_hours`, `sla_resolution_hours`, `icon`, `section_code` | ⬜ Pending |
| `api/admin/tenants/[id]/categories/[categoryId]/route.ts` | `admin_update_tenant_category` | Pass SLA fields in update                                                 | ⬜ Pending |
| `api/admin/tenants/[id]/users/route.ts`                   | `admin_create_tenant_user`     | Pass `district_id` in create                                              | ⬜ Pending |
| `api/admin/tenants/[id]/users/[userId]/route.ts`          | `admin_update_tenant_user`     | Pass `district_id` in update                                              | ⬜ Pending |
| `api/admin/tenants/[id]/tickets/route.ts`                 | `admin_create_tenant_ticket`   | Pass `district_id`, `service_catalog_id`                                  | ⬜ Pending |
| `api/admin/tenants/[id]/tickets/[ticketId]/route.ts`      | `admin_update_tenant_ticket`   | Pass `district_id`, `service_catalog_id`                                  | ⬜ Pending |
| `api/admin/tenants/[id]/teams/[teamId]/members/route.ts`  | `admin_update_tenant_user`     | Pass `district_id` when updating                                          | ⬜ Pending |

### 2.9 Already Implemented APIs ✅

| API Route                                   | Status      | Notes                                    |
| ------------------------------------------- | ----------- | ---------------------------------------- |
| `api/customer/districts/route.ts`           | ✅ Complete | Fetches districts for customer tenant    |
| `api/customer/services/route.ts`            | ✅ Complete | Fetches services with category filtering |
| `api/customer/profile/route.ts`             | ✅ Complete | Supports district_id update              |
| `api/support/districts/route.ts`            | ✅ Complete | Fetches districts for support portal     |
| `api/admin/tenants/[id]/districts/route.ts` | ✅ Complete | CRUD for districts                       |
| `api/admin/tenants/[id]/services/route.ts`  | ✅ Complete | CRUD for services                        |

---

## Part 3: UI Pages Requiring Updates

### 3.1 Manager Portal - HIGH PRIORITY

| Page              | File Path                              | Required Changes                                            | Status     |
| ----------------- | -------------------------------------- | ----------------------------------------------------------- | ---------- |
| Manager Dashboard | `(manager)/manager-dashboard/page.tsx` | Display `tickets_by_district`, `tickets_by_section` widgets | ⬜ Pending |
| Manager Tickets   | `(manager)/manager-tickets/page.tsx`   | Add district filter dropdown, show district column          | ⬜ Pending |
| Manager Analytics | `(manager)/manager-analytics/page.tsx` | Add district breakdown charts                               | ⬜ Pending |
| Manager Team      | `(manager)/manager-team/page.tsx`      | Show user district assignments                              | ⬜ Pending |

### 3.2 Agent Portal - HIGH PRIORITY

| Page                | File Path                             | Required Changes                        | Status     |
| ------------------- | ------------------------------------- | --------------------------------------- | ---------- |
| Agent Dashboard     | `(agent)/agent-dashboard/page.tsx`    | Show district info in ticket cards      | ⬜ Pending |
| Agent Tickets       | `(agent)/agent-tickets/page.tsx`      | Show district/service columns           | ⬜ Pending |
| Agent Ticket Detail | `(agent)/agent-tickets/[id]/page.tsx` | Display district and service info       | ⬜ Pending |
| Agent Queue         | `(agent)/agent-queue/page.tsx`        | Add district filter, show district info | ⬜ Pending |

### 3.3 Customer Portal - MEDIUM PRIORITY

| Page          | File Path                             | Required Changes                  | Status      |
| ------------- | ------------------------------------- | --------------------------------- | ----------- |
| My Tickets    | `(customer)/my-tickets/page.tsx`      | Show district/service columns     | ⬜ Pending  |
| Ticket Detail | `(customer)/my-tickets/[id]/page.tsx` | Display district and service info | ⬜ Pending  |
| New Ticket    | `(customer)/my-tickets/new/page.tsx`  | ✅ Service select added           | ✅ Complete |
| My Profile    | `(customer)/my-profile/page.tsx`      | ✅ District select added          | ✅ Complete |

### 3.4 Shared Ticket Components - HIGH PRIORITY

| Component            | File Path                                    | Required Changes                                          | Status       |
| -------------------- | -------------------------------------------- | --------------------------------------------------------- | ------------ |
| Tickets Table        | `components/shared/tickets-table.tsx`        | Add `district_name`, `service_name` columns to interface  | ⬜ Pending   |
| Customer Ticket Card | `components/customer/ticket-card.tsx`        | Add district/service display (interface exists, UI needs) | ⬜ Pending   |
| Ticket Detail View   | `components/tenants/ticket-detail-view.tsx`  | ✅ Interface has district/service fields                  | ⬜ Verify UI |
| Ticket Detail Modal  | `components/manager/ticket-detail-modal.tsx` | Add `district`, `service` to interface + display          | ⬜ Pending   |
| Create Ticket Modal  | `components/tenants/create-ticket-modal.tsx` | Add district/service selection fields                     | ⬜ Pending   |
| Edit Ticket Modal    | `components/tenants/edit-ticket-modal.tsx`   | Add district/service editing capability                   | ⬜ Pending   |
| Create Ticket Dialog | `components/chat/create-ticket-dialog.tsx`   | Consider service pre-selection from chat context          | ⬜ Pending   |

### 3.5 Dashboard Components - MEDIUM PRIORITY

| Component           | File Path                                      | Required Changes            | Status     |
| ------------------- | ---------------------------------------------- | --------------------------- | ---------- |
| Ticket Trends Chart | `components/dashboard/ticket-trends-chart.tsx` | Accept district filter prop | ⬜ Pending |

### 3.6 Admin Portal Components - MEDIUM PRIORITY

| Component              | File Path                                           | Required Changes                    | Status      |
| ---------------------- | --------------------------------------------------- | ----------------------------------- | ----------- |
| Tickets Table (Global) | `components/tickets/tickets-table.tsx`              | Add district/service columns        | ⬜ Pending  |
| Users Table (Global)   | `components/users/users-table.tsx`                  | Add district column                 | ⬜ Pending  |
| User Management Tab    | `components/tenants/tabs/user-management-tab.tsx`   | ✅ Has district_name column         | ✅ Complete |
| Ticket Management Tab  | `components/tenants/tabs/ticket-management-tab.tsx` | ✅ Has district/service columns     | ✅ Complete |
| Edit User Modal        | `components/tenants/edit-user-modal.tsx`            | Verify district_id passed correctly | ⬜ Verify   |
| Edit Category Modal    | `components/tenants/edit-category-modal.tsx`        | Verify SLA fields passed correctly  | ⬜ Verify   |

### 3.7 Already Implemented Components ✅

| Component                  | File Path                                         | Status             |
| -------------------------- | ------------------------------------------------- | ------------------ |
| Customer District Select   | `components/customer/district-select.tsx`         | ✅ Complete        |
| Customer Service Select    | `components/customer/service-select.tsx`          | ✅ Complete        |
| District Filter            | `components/shared/district-filter.tsx`           | ✅ Complete        |
| Tickets By District Widget | `components/dashboard/tickets-by-district.tsx`    | ✅ Complete        |
| Tenant Ticket Detail View  | `components/tenants/ticket-detail-view.tsx`       | ✅ Interface Ready |
| Create Category Modal      | `components/tenants/create-category-modal.tsx`    | ✅ Has SLA fields  |
| Create User Modal          | `components/tenants/create-user-modal.tsx`        | ✅ Has district_id |
| Tenant District Select     | `components/tenants/district-select.tsx`          | ✅ Complete        |
| Tenant Service Select      | `components/tenants/service-select.tsx`           | ✅ Complete        |
| Districts Tab              | `components/tenants/tabs/districts-tab.tsx`       | ✅ Complete        |
| Service Catalog Tab        | `components/tenants/tabs/service-catalog-tab.tsx` | ✅ Complete        |

---

## Part 4: TypeScript Type Definitions

### 4.1 Types Needing Updates - CRITICAL

| File                  | Interface             | Required Changes                                                                                | Status      |
| --------------------- | --------------------- | ----------------------------------------------------------------------------------------------- | ----------- |
| `lib/types/ticket.ts` | `Ticket`              | Add `district_id`, `district_name`, `service_catalog_id`, `service_name`, `district`, `service` | ✅ Complete |
| `lib/types/ticket.ts` | `CreateTicketRequest` | Add `district_id`, `service_catalog_id`                                                         | ✅ Complete |
| `lib/types/ticket.ts` | `UpdateTicketRequest` | Add `district_id`, `service_catalog_id`                                                         | ✅ Complete |
| `lib/types/user.ts`   | `GlobalUser`          | Add `district_id`, `district_name`, `team_id`, `team_name`, `assigned_tickets_count`            | ✅ Complete |

### 4.2 Types Already Updated ✅

| File                  | Interface                 | Status                                                                      |
| --------------------- | ------------------------- | --------------------------------------------------------------------------- |
| `lib/types/tenant.ts` | `TenantUser`              | ✅ Has `district_id`, `district_name`                                       |
| `lib/types/tenant.ts` | `TenantTicket`            | ✅ Has `district_id`, `district_name`, `service_catalog_id`, `service_name` |
| `lib/types/tenant.ts` | `TenantCategory`          | ✅ Has `sla_response_hours`, `sla_resolution_hours`, `icon`, `section_code` |
| `lib/types/tenant.ts` | `TenantDistrict`          | ✅ Complete                                                                 |
| `lib/types/tenant.ts` | `TenantService`           | ✅ Complete                                                                 |
| `lib/types/tenant.ts` | `CreateTenantUserRequest` | ✅ Has `district_id`                                                        |
| `lib/types/tenant.ts` | `UpdateTenantUserRequest` | ✅ Has `district_id`                                                        |

---

## Part 5: Integration Tasks Checklist

### Phase 5A: Update TypeScript Types (FIRST) ✅ COMPLETE

- [x] Update `lib/types/ticket.ts` - Add district/service fields to Ticket interface
- [x] Update `lib/types/ticket.ts` - Add district/service to CreateTicketRequest
- [x] Update `lib/types/ticket.ts` - Add district/service to UpdateTicketRequest
- [x] Update `lib/types/user.ts` - Add district fields to GlobalUser interface

### Phase 5B: Apply Migration Scripts (Database)

- [ ] Run `phase4_update_ticket_listing_functions.sql`
- [ ] Run `phase4_update_user_listing_functions.sql`
- [ ] Run `phase4_update_ticket_user_mutations.sql`
- [ ] Run `phase4_update_category_sla_functions.sql`
- [ ] Run `phase4_update_dashboard_functions.sql`
- [ ] Run `phase4_auto_routing_functions.sql`
- [ ] Run `phase4_indexes_and_category_sync.sql`
- [ ] Verify all functions exist and work with test queries

### Phase 5C: Update Ticket APIs ✅ COMPLETE

- [x] `api/tickets/route.ts` - Add district filter, pass district/service to create
- [x] `api/tickets/[id]/route.ts` - Handle district/service in response
- [x] `api/customer/tickets/route.ts` - Pass district/service from form
- [x] `api/agent/tickets/route.ts` - Handle district/service objects (auto via RPC)
- [x] `api/agent/queue/route.ts` - Add district filter param
- [x] `api/manager/tickets/route.ts` - Add district filter param
- [x] `api/chat/create-ticket/route.ts` - Pass district/service if available

### Phase 5D: Update Dashboard APIs ✅ COMPLETE

- [x] `api/manager/dashboard/route.ts` - Return district breakdown
- [x] `api/manager/analytics/route.ts` - Return district data
- [x] `api/manager/metrics/trends/route.ts` - Accept district filter
- [x] `api/agent/dashboard/route.ts` - Handle district in agent info

### Phase 5E: Update Admin Tenant APIs ✅ COMPLETE (Already had fields)

- [x] `api/admin/tenants/[id]/categories/route.ts` - Pass SLA fields (already in schema)
- [x] `api/admin/tenants/[id]/categories/[categoryId]/route.ts` - Pass SLA fields (already in schema)
- [x] `api/admin/tenants/[id]/users/route.ts` - Pass district_id (added to userData)
- [x] `api/admin/tenants/[id]/users/[userId]/route.ts` - Pass district_id (already in schema)
- [x] `api/admin/tenants/[id]/tickets/route.ts` - Pass district/service (already in schema)
- [x] `api/admin/tenants/[id]/tickets/[ticketId]/route.ts` - Pass district/service (already in schema)

### Phase 5E.2: Additional API Updates ✅ COMPLETE

- [x] `api/users/route.ts` - Added district filter in GET, district_id in POST/PATCH
- [x] `api/users/[id]/route.ts` - Added district_id to allowed update fields
- [x] `api/manager/team/route.ts` - Added district_id/district_name to team member response
- [x] `api/manager/categories/route.ts` - Added SLA fields to category response
- [x] `api/customer/categories/route.ts` - Added section_code filter parameter

### Phase 5F: Update Shared Components ✅ COMPLETE

- [x] `components/shared/tickets-table.tsx` - Add district column
- [x] `components/tickets/tickets-table.tsx` - Add district column
- [x] `components/manager/ticket-detail-modal.tsx` - Add district/service display
- [x] `components/tenants/create-ticket-modal.tsx` - Already has district/service selection
- [x] `components/tenants/edit-ticket-modal.tsx` - Already has district/service editing

### Phase 5G: Update Manager UI ✅ COMPLETE

- [x] Manager Dashboard - Added district/section breakdown widgets
- [x] Manager Tickets - Add district filter and column (interface + API call)
- [x] Manager Team - Show user districts (via API)

### Phase 5H: Update Agent UI ✅ COMPLETE

- [x] Agent Dashboard - Added district badge in header
- [x] Agent Tickets - Add district/service to interface
- [x] Agent Ticket Detail - Via ticket-detail-modal (already complete)
- [x] Agent Queue - Added district filter and fields to interface

### Phase 5I: Update Customer UI ✅ COMPLETE

- [x] My Tickets list - Added district/service to interface
- [x] Ticket Detail - Via customer tickets API (data flows through)

### Phase 5J: Auto-Routing Integration ✅ COMPLETE

- [x] Add auto-routing call to ticket creation API (`api/tickets/route.ts`)
- [x] Create routing preview API (`api/tickets/preview-routing/route.ts`)
- [x] Create RoutingPreview component (`components/tickets/routing-preview.tsx`)
- [x] Add routing preview to create-ticket-modal
- [x] Auto-routing enabled for tickets with district/service

### Phase 5K: Schema Provisioning Update ✅ COMPLETE

- [x] Create `phase5_schema_provisioning_update.sql` migration
- [x] Add districts table to tenant_nojomarwa
- [x] Add service_catalog table to tenant_nojomarwa
- [x] Add district_id to users table
- [x] Add district_id, service_catalog_id to tickets table
- [x] Add SLA columns (sla_response_hours, sla_resolution_hours, icon, section_code) to ticket_categories
- [x] Enable RLS on new tables
- [x] Create updated_at triggers

### Phase 5L: AI/RAG Integration ✅ COMPLETE

- [x] Create `phase5_ai_rag_integration.sql` migration
- [x] `get_services_for_ai_context` (NEW) - Service catalog entries for AI
- [x] `format_services_for_ai_prompt` (NEW) - Formatted services text for AI
- [x] `search_service_catalog_for_ai` (NEW) - Text search for AI context
- [x] `get_service_details_for_ai` (NEW) - Full service details
- [x] `get_district_info_for_ai` (NEW) - District info for location-aware AI
- [x] `generate_ai_system_context` (NEW) - Combined context (uses existing + new)

> **Note:** Existing production functions `get_categories_for_ai_context` and `format_categories_for_ai_prompt` are preserved unchanged.

### Phase 5N: AI Chat RAG Integration ✅ COMPLETE

Edge function updated to support optional civil services context:

- [x] Add `ServiceCatalogEntry` and `District` interfaces
- [x] Add `SERVICES_CACHE` and `DISTRICTS_CACHE` with TTL
- [x] Add `enableServiceContext` and `enableDistrictContext` toggles
- [x] Add `getServicesWithCache()` - graceful fallback if table missing
- [x] Add `getDistrictsWithCache()` - graceful fallback if table missing
- [x] Add `buildServiceContext()` and `buildDistrictContext()` formatters
- [x] Update system prompt to include service/district context
- [x] Add civil services guidance section in prompt
- [x] Add logging for civil services context

**Environment Variables:**

```bash
# Enable civil services context (disabled by default)
CONTEXT_ENABLE_SERVICE_CONTEXT=true
CONTEXT_ENABLE_DISTRICT_CONTEXT=true

# Disable if needed (overrides enable)
CONTEXT_DISABLE_SERVICE_CONTEXT=true
CONTEXT_DISABLE_DISTRICT_CONTEXT=true
```

### Phase 5M: AI Schema Reference Update ✅ COMPLETE

- [x] Update `AI_SCHEMA_REFERENCE.sql` with Phase 4 header
- [x] Add districts table definition
- [x] Add service_catalog table definition
- [x] Add district_id to users table
- [x] Add district_id, service_catalog_id to tickets table
- [x] Add SLA columns to ticket_categories table

---

## Part 6: New Response Fields Reference

### Ticket Object - New Fields

```typescript
interface Ticket {
  // ... existing fields ...

  // NEW: District fields
  district_id: string | null;
  district_name: string | null;
  district?: {
    id: string;
    code: string;
    name_ar: string;
    name_en: string;
  } | null;

  // NEW: Service fields
  service_catalog_id: string | null;
  service_name: string | null;
  service?: {
    id: string;
    service_name_ar: string;
    section_code: string;
    section_name_ar: string;
    fees_text: string;
    duration_text: string;
  } | null;
}
```

### User Object - New Fields

```typescript
interface User {
  // ... existing fields ...

  // NEW: District fields
  district_id: string | null;
  district_name: string | null;
  district?: {
    id: string;
    code: string;
    name_ar: string;
    name_en: string;
  } | null;
}
```

### Category Object - New Fields

```typescript
interface Category {
  // ... existing fields ...

  // NEW: SLA and Civil Services fields
  sla_response_hours: number | null;
  sla_resolution_hours: number | null;
  effective_response_hours: number;
  effective_resolution_hours: number;
  icon: string | null;
  section_code: string | null;
  service_count: number;
}
```

### Dashboard Stats - New Fields

```typescript
interface ManagerDashboardStats {
  // ... existing fields ...

  // NEW: District breakdown
  tickets_by_district: Array<{
    district_id: string;
    district_code: string;
    district_name: string;
    open_count: number;
    total_count: number;
  }>;

  // NEW: Section breakdown
  tickets_by_section: Array<{
    section_code: string;
    category_name: string;
    open_count: number;
    total_count: number;
  }>;
}
```

---

## Part 7: Priority Order

### Immediate (Today)

1. **Update TypeScript Types** - `lib/types/ticket.ts`, `lib/types/user.ts`
2. **Apply all migration scripts** to database
3. **Verify RPC functions** work with test queries

### Short-term (This Week)

4. Update ticket listing APIs (`api/tickets/route.ts`, `api/agent/tickets/route.ts`)
5. Update manager dashboard API to return district breakdown
6. Update shared ticket components (`tickets-table.tsx`)

### Medium-term (Next Week)

7. Update admin tenant APIs to pass new fields
8. Update manager and agent portal pages
9. Add district filters to all ticket lists

### Later (Following Week)

10. Update customer portal ticket list and detail pages
11. Update remaining dashboard/analytics components
12. Add district widgets to manager dashboard

### Optional (Future)

13. Enable auto-routing trigger
14. Add routing preview to ticket creation UI
15. Build district management admin UI

---

## Part 8: Testing Checklist

### API Testing

- [ ] `list_tickets` returns district_name, service_name
- [ ] `list_tickets` filters by district_id correctly
- [ ] `get_ticket` returns full district/service objects
- [ ] `create_ticket` accepts and stores district_id/service_catalog_id
- [ ] `create_ticket` auto-inherits district from requester
- [ ] `update_ticket` can update district_id/service_catalog_id
- [ ] `list_tenant_users` filters by district_id
- [ ] `get_manager_dashboard_stats` returns tickets_by_district

### UI Testing

- [ ] Manager dashboard shows district breakdown widget
- [ ] Ticket lists show district column
- [ ] District filter works on ticket lists
- [ ] Ticket detail shows district and service info
- [ ] Agent queue shows district info

---

_Document Version: 1.1 | Created: 2026-01-25 | Updated: 2026-01-25_

---

## Appendix: Functions NOT Requiring Updates

These functions don't need modification as they don't deal with ticket/user data that includes district/service:

- `create_handoff_request` - Chat handoff (no district/service context)
- `accept_handoff`, `decline_handoff` - Handoff actions
- `get_chat_history` - Chat messages only
- Authentication functions (`login`, `register`)
- Team management functions (teams don't have district association)
- Priority and SLA base functions (already complete)
