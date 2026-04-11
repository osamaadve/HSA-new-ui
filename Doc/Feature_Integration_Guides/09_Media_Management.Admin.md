# Admin-Side Media Library Integration

## Overview

Extend the media library system to support system_admin access for managing tenant media files. Currently, the media library and `MediaPickerDialog` only work in the manager (support_manager) context via `/api/manager/media`. This spec covers the requirements for enabling admin-side media browsing, management, and integration into tenant settings forms.

## Prerequisites & Dependencies

### Migration: `20260331_update_crud_rpcs_for_media_management.sql`

This migration (depends on `20260330_media_management.sql`) updates all existing product, service, and product category CRUD RPCs to remove dropped media columns and use the new media management pattern. **The route consistency assessments in this document assume this migration has been applied.**

**What the migration covers (15 RPC updates across 4 phases):**

| Phase                 | RPCs Updated                                                                                                                          | Key Changes                                                                                                                                                           |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1. Template Schema    | `get_product_categories`, `get_product_detail`, `search_products`                                                                     | `image_url` → `image_media_id` + join; media columns → media subquery via junction table                                                                              |
| 2. Product Categories | `admin_create_product_category`, `admin_update_product_category`, `admin_get_product_category_by_id`, `get_tenant_product_categories` | `p_image_url` → `p_image_media_id`; `image_url` SET → `image_media_id` SET; image URL resolved via join to `media_files`                                              |
| 3. Products           | `admin_create_product`, `admin_update_product`, `search_tenant_products`                                                              | Removed `p_thumbnail_url`, `p_images`, `p_video_url` params; removed SET clauses; `thumbnail_url` → `primary_image_url` via subquery                                  |
| 4. Services           | `create_service_catalog_entry`, `admin_update_tenant_service`, `admin_get_tenant_services`, `admin_get_tenant_service_by_id`          | Removed media params/SET clauses; added `media` array subquery via `service_media` junction; added `p_is_featured`, `p_display_order`, `p_is_active` params to create |

**What the migration does NOT cover:**

- Admin-specific media API routes — only the existing CRUD RPCs are updated
- Knowledge base media integration (`knowledge_media` junction table exists but no RPCs touch it yet)

### Migration: `20260330_media_management.sql`

This migration creates the full media management system including tables, indexes, and **all 24 media management RPCs** in the `public` schema. These RPCs already accept `p_tenant_id` and use `SET search_path` for cross-schema access — they work for both manager and admin contexts.

**RPCs created (24 total):**

1. `create_media_file` 2. `list_media_files` 3. `get_media_file` 4. `update_media_file` 5. `delete_media_file` 6. `bulk_delete_media_files` 7. `create_media_folder` 8. `list_media_folders` 9. `update_media_folder` 10. `delete_media_folder` 11. `list_media_categories` 12. `create_media_category` 13. `delete_media_category` 14. `assign_media_to_service` 15. `assign_media_to_product` 16. `remove_media_from_service` 17. `remove_media_from_product` 18. `reorder_service_media` 19. `reorder_product_media` 20. `get_service_media` 21. `get_product_media` 22. `check_tenant_media_quota` 23. `get_tenant_storage_usage` 24. `purge_trashed_media_files`

### Pre-Migration State Reference

`09_Media_Management_Affected_RPCs_Review.md` contains the full DDL of all affected RPCs **before** the migration. Key observations:

- `admin_create_product` had `p_thumbnail_url`, `p_images`, `p_video_url` params
- `admin_create_product_category` had `p_image_url` (not `p_image_media_id`)
- `admin_update_tenant_service` had `thumbnail_url`, `images`, `video_url`, `gallery_enabled` SET clauses
- `admin_get_tenant_services` / `admin_get_tenant_service_by_id` SELECTed `thumbnail_url`, `images`, `video_url`, `gallery_enabled`
- `create_service_catalog_entry` lacked `p_is_featured`, `p_display_order`, `p_is_active` params

### Related Documents

- `09_Media_Management.md` — Base feature specification (schema, storage, API, UI, phases)
- `09_Media_Management_Storage.md` — Storage bucket, RLS policies, quota RPCs
- `09_Media_Management_RPC.md` — Full reference for all 24 media management RPCs
- `09_Media_Management_Affected_RPCs_Routes_Impact_Analysis.md` — Impact analysis on existing RPCs and routes
- `09_Media_Management_Affected_RPCs_Review.md` — Pre-migration DDL of all affected RPCs

