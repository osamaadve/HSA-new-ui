# Phase 3: Route-to-Component Mapping

Quick reference for API routes, RPC functions, and their corresponding frontend components.

---

## Districts Routes

| Route                                            | Method | RPC Function                      | Component             | Action              |
| ------------------------------------------------ | ------ | --------------------------------- | --------------------- | ------------------- |
| `/api/admin/tenants/[id]/districts`              | GET    | `admin_get_tenant_districts`      | `DistrictsTab`        | List all districts  |
| `/api/admin/tenants/[id]/districts`              | POST   | `admin_create_tenant_district`    | `CreateDistrictModal` | Create new district |
| `/api/admin/tenants/[id]/districts/[districtId]` | GET    | `admin_get_tenant_district_by_id` | `EditDistrictModal`   | Fetch for editing   |
| `/api/admin/tenants/[id]/districts/[districtId]` | PATCH  | `admin_update_tenant_district`    | `EditDistrictModal`   | Update district     |
| `/api/admin/tenants/[id]/districts/[districtId]` | DELETE | `admin_delete_tenant_district`    | `DistrictsTab`        | Delete district     |

**Selector Component:** `DistrictSelect` - fetches from GET `/districts?active_only=true`

---

## Services Routes

| Route                                                           | Method | RPC Function                     | Component            | Action              |
| --------------------------------------------------------------- | ------ | -------------------------------- | -------------------- | ------------------- |
| `/api/admin/tenants/[id]/services`                              | GET    | `admin_get_tenant_services`      | `ServiceCatalogTab`  | List all services   |
| `/api/admin/tenants/[id]/services`                              | POST   | `admin_create_tenant_service`    | `CreateServiceModal` | Create new service  |
| `/api/admin/tenants/[id]/services/[serviceId]`                  | GET    | `admin_get_tenant_service_by_id` | `EditServiceModal`   | Fetch for editing   |
| `/api/admin/tenants/[id]/services/[serviceId]`                  | PATCH  | `admin_update_tenant_service`    | `EditServiceModal`   | Update service      |
| `/api/admin/tenants/[id]/services/[serviceId]`                  | DELETE | `admin_delete_tenant_service`    | `ServiceCatalogTab`  | Delete service      |
| `/api/admin/tenants/[id]/services/[serviceId]/generate-article` | POST   | `generate_service_kb_article`    | `ServiceCatalogTab`  | Generate KB article |

**Selector Component:** `ServiceSelect` - fetches from GET `/services?active_only=true`

---

## Categories Routes (Modified in Phase 3)

| Route                                             | Method | RPC Function                   | Component                                         | New Fields                                                           |
| ------------------------------------------------- | ------ | ------------------------------ | ------------------------------------------------- | -------------------------------------------------------------------- |
| `/api/admin/tenants/[id]/categories`              | GET    | `admin_get_tenant_categories`  | `TicketSettingsTab`, `HierarchicalCategoriesView` | -                                                                    |
| `/api/admin/tenants/[id]/categories`              | POST   | `admin_create_tenant_category` | `CreateCategoryModal`                             | `sla_response_hours`, `sla_resolution_hours`, `icon`, `section_code` |
| `/api/admin/tenants/[id]/categories/[categoryId]` | PATCH  | `admin_update_tenant_category` | `EditCategoryModal`                               | Same as above                                                        |

---

## Users Routes (Modified in Phase 3)

| Route                                    | Method | RPC Function               | Component           | New Fields                     |
| ---------------------------------------- | ------ | -------------------------- | ------------------- | ------------------------------ |
| `/api/admin/tenants/[id]/users`          | GET    | `admin_get_tenant_users`   | `UserManagementTab` | `district_id`, `district_name` |
| `/api/admin/tenants/[id]/users`          | POST   | `admin_create_tenant_user` | `CreateUserModal`   | `district_id`                  |
| `/api/admin/tenants/[id]/users/[userId]` | PATCH  | `admin_update_tenant_user` | `EditUserModal`     | `district_id`                  |

---

