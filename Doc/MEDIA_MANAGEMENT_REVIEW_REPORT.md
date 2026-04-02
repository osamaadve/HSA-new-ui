# Media Management — Completeness & Consistency Review Report

**Date:** 2026-03-31  
**Scope:** 5 spec docs, 2 migrations, 26 API route files, 13 UI components, 8 form modals, live DB schema/RPC dump

---

## Executive Summary

The media management feature is **structurally complete**: all 24 RPCs, all database objects, the storage bucket + RLS policies, both manager and admin API route sets (13 routes each), 13 UI components, and form integrations are implemented. However, the review uncovered **3 critical bugs** and **1 high-severity bug** that would prevent core functionality from working at runtime, plus several medium and low-severity issues.

A second-pass review against the **live database schema and RPC dump** (`09_Media_Rpc_tables_Impact.md`) confirmed the critical bugs and uncovered additional table/RPC inconsistencies documented below.

---

## Critical Bugs

### 1. Response Format Mismatch — API Routes vs UI Client

**Severity:** 🔴 Critical — Media library never displays files  
**Files:**

- All `route.ts` files under `api/manager/media/` and `api/admin/tenants/[id]/media/`
- `components/media/media-library.tsx` (lines 111, 129, 141, 153)

**Problem:** Every API route returns `{ data: ..., meta: ... }` **without** a `success` field:

```ts
return NextResponse.json({ data: result.data, meta: result.meta });
```

But `MediaLibrary` checks `data.success` which is always `undefined` (falsy):

```ts
const data = await res.json()
if (data.success) {        // ← always false
    setFiles(data.data || [])
```

**Impact:** `fetchFiles()`, `fetchCategories()`, `fetchFolders()`, and `fetchUsage()` all silently fail. The media library renders empty.

**Fix (Option A — API side):** Add `success: true` to all JSON responses.  
**Fix (Option B — UI side):** Replace `if (data.success)` with `if (data.data)` or check `res.ok` first.

---

### 2. Wrong Column Name in Migration 2 — `sm.service_id` Should Be `sm.service_catalog_id`

**Severity:** 🔴 Critical — RPCs throw SQL error at runtime  
**File:** `supabase/migrations/20260331_update_crud_rpcs_for_media_management.sql`  
**Lines:** 988 and 1068

**Problem:** Two RPCs reference `sm.service_id` but the `service_media` table column is `service_catalog_id`:

```sql
-- admin_get_tenant_services (line 988):
WHERE sm.service_id = s.id    -- ❌ column does not exist

-- admin_get_tenant_service_by_id (line 1068):
WHERE sm.service_id = s.id    -- ❌ column does not exist
```

The correct column (used in migration 1) is `sm.service_catalog_id`.

**Fix:** Replace `sm.service_id` → `sm.service_catalog_id` on both lines.

---

### 3. Missing GET Handlers for Assigned Media

**Severity:** 🔴 Critical — Edit-mode media panel can't load existing assignments  
**Files:**

- `api/manager/media/assign/service/route.ts` — only POST + DELETE
- `api/manager/media/assign/product/route.ts` — only POST + DELETE
- `api/admin/tenants/[id]/media/assign/service/route.ts` — same
- `api/admin/tenants/[id]/media/assign/product/route.ts` — same

**Problem:** `MediaAssignmentPanel` fetches existing assignments via:

```ts
const res = await fetch(
  `${apiBasePath}/assign/${entityType}?service_id=${entityId}`,
);
```

But no GET handler exists → **405 Method Not Allowed**.

The RPCs `get_service_media` and `get_product_media` exist in migration 1 but are **not exposed** via any API route.

**Fix:** Add GET handlers to all 4 assign route files that call the corresponding RPC.

---

## Medium Issues

### 4. SQL Injection Risk in Trash Restore Handler

**Severity:** 🟡 Medium — Security vulnerability  
**Files:** `api/manager/media/trash/route.ts` (line 116), `api/admin/.../trash/route.ts` (line 106)

**Problem:** User-supplied media IDs are interpolated directly into SQL:

```ts
const mediaIdsStr = body.media_ids.map((id: string) => `'${id}'`).join(",");
// Then used in: WHERE id IN (${mediaIdsStr})
```

A malicious `media_ids` value like `"'; DROP TABLE media_files; --"` could execute arbitrary SQL.

**Fix:** Use a parameterized RPC instead of `execute_sql`, or validate each ID as a UUID before interpolation.

---

### 5. No Dedicated `list_trashed_media` RPC