---

## Requirements

### 1. API Routes — Admin Media Endpoints

The admin media API must mirror the full manager media API structure. The base path is `/api/admin/tenants/[id]/media`.

#### 1.1 File CRUD

- **GET `/api/admin/tenants/[id]/media`** — Browse/list tenant media files with filtering, pagination (exists — GET only)
- **POST `/api/admin/tenants/[id]/media`** — Upload media to a tenant's storage (missing)
- **GET `/api/admin/tenants/[id]/media/[fileId]`** — Get single media file details (missing)
- **PATCH `/api/admin/tenants/[id]/media/[fileId]`** — Update media file metadata (missing)
- **DELETE `/api/admin/tenants/[id]/media/[fileId]`** — Soft-delete media file (missing)

#### 1.2 Folder Management

- **GET `/api/admin/tenants/[id]/media/folders`** — List tenant media folders (missing)
- **POST `/api/admin/tenants/[id]/media/folders`** — Create folder in tenant storage (missing)
- **PATCH `/api/admin/tenants/[id]/media/folders/[folderId]`** — Update folder (missing)
- **DELETE `/api/admin/tenants/[id]/media/folders/[folderId]`** — Delete folder (missing)

#### 1.3 Media Categories

- **GET `/api/admin/tenants/[id]/media/categories`** — List media categories (missing)
- **POST `/api/admin/tenants/[id]/media/categories`** — Create media category (missing)
- **DELETE `/api/admin/tenants/[id]/media/categories/[slug]`** — Delete media category (missing)

#### 1.4 Assignment & Ordering

- **POST `/api/admin/tenants/[id]/media/assign`** — Assign media to service/product (missing)
- **DELETE `/api/admin/tenants/[id]/media/assign`** — Remove media assignment (missing)
- **POST `/api/admin/tenants/[id]/media/reorder`** — Reorder media assignments (missing)

#### 1.5 Bulk & Trash Operations

- **POST `/api/admin/tenants/[id]/media/bulk`** — Bulk delete/move media files (missing)
- **GET `/api/admin/tenants/[id]/media/trash`** — List trashed media files (missing)
- **POST `/api/admin/tenants/[id]/media/trash`** — Purge trashed files (missing)

#### 1.6 Storage Usage

- **GET `/api/admin/tenants/[id]/media/usage`** — View tenant storage usage and quota (missing)

#### Current State

Only the **GET `/api/admin/tenants/[id]/media`** route exists (`app/api/admin/tenants/[id]/media/route.ts`, 53 lines). It calls `list_media_files` RPC. All other routes above are missing and must be created to match the manager media API (`app/api/manager/media/` — 10 sub-route directories).

### 2. RPC Functions — Already Created

All 24 media management RPCs are already created in `20260330_media_management.sql` in the `public` schema. They all accept `p_tenant_id` and resolve the tenant schema internally via `SET search_path`, so they already work for both manager and admin contexts. **No additional admin wrapper RPCs are needed.**

The admin API routes (section 1) simply need to call these existing RPCs with proper `system_admin` authorization checks at the route level.

#### RPC Reference (all exist in public schema)

**File CRUD:**

- `create_media_file(p_tenant_id, p_data, p_user_id)`
- `list_media_files(p_tenant_id, p_filters, p_pagination)`
- `get_media_file(p_tenant_id, p_media_id)`
- `update_media_file(p_tenant_id, p_media_id, p_data)`
- `delete_media_file(p_tenant_id, p_media_id, p_hard_delete)`
- `bulk_delete_media_files(p_tenant_id, p_media_ids, p_hard_delete)`

**Folder CRUD:**

- `create_media_folder(p_tenant_id, p_data, p_user_id)`
- `list_media_folders(p_tenant_id, p_parent_folder_id)`
- `update_media_folder(p_tenant_id, p_folder_id, p_data)`
- `delete_media_folder(p_tenant_id, p_folder_id, p_move_files_to, p_force)`

**Category Management:**