## Tickets Routes (Modified in Phase 3)

| Route                                        | Method | RPC Function                    | Component             | New Fields                                                           |
| -------------------------------------------- | ------ | ------------------------------- | --------------------- | -------------------------------------------------------------------- |
| `/api/admin/tenants/[id]/tickets`            | GET    | `admin_get_tenant_tickets`      | `TicketManagementTab` | `district_id`, `district_name`, `service_catalog_id`, `service_name` |
| `/api/admin/tenants/[id]/tickets`            | POST   | `admin_create_tenant_ticket`    | `CreateTicketModal`   | `district_id`, `service_catalog_id`                                  |
| `/api/admin/tenants/[id]/tickets/[ticketId]` | PATCH  | `admin_update_tenant_ticket`    | `EditTicketModal`     | Same as above                                                        |
| `/api/admin/tenants/[id]/tickets/[ticketId]` | GET    | `admin_get_tenant_ticket_by_id` | `TicketDetailView`    | Same as above                                                        |

---

## Component File Locations

### New Components (Phase 3)

| Component             | Path                                              |
| --------------------- | ------------------------------------------------- |
| `DistrictsTab`        | `components/tenants/tabs/districts-tab.tsx`       |
| `ServiceCatalogTab`   | `components/tenants/tabs/service-catalog-tab.tsx` |
| `CreateDistrictModal` | `components/tenants/create-district-modal.tsx`    |
| `EditDistrictModal`   | `components/tenants/edit-district-modal.tsx`      |
| `CreateServiceModal`  | `components/tenants/create-service-modal.tsx`     |
| `EditServiceModal`    | `components/tenants/edit-service-modal.tsx`       |
| `DistrictSelect`      | `components/tenants/district-select.tsx`          |
| `ServiceSelect`       | `components/tenants/service-select.tsx`           |

### Modified Components (Phase 3)

| Component                    | Path                                                  | Changes                         |
| ---------------------------- | ----------------------------------------------------- | ------------------------------- |
| `page.tsx`                   | `app/tenants/[id]/page.tsx`                           | Added Districts & Services tabs |
| `CreateCategoryModal`        | `components/tenants/create-category-modal.tsx`        | SLA fields                      |
| `EditCategoryModal`          | `components/tenants/edit-category-modal.tsx`          | SLA fields                      |
| `CreateUserModal`            | `components/tenants/create-user-modal.tsx`            | District selector               |
| `EditUserModal`              | `components/tenants/edit-user-modal.tsx`              | District selector               |
| `UserManagementTab`          | `components/tenants/tabs/user-management-tab.tsx`     | District column                 |
| `CreateTicketModal`          | `components/tenants/create-ticket-modal.tsx`          | District/service selectors      |
| `EditTicketModal`            | `components/tenants/edit-ticket-modal.tsx`            | District/service selectors      |
| `TicketManagementTab`        | `components/tenants/tabs/ticket-management-tab.tsx`   | District/service columns        |
| `TicketDetailView`           | `components/tenants/ticket-detail-view.tsx`           | District/service display        |
| `HierarchicalCategoriesView` | `components/tenants/hierarchical-categories-view.tsx` | SLA display                     |
| `TicketSettingsTab`          | `components/tenants/tabs/ticket-settings-tab.tsx`     | SLA column                      |

---

## API Response Format

All routes return consistent format:

```typescript
// Success
{ success: true, data: [...] | {...}, id?: "uuid" }

// Error
{ success: false, error: "message" }

// Or HTTP error
{ error: "message", details?: "..." }
```

---

## TypeScript Types

All types are defined in `lib/types/tenant.ts`:

- `TenantTicket` - with district/service fields
- `TenantCategory` - with SLA fields
- `TenantUser` - with district fields
- `TenantDistrict` - new
- `TenantService` - new

API helpers in `lib/api.ts`:

- `TenantAdminResponse<T>` - response type
- `fetchTenantAdmin<T>()` - fetch helper
- `tenantAdminApi` - typed API client

---

_Generated: Phase 3 Frontend Implementation_