**Severity:** 🟡 Medium — Architectural gap  
**Files:** Both trash route files

**Problem:** `list_media_files` always filters `WHERE is_active = true`, so the trash routes work around this by calling a raw `execute_sql` RPC. This is fragile and inconsistent with the rest of the system.

**Fix:** Add a `list_trashed_media_files(p_tenant_id, p_pagination)` RPC to migration 1 (or a new migration).

---

### 6. `MediaPickerInline` Missing `apiBasePath` Prop

**Severity:** 🟡 Medium — Design gap for admin context  
**File:** `components/media/media-picker-inline.tsx`

**Problem:** The component hardcodes the default API path (`/api/manager/media`) because it doesn't accept or pass `apiBasePath` to the inner `MediaPickerDialog`. If used in admin context, it would call the wrong API.

**Current impact:** Low — product category modals use `MediaPickerDialog` directly with `apiBasePath`, so this is not currently broken. But the component is exported and could be misused.

**Fix:** Add optional `apiBasePath` prop and pass it through to `MediaPickerDialog`.

---

## High Issues (from Live DB Verification)

### 7. `products.video_url` Column Not Dropped — Orphaned Column

**Severity:** 🟠 High — Inconsistency between `products` and `service_catalog` handling  
**File:** `supabase/migrations/20260330_media_management.sql` (STEP 5)

**Problem:** The live `template.products` table has three media columns:

- `thumbnail_url text` — **DROPPED** by migration 1 ✅
- `images jsonb` — **DROPPED** by migration 1 ✅
- `video_url text` — **NOT DROPPED** ❌

Meanwhile, `template.service_catalog` correctly drops ALL four media columns (`images`, `thumbnail_url`, `video_url`, `gallery_enabled`).

After migration 2, no RPC writes to `products.video_url` anymore (`admin_create_product` and `admin_update_product` both had their `video_url` references removed). The column is orphaned.

**Fix:** Add `DROP COLUMN IF EXISTS video_url` to the `products` ALTER TABLE in migration 1:

```sql
ALTER TABLE template.products
  DROP COLUMN IF EXISTS images,
  DROP COLUMN IF EXISTS thumbnail_url,
  DROP COLUMN IF EXISTS video_url;  -- ADD THIS
```

---

### 8. Service Listing UI Expects `primary_image_url` but RPC Returns `media[]`

**Severity:** 🟠 High — Service thumbnails won't display in listing  
**Files:**

- `components/tenants/tabs/service-catalog-tab.tsx` (references `primary_image_url`)
- `components/customer/service-card.tsx`, `components/landing/dynamic-services-section.tsx`
- `supabase/migrations/20260331_update_crud_rpcs_for_media_management.sql` (`admin_get_tenant_services`, `admin_get_tenant_service_by_id`)

**Problem:** The updated `admin_get_tenant_services` RPC (migration 2) correctly removes old media columns (`thumbnail_url`, `images`, `video_url`, `gallery_enabled`) and adds a `media` JSONB array. However, it does **not** include a derived `primary_image_url` field.

The service listing UI components all reference `row.original.primary_image_url` for thumbnails. Since the RPC returns `media[]` but no `primary_image_url`, the thumbnails will be empty.

The API route (`/api/admin/tenants/[id]/services`) passes the RPC result through with no transformation.

**Fix (Option A — RPC side):** Add a derived field to both `admin_get_tenant_services` and `admin_get_tenant_service_by_id`:

```sql
'primary_image_url', (
    SELECT CASE WHEN mf.source_type = 'external_url' THEN mf.external_url ELSE mf.file_path END
    FROM %I.service_media sm
    JOIN %I.media_files mf ON sm.media_file_id = mf.id
    WHERE sm.service_catalog_id = s.id
    ORDER BY sm.display_order
    LIMIT 1
)
```

**Fix (Option B — client side):** Derive `primary_image_url` from the `media` array in the UI.

---

## Low / Consistency Issues

### 9. `mime_type` Filter Not Exposed in API Routes

The `list_media_files` RPC supports `mime_type` filtering, but neither the manager nor admin routes extract `mime_type` from query parameters.

### 10. Bulk Delete Response Missing `success` Field

`handleBulkDelete()` in `MediaLibrary` checks `data.success`, but the bulk DELETE route returns `{ deleted, skipped }` without `success`. Same root cause as Bug #1.

### ~~11. `get_tenant_product_detail` RPC Not Updated~~ — FALSE ALARM