- `list_media_categories(p_tenant_id)`
- `create_media_category(p_tenant_id, p_data, p_user_id)`
- `delete_media_category(p_tenant_id, p_category_id, p_move_files_to)`

**Assignment:**

- `assign_media_to_service(p_tenant_id, p_service_id, p_media_file_id, p_role, p_display_order, ...)`
- `assign_media_to_product(p_tenant_id, p_product_id, p_media_file_id, p_role, p_display_order, ...)`
- `remove_media_from_service(p_tenant_id, p_service_id, p_media_file_id, p_role)`
- `remove_media_from_product(p_tenant_id, p_product_id, p_media_file_id, p_role)`
- `reorder_service_media(p_tenant_id, p_service_id, p_order)`
- `reorder_product_media(p_tenant_id, p_product_id, p_order)`
- `get_service_media(p_tenant_id, p_service_id)`
- `get_product_media(p_tenant_id, p_product_id)`

**Storage Quota:**

- `check_tenant_media_quota(p_tenant_id, p_file_size)`
- `get_tenant_storage_usage(p_tenant_id)`
- `purge_trashed_media_files(p_tenant_id, p_retention_days)`

### 3. Tenant Settings — New Media Tab

Add a new **"الوسائط" (Media)** tab in the tenant settings page (`/admin/tenants/[id]`).

#### Required Changes

**3.1 Sidebar Registration** — `components/tenants/tenant-settings-sidebar.tsx`:

- Add a `media` tab entry to `TENANT_SETTINGS_CATEGORIES` under the `"catalog"` category
- Tab config: `{ id: "media", label: "الوسائط", icon: ImageIcon, permission: "tenant_settings.media" }`
- Import `ImageIcon` (or `Image`) from `lucide-react`

**3.2 Permission Key** — Add `tenant_settings.media` to the `PermissionKey` type in `lib/hooks/use-admin-permissions.ts` and register it in the permissions system.

**3.3 Page Integration** — `app/(admin)/tenants/[id]/page.tsx`:

- Add lazy import: `const MediaTab = lazy(() => import("@/components/tenants/tabs/media-tab").then(m => ({ default: m.MediaTab })))`
- Add `case "media"` to the `renderContent()` switch statement

**3.4 Tab Component** — Create `components/tenants/tabs/media-tab.tsx`:

- Render the full `MediaLibrary` component configured with `apiBasePath={/api/admin/tenants/${tenantId}/media}`
- Display tenant storage usage summary (used / quota)
- Display file counts by type
- Allow full CRUD operations (upload, edit metadata, soft-delete, folder management)
- Include storage quota configuration controls for system_admin

### 4. MediaPickerDialog / MediaLibrary — Dual-Context Support

- Update `MediaLibrary` and `MediaPickerDialog` to accept an optional `apiBasePath` prop.
  - **Manager context (default):** `/api/manager/media`
  - **Admin context:** `/api/admin/tenants/{tenantId}/media`
- Alternatively, create a context provider (`MediaApiContext`) that supplies the correct base path based on the current user role/route.
- Ensure all internal fetch calls in media components use the configured base path.
- Consider a shared `useMediaApi` hook that auto-detects context from the current route.

### 5. Admin Tenant Forms — Media Integration

Once the admin media API and dual-context picker are ready, integrate `MediaPickerDialog` into the following admin tenant forms. Each form needs its old media URL fields removed and replaced with `MediaPickerDialog`/`MediaPickerInline`.

#### 5.1 Product Modals (REQUIRED — currently inconsistent)

**`components/tenants/create-product-modal.tsx`:**

- Remove `thumbnail_url`, `images`, `video_url` from Zod schema (lines 51-57)
- Remove the manual URL input "media" tab content
- Replace with `MediaPickerDialog` for thumbnail selection and `MediaPickerInline` for gallery
- After product creation, use `assign_media_to_product` RPC to link selected media

**`components/tenants/edit-product-modal.tsx`:**

- Remove `thumbnail_url`, `images`, `video_url` from Zod schema (lines 51-57)
- Remove `thumbnail_url`, `images`, `video_url` from `Product` interface (lines 84-86)
- Remove the manual URL input "media" tab content
- Replace with `MediaPickerDialog`/`MediaPickerInline` pre-populated from `get_product_media` RPC
- On save, use `assign_media_to_product` / `remove_media_from_product` / `reorder_product_media` RPCs

#### 5.2 Service Modals (REQUIRED — currently inconsistent)

**`components/tenants/create-service-modal.tsx`:**

- Uses shared validation from `@/lib/validations/service-catalog` — update the shared schema
- Remove `thumbnail_url`, `images`, `video_url` from the shared schema
- Remove the `imageFields` field array and manual URL media tab
- Replace with `MediaPickerDialog` for thumbnail and `MediaPickerInline` for gallery
- After creation, use `assign_media_to_service` RPC to link selected media

**`components/tenants/edit-service-modal.tsx`:**

- Same shared schema updates as above
- Replace media tab with `MediaPickerDialog`/`MediaPickerInline` pre-populated from `get_service_media` RPC
- On save, use `assign_media_to_service` / `remove_media_from_service` / `reorder_service_media` RPCs

#### 5.3 Product Category Modals (CRITICAL — currently broken)

**`components/tenants/create-product-category-modal.tsx`:**

- **BUG**: Zod schema has `image_url` (line 47) but the API route (`product-categories/route.ts`) already expects `image_media_id`
- Fix: Replace `image_url: z.string().url()...` with `image_media_id: z.string().uuid().optional().nullable()`
- Replace the URL text input with `MediaPickerDialog` for single image selection
- Update payload to send `image_media_id` instead of `image_url`

**`components/tenants/edit-product-category-modal.tsx`:**

- **BUG**: Same issue — Zod schema has `image_url` (line 47), interface has `image_url` (line 64), payload sends `image_url` (line 119)
- The route already accepts `image_media_id`, so this is actively broken
- Fix: Replace `image_url` with `image_media_id` in schema, interface, and payload
- Replace URL text input with `MediaPickerDialog`

#### 5.4 Tenant Branding/Settings Forms

- **Logo** — integrate `MediaPickerDialog` for tenant logo selection
- **Favicon** — integrate `MediaPickerDialog` for favicon selection
- **OG Image** — integrate `MediaPickerDialog` for Open Graph image selection

### 6. Storage Quota Management (Admin)

- Allow system_admin to view and configure per-tenant storage quotas.
- Display storage usage in tenant overview/settings.
- Use `get_tenant_storage_usage` RPC for reading current usage.
- Use `check_tenant_media_quota` RPC for quota enforcement.
- Provide UI to adjust `max_storage_bytes` per tenant (stored in `tenants` table settings or a dedicated quota config).

---

## Current State (Completed)

The following manager-side integrations are already done:

- `manager-create-product-modal.tsx` — thumbnail + gallery picker
- `manager-edit-product-modal.tsx` — thumbnail + gallery picker
- `manager-create-service-modal.tsx` — thumbnail + gallery picker
- `manager-edit-service-modal.tsx` — thumbnail + gallery picker
- `manager-create-product-category-modal.tsx` — category image picker
- `manager-edit-product-category-modal.tsx` — category image picker

## Current State (Admin API Routes)

> **Note:** Route consistency below is assessed **post-migration** (`20260331_update_crud_rpcs_for_media_management.sql`). Pre-migration, the RPCs still reference dropped columns and will fail.