~~Previously flagged~~ — verified against live DB: `get_tenant_product_detail` is a thin wrapper that calls `template.get_product_detail($1)`. Since migration 2 updates the template function, the public wrapper automatically returns the updated structure. **No action needed.**

---

## Completeness Matrix

### Database Objects ✅ Complete

| Object                                     | Status |
| ------------------------------------------ | ------ |
| `media_categories` table + indexes         | ✅     |
| `media_folders` table + indexes            | ✅     |
| `media_files` table + indexes (11 indexes) | ✅     |
| `service_media` junction table             | ✅     |
| `product_media` junction table             | ✅     |
| `knowledge_media` junction table           | ✅     |
| ALTER TABLE (5 tables)                     | ✅     |
| System category seed data (9 categories)   | ✅     |

### Storage ✅ Complete

| Item                                                             | Status |
| ---------------------------------------------------------------- | ------ |
| `tenant-media` bucket                                            | ✅     |
| 6 RLS policies                                                   | ✅     |
| Old bucket cleanup (3 buckets)                                   | ✅     |
| `lib/media/constants.ts` (MIME types, size limits, path builder) | ✅     |
| `lib/media/storage.ts` (removeStorageFiles, getPublicUrl)        | ✅     |

### 24 Media RPCs ✅ Complete

All 24 RPCs from the spec are implemented in migration 1:

- File CRUD: 1-6 ✅
- Folder CRUD: 7-10 ✅
- Category Management: 11-13 ✅
- Media Assignment: 14-21 ✅
- Storage Quota: 22-24 ✅

### Updated CRUD RPCs ✅ Complete (with bug)

All RPCs from the Impact Analysis are updated in migration 2:

- Product categories (4 RPCs) ✅
- Products (4 RPCs) ✅
- Services (4 RPCs) ✅ — but `admin_get_tenant_services` and `admin_get_tenant_service_by_id` have the `service_id` column bug

### Manager API Routes ✅ Complete (with gaps)

| Route                                        | Methods            | Status         |
| -------------------------------------------- | ------------------ | -------------- |
| `/api/manager/media`                         | GET, POST          | ✅             |
| `/api/manager/media/[mediaId]`               | GET, PATCH, DELETE | ✅             |
| `/api/manager/media/bulk`                    | POST, DELETE       | ✅             |
| `/api/manager/media/categories`              | GET, POST          | ✅             |
| `/api/manager/media/categories/[categoryId]` | DELETE             | ✅             |
| `/api/manager/media/folders`                 | GET, POST          | ✅             |
| `/api/manager/media/folders/[folderId]`      | PATCH, DELETE      | ✅             |
| `/api/manager/media/assign/service`          | POST, DELETE       | ⚠️ Missing GET |
| `/api/manager/media/assign/product`          | POST, DELETE       | ⚠️ Missing GET |
| `/api/manager/media/reorder/service`         | POST               | ✅             |
| `/api/manager/media/reorder/product`         | POST               | ✅             |
| `/api/manager/media/trash`                   | GET, POST, DELETE  | ✅             |
| `/api/manager/media/usage`                   | GET                | ✅             |

### Admin API Routes ✅ Complete (mirrors manager 1:1)

All 13 admin route files perfectly mirror the manager routes with `withSystemAdminContext` + `createSupabaseAdminClient`. Same missing GET on assign routes.

### UI Components ✅ Complete

| Component                                                      | Status              |
| -------------------------------------------------------------- | ------------------- |
| `MediaLibrary` (dual mode: library/picker, `apiBasePath` prop) | ✅                  |
| `MediaGrid`                                                    | ✅                  |
| `MediaCard`                                                    | ✅                  |
| `MediaCategoryFilter`                                          | ✅                  |
| `MediaFolderTree`                                              | ✅                  |
| `MediaUploadZone`                                              | ✅                  |
| `MediaUrlInput`                                                | ✅                  |
| `MediaDetailPanel`                                             | ✅                  |
| `MediaStorageBar`                                              | ✅                  |
| `MediaPickerDialog` (supports `apiBasePath`)                   | ✅                  |
| `MediaPickerInline`                                            | ⚠️ No `apiBasePath` |
| `MediaAssignmentPanel` (supports `apiBasePath`)                | ✅                  |
| Barrel export `index.ts`                                       | ✅                  |

### Form Integrations ✅ Complete