| Route                                                            | Route Status                                        | Post-Migration RPC Changes to Handle                                                                                                                                                 |
| ---------------------------------------------------------------- | --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `GET /api/admin/tenants/[id]/products`                           | Route consistent — no old media fields in schema    | `search_tenant_products` now returns `primary_image_url` instead of `thumbnail_url` — route/UI must use new field name                                                               |
| `POST /api/admin/tenants/[id]/products`                          | Route consistent — no old media fields in RPC call  | `admin_create_product` no longer accepts `p_thumbnail_url`, `p_images`, `p_video_url` — route already doesn't send them                                                              |
| `GET /api/admin/tenants/[id]/products/[productId]`               | Route consistent — uses `get_tenant_product_detail` | RPC now returns `media` array (from `product_media` junction) instead of `thumbnail_url`/`images`/`video_url` — route/UI should expose this                                          |
| `PATCH /api/admin/tenants/[id]/products/[productId]`             | Route consistent — `p_data` won't contain media     | `admin_update_product` no longer has SET clauses for media fields — route already doesn't send them                                                                                  |
| `DELETE /api/admin/tenants/[id]/products/[productId]`            | Route consistent                                    | No changes                                                                                                                                                                           |
| `GET /api/admin/tenants/[id]/product-categories`                 | Route updated — uses `image_media_id`               | `get_tenant_product_categories` now returns both `image_media_id` and resolved `image_url` (via join to `media_files`)                                                               |
| `POST /api/admin/tenants/[id]/product-categories`                | Route updated — passes `p_image_media_id`           | `admin_create_product_category` now expects `p_image_media_id` — route already sends it                                                                                              |
| `PATCH /api/admin/tenants/[id]/product-categories/[categoryId]`  | Route updated — schema has `image_media_id`         | `admin_update_product_category` SET clause now uses `image_media_id` — route already sends it                                                                                        |
| `DELETE /api/admin/tenants/[id]/product-categories/[categoryId]` | Route consistent                                    | No changes                                                                                                                                                                           |
| `GET /api/admin/tenants/[id]/services`                           | Route consistent — no old media fields              | `admin_get_tenant_services` now returns `media` array (from `service_media` junction) and drops `thumbnail_url`/`images`/`video_url`/`gallery_enabled` — route/UI should expose this |
| `POST /api/admin/tenants/[id]/services`                          | Route consistent — no media params in RPC call      | `create_service_catalog_entry` now accepts `p_is_featured`, `p_display_order`, `p_is_active` (with defaults) — route should pass these if present in the request body                |
| `PATCH /api/admin/tenants/[id]/services/[serviceId]`             | Route consistent — `p_data` won't contain media     | `admin_update_tenant_service` no longer has SET clauses for `thumbnail_url`/`images`/`video_url`/`gallery_enabled` — route already doesn't send them                                 |
| `DELETE /api/admin/tenants/[id]/services/[serviceId]`            | Route consistent                                    | No changes                                                                                                                                                                           |
| `GET /api/admin/tenants/[id]/media`                              | Exists (GET only) — incomplete                      | N/A                                                                                                                                                                                  |

---

## Review Findings — Gaps & Inconsistencies

### Critical (Runtime Breakage)

1. **`create-product-category-modal.tsx`** — Zod schema uses `image_url` but the API route already expects `image_media_id`. Submitting the form sends `image_url` which the route ignores, and `image_media_id` is never sent. **Category images cannot be set from admin UI.**

2. **`edit-product-category-modal.tsx`** — Same issue. The `ProductCategory` interface, Zod schema, and payload all reference `image_url` instead of `image_media_id`. **Editing category images is broken.**

### High Priority (Design Inconsistency with Media Management)

3. **`create-product-modal.tsx`** — Zod schema still contains `thumbnail_url`, `images` (array of URL objects), `video_url`. The "media" tab renders manual URL text inputs. These fields no longer exist on the `products` table (replaced by `product_media` junction table). The route's Zod schema correctly omits them, so these fields are silently dropped — but the UI misleads users into entering URLs that are never saved.

4. **`edit-product-modal.tsx`** — Same issue as #3. Media tab shows URL inputs for fields that no longer exist.

5. **`create-service-modal.tsx`** — Uses shared validation from `@/lib/validations/service-catalog` which still includes `thumbnail_url`, `images`, `video_url`. Has `imageFields` field array. Media tab renders URL inputs for dead fields.

6. **`edit-service-modal.tsx`** — Same issue as #5.

7. **Admin media API** — Only 1 route (GET list) exists out of ~18 needed. No upload, update, delete, folders, categories, assign, reorder, bulk, trash, or usage endpoints.

### Medium Priority (Spec & Infrastructure Gaps)

8. **No Media tab in tenant settings sidebar** — `tenant-settings-sidebar.tsx` has no `"media"` entry in `TENANT_SETTINGS_CATEGORIES`.

9. **No Media tab page integration** — `app/(admin)/tenants/[id]/page.tsx` has no lazy import for `MediaTab` and no `case "media"` in `renderContent()`.

10. **No `media-tab.tsx` component** — `components/tenants/tabs/media-tab.tsx` does not exist.

11. **No permission key** — `tenant_settings.media` is not defined in the permission system.

12. **No data migration strategy** — No plan for migrating existing `image_url` / `thumbnail_url` / `images` / `video_url` data to the new `media_files` + junction table structure for existing tenants.

### Post-Migration API Response Changes (need UI handling)

13. **Products list** — `search_tenant_products` now returns `primary_image_url` instead of `thumbnail_url`. Admin product list UI and route response mapping must use the new field name.

14. **Product detail** — `get_tenant_product_detail` now returns a `media` array (from `product_media` junction) instead of `thumbnail_url`/`images`/`video_url`. The edit product modal and product detail views must read from the `media` array.

15. **Services list** — `admin_get_tenant_services` now returns a `media` array per service (from `service_media` junction) and no longer returns `thumbnail_url`/`images`/`video_url`/`gallery_enabled`. Service list and detail UI must adapt.

16. **Service detail** — `admin_get_tenant_service_by_id` — same as #15.

17. **Product categories** — `get_tenant_product_categories` and `admin_get_product_category_by_id` now return both `image_media_id` (UUID) and resolved `image_url` (via join to `media_files`). UI can use `image_url` for display and `image_media_id` for editing.

18. **Service creation** — `create_service_catalog_entry` now accepts `p_is_featured`, `p_display_order`, `p_is_active` params. The admin services POST route should pass these fields if present in the request body (they have defaults so it's not breaking, but the UI should expose them).

19. **Knowledge base media** — The base spec (`09_Media_Management.md`) defines a `knowledge_media` junction table, but no admin RPCs, routes, or UI reference it. This should be planned as a future integration for the knowledge base admin tab.

---

## Implementation Order

### Phase 1: Fix Critical Bugs

1. Fix `create-product-category-modal.tsx` — replace `image_url` with `image_media_id` in schema, form, and payload
2. Fix `edit-product-category-modal.tsx` — same fix

### Phase 2: Admin Media API & RPC

3. Expand admin media API routes to full parity with manager media API (18 routes across 10 sub-route directories) — RPCs already exist, only routes needed

### Phase 3: UI Infrastructure

4. Add `apiBasePath` prop to `MediaLibrary` and `MediaPickerDialog` components
5. Create shared `useMediaApi` hook for context auto-detection
6. Add `tenant_settings.media` permission key to the permissions system

### Phase 4: Media Tab

7. Create `components/tenants/tabs/media-tab.tsx` component
8. Add `media` tab to `TENANT_SETTINGS_CATEGORIES` in sidebar
9. Add lazy import and switch case in tenant detail page

### Phase 5: Form Migration

10. Update `create-product-modal.tsx` — remove old media fields, integrate `MediaPickerDialog`
11. Update `edit-product-modal.tsx` — same
12. Update shared service-catalog validation schema — remove old media fields
13. Update `create-service-modal.tsx` — integrate `MediaPickerDialog`
14. Update `edit-service-modal.tsx` — same
15. Update branding/settings forms — integrate `MediaPickerDialog` for logo, favicon, OG image

### Phase 6: Storage Quota

16. Add storage quota management UI in media tab and tenant overview

---

## Notes

- **Migration dependency**: The route consistency assessments and all post-migration RPC changes described in this document depend on `20260331_update_crud_rpcs_for_media_management.sql` being applied. This migration in turn depends on `20260330_media_management.sql` (which creates the `media_files`, `media_folders`, `media_categories`, `product_media`, `service_media`, `knowledge_media` tables).
- The existing `/api/admin/tenants/[id]/media` GET route (53 lines) uses `createSupabaseServerClient` instead of `createSupabaseAdminClient` — this should be reviewed for consistency with other admin routes which use `createSupabaseAdminClient`.
- The `MediaPickerDialog` component must remain backward-compatible — existing manager usage should work without changes when `apiBasePath` is not provided.
- Phase 1 (critical bug fixes) can be done independently and immediately without waiting for the full media API.
- The shared `@/lib/validations/service-catalog` schema needs to be updated as part of Phase 5 to remove old media fields.
- Post-migration, API responses include a `media` array in product/service detail endpoints. Admin route handlers should pass this through to the UI, even before the `MediaPickerDialog` integration is complete, so that existing media data is visible.
- The `knowledge_media` junction table is created by the base migration but is not referenced by any admin routes, RPCs, or UI. Knowledge base media integration should be planned as Phase 7.