| Form                                | Integration                            | Context                         |
| ----------------------------------- | -------------------------------------- | ------------------------------- |
| Manager: Create/Edit Product        | `MediaAssignmentPanel`                 | `/api/manager/media`            |
| Manager: Create/Edit Service        | `MediaAssignmentPanel`                 | `/api/manager/media`            |
| Admin: Create/Edit Product          | `MediaAssignmentPanel`                 | `/api/admin/tenants/[id]/media` |
| Admin: Create/Edit Service          | `MediaAssignmentPanel`                 | `/api/admin/tenants/[id]/media` |
| Admin: Create/Edit Product Category | `MediaPickerDialog` + `image_media_id` | `/api/admin/tenants/[id]/media` |
| Admin: Media Tab in Tenant Settings | `MediaLibrary`                         | `/api/admin/tenants/[id]/media` |
| Manager: Media Library Page         | `MediaLibrary`                         | `/api/manager/media`            |

---

## Live DB Verification Summary

Cross-referenced the live database dump (`09_Media_Rpc_tables_Impact.md`) against both migrations:

### Tables

| Table                         | Columns Affected                                                                        | Migration 1 Status |
| ----------------------------- | --------------------------------------------------------------------------------------- | ------------------ |
| `template.products`           | `thumbnail_url`, `images` dropped ✅; `video_url` **NOT dropped** ❌                    | Bug #7             |
| `template.product_categories` | `image_url` dropped, `image_media_id` added ✅                                          | Correct            |
| `template.service_catalog`    | All 4 media cols (`images`, `thumbnail_url`, `video_url`, `gallery_enabled`) dropped ✅ | Correct            |

### RPCs Updated in Migration 2 (verified against live state)

| RPC                                | Change                                                                      | Status    |
| ---------------------------------- | --------------------------------------------------------------------------- | --------- |
| `admin_create_product`             | Removed `p_thumbnail_url`, `p_images`, `p_video_url`                        | ✅        |
| `admin_update_product`             | Removed SET for `thumbnail_url`, `images`, `video_url`                      | ✅        |
| `admin_create_product_category`    | `p_image_url` → `p_image_media_id`                                          | ✅        |
| `admin_update_product_category`    | `image_url` → `image_media_id` SET clause                                   | ✅        |
| `admin_get_product_category_by_id` | `image_url` → `image_media_id` + resolved `image_url` via JOIN              | ✅        |
| `get_tenant_product_categories`    | RETURNS TABLE: added `image_media_id`, `image_url` resolved via template fn | ✅        |
| `search_tenant_products`           | RETURNS TABLE: `thumbnail_url` → `primary_image_url`                        | ✅        |
| `get_tenant_product_detail`        | Thin wrapper — auto-inherits template fn update                             | ✅        |
| `admin_get_tenant_services`        | Removed 4 media cols, added `media[]` — but uses `sm.service_id`            | ❌ Bug #2 |
| `admin_get_tenant_service_by_id`   | Same as above                                                               | ❌ Bug #2 |
| `admin_update_tenant_service`      | Removed SET for `thumbnail_url`, `images`, `video_url`, `gallery_enabled`   | ✅        |
| `create_service_catalog_entry`     | Both overloads dropped, new version without media params                    | ✅        |
| `template.get_product_categories`  | `image_url` → `image_media_id` + resolved via LEFT JOIN                     | ✅        |
| `template.get_product_detail`      | Removed `thumbnail_url`, `images`, `video_url`; added `media[]`             | ✅        |
| `template.search_products`         | `thumbnail_url` → `primary_image_url` via subquery                          | ✅        |

### RPCs Not Needing Updates (verified safe)

| RPC                             | Reason                                                        |
| ------------------------------- | ------------------------------------------------------------- |
| `admin_delete_product`          | Simple DELETE — CASCADE handles junction tables               |
| `admin_delete_product_category` | Simple DELETE — no media columns                              |
| `admin_delete_tenant_service`   | Checks tickets, then DELETE — CASCADE handles `service_media` |

---

## Recommended Fix Priority

1. **Bug #1** — Response format mismatch (blocks all media UI)
2. **Bug #2** — `service_id` → `service_catalog_id` (blocks service media queries)
3. **Bug #3** — Add GET handlers for assign routes (blocks edit-mode media panel)
4. **Bug #7** — Drop orphaned `products.video_url` column
5. **Bug #8** — Add `primary_image_url` to service listing RPCs
6. **Issue #4** — SQL injection in trash restore
7. **Issue #5** — Add `list_trashed_media` RPC
8. **Issue #6** — Add `apiBasePath` to `MediaPickerInline`
9. Remaining low-priority items
