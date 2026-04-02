# Media Management — Affected RPCs & Routes Impact Analysis

> **Date:** 2026-03-30  
> **Migration:** `20260330_media_management.sql`  
> **Scope:** Products, Services, Product Categories — CRUD RPCs + API Routes  
> **Reference Docs:** `09_Media_Management.md`, `09_Media_Management_RPC.md`, `09_Media_Management_Storage.md`

---

## 1. Migration Schema Changes Summary

### 1.1 Dropped Columns

| Table | Dropped Columns | Type |
|---|---|---|
| `service_catalog` | `images` | `jsonb` |
| `service_catalog` | `thumbnail_url` | `text` |
| `service_catalog` | `video_url` | `text` |
| `service_catalog` | `gallery_enabled` | `boolean` |
| `products` | `images` | `jsonb` |
| `products` | `thumbnail_url` | `text` |
| `product_categories` | `image_url` | `text` |

### 1.2 Added Columns

| Table | Added Column | Type | FK Target | On Delete |
|---|---|---|---|---|
| `product_categories` | `image_media_id` | `uuid` | `media_files(id)` | `SET NULL` |
| `users` | `avatar_media_id` | `uuid` | `media_files(id)` | `SET NULL` |
| `widget_config` | `logo_media_id` | `uuid` | `media_files(id)` | `SET NULL` |

### 1.3 New Junction Tables (for multi-image entities)

| Junction Table | Links | FK Behavior |
|---|---|---|
| `service_media` | `service_catalog` ↔ `media_files` | `ON DELETE CASCADE` on both FKs |
| `product_media` | `products` ↔ `media_files` | `ON DELETE CASCADE` on both FKs |
| `knowledge_media` | `knowledge_articles` ↔ `media_files` | `ON DELETE CASCADE` on both FKs |

### 1.4 New Media Assignment RPCs (already defined in migration)

These are the **new** RPCs that replace inline media columns:

| RPC | Purpose |
|---|---|
| `assign_media_to_service` | Link a media file to a service (with role + display_order) |
| `remove_media_from_service` | Unlink a media file from a service |
| `reorder_service_media` | Reorder media files for a service |
| `get_service_media` | Get all media for a service |
| `assign_media_to_product` | Link a media file to a product (with role + display_order) |
| `remove_media_from_product` | Unlink a media file from a product |
| `reorder_product_media` | Reorder media files for a product |
| `get_product_media` | Get all media for a product |

---

## 2. RPC Impact Analysis — Public Schema

### 2.1 Products RPCs

#### `admin_create_product` — BROKEN

**Status:** Will fail after migration  
**Broken columns in INSERT:** `thumbnail_url`, `images`, `video_url`  
**Broken parameters:** `p_thumbnail_url`, `p_images`, `p_video_url`

**Current code (broken part):**
```sql
INSERT INTO %I.products (
    ..., thumbnail_url, images, video_url, ...
) VALUES (
    ..., $10, $11, $12, ...
)
```

**Required changes:**
1. Remove params: `p_thumbnail_url text`, `p_images jsonb`, `p_video_url text`
2. Remove from INSERT column list: `thumbnail_url`, `images`, `video_url`
3. Remove corresponding `$N` placeholders and USING values
4. Adjust positional parameter numbering

**New media workflow:** After creating the product, the frontend calls `assign_media_to_product` separately for each media file.

---

#### `admin_update_product` — BROKEN

**Status:** Will fail if client sends `thumbnail_url`, `images`, or `video_url`  
**Broken SET clauses:**

```sql
IF p_data ? 'thumbnail_url' THEN
    v_set_clauses := array_append(v_set_clauses, format('thumbnail_url = %L', p_data->>'thumbnail_url'));
END IF;
IF p_data ? 'images' THEN
    v_set_clauses := array_append(v_set_clauses, format('images = %L::jsonb', p_data->'images'));
END IF;
IF p_data ? 'video_url' THEN
    v_set_clauses := array_append(v_set_clauses, format('video_url = %L', p_data->>'video_url'));
END IF;
```

**Required changes:**
1. Remove the 3 SET clause blocks for `thumbnail_url`, `images`, `video_url`

**New media workflow:** Media updates go through `assign_media_to_product` / `remove_media_from_product` / `reorder_product_media`.

---

#### `admin_delete_product` — OK (no changes needed)

**Status:** Safe  
**Reason:** Only does `DELETE FROM %I.products WHERE id = $1`. The `product_media` junction table has `ON DELETE CASCADE` on the `product_id` FK, so linked media references are auto-cleaned.

---

#### `search_tenant_products` — BROKEN

**Status:** Will fail after migration  
**Broken RETURNS TABLE column:** `thumbnail_url text`

```sql
RETURNS TABLE(id uuid, ..., thumbnail_url text, ...)
```

**Delegates to:** `template.search_products()` (also broken — see Section 3)

**Required changes:**
1. Remove `thumbnail_url text` from RETURNS TABLE definition
2. Update the schema-level `search_products()` function (Section 3.3)

**Optional enhancement:** Add a subquery to return primary media URL from `product_media` + `media_files`.

---

#### `get_tenant_product_detail` — BROKEN (via delegation)

**Status:** Will fail after migration  
**Delegates to:** `template.get_product_detail()` which SELECTs `p.thumbnail_url`, `p.images`, `p.video_url` (all dropped)

**Required changes:**
1. Update the schema-level `get_product_detail()` function (Section 3.2)

The public wrapper itself doesn't need structural changes — only its delegate does.

---

### 2.2 Product Categories RPCs

#### `admin_create_product_category` — BROKEN

**Status:** Will fail after migration  
**Broken column in INSERT:** `image_url` (dropped, replaced by `image_media_id`)  
**Broken parameter:** `p_image_url text`

**Current code (broken part):**
```sql
INSERT INTO %I.product_categories (
    ..., image_url, ...
) VALUES (..., $8, ...)
```

**Required changes:**
1. Rename param: `p_image_url text` → `p_image_media_id uuid DEFAULT NULL`
2. Change INSERT column: `image_url` → `image_media_id`
3. Update the USING clause accordingly

---

#### `admin_update_product_category` — BROKEN

**Status:** Will fail if client sends `image_url`  
**Broken SET clause:**

```sql
IF p_data ? 'image_url' THEN
    v_set_clauses := array_append(v_set_clauses, format('image_url = %L', p_data->>'image_url'));
END IF;
```

**Required changes:**
1. Replace the `image_url` block with `image_media_id` handling:
```sql
IF p_data ? 'image_media_id' THEN
    IF p_data->>'image_media_id' IS NULL OR p_data->>'image_media_id' = 'null' THEN
        v_set_clauses := array_append(v_set_clauses, 'image_media_id = NULL');
    ELSE
        v_set_clauses := array_append(v_set_clauses, format('image_media_id = %L::uuid', p_data->>'image_media_id'));
    END IF;
END IF;
```

---

#### `admin_delete_product_category` — OK (no changes needed)

**Status:** Safe  
**Reason:** Only does `DELETE FROM %I.product_categories WHERE id = $1`. The `image_media_id` FK has `ON DELETE SET NULL` so it doesn't block deletion.

---

#### `admin_get_product_category_by_id` — BROKEN

**Status:** Will fail after migration  
**Broken SELECT field:** `'image_url', c.image_url`

**Current code (broken part):**
```sql
jsonb_build_object(
    ...,
    'image_url', c.image_url,
    ...
)
FROM %I.product_categories c
```

**Required changes:**
1. Replace `'image_url', c.image_url` with `'image_media_id', c.image_media_id`
2. Optionally join `media_files` to also return the resolved URL:
```sql
FROM %I.product_categories c
LEFT JOIN %I.media_files mf ON c.image_media_id = mf.id
```
And add: `'image_url', mf.public_url`

---

#### `get_tenant_product_categories` — BROKEN

**Status:** Will fail after migration  
**Broken RETURNS TABLE column:** `image_url text`

```sql
RETURNS TABLE(..., image_url text, ...)
```

**Delegates to:** `template.get_product_categories()` (also broken — see Section 3.1)

**Required changes:**
1. Change `image_url text` to `image_media_id uuid` in RETURNS TABLE
2. Optionally also add `image_url text` back as a resolved URL column (from a join)
3. Update the schema-level `get_product_categories()` function (Section 3.1)

---

### 2.3 Services RPCs

#### `create_service_catalog_entry` — BROKEN (2 overloads)

**Overload 1** (15 params, no media columns) — Technically OK for now, but the API routes call Overload 2.

**Overload 2** (20 params, with media) — **BROKEN**  
**Broken columns in INSERT:** `thumbnail_url`, `images`, `video_url`, `gallery_enabled`  
**Broken parameters:** `p_thumbnail_url`, `p_images`, `p_video_url`, `p_gallery_enabled`

**Current code (broken part):**
```sql
INSERT INTO %I.service_catalog (
    ..., thumbnail_url, images, video_url, gallery_enabled, is_featured
) VALUES (
    ..., $15, $16, $17, $18, $19
)
```

**Required changes:**
1. Drop Overload 2 entirely, OR consolidate into a single function without media params
2. Remove params: `p_thumbnail_url`, `p_images`, `p_video_url`, `p_gallery_enabled`
3. Remove from INSERT: `thumbnail_url`, `images`, `video_url`, `gallery_enabled`
4. Keep `p_is_featured` (this column still exists on `service_catalog`)

**New media workflow:** After creating the service, the frontend calls `assign_media_to_service` separately.

---

#### `admin_get_tenant_services` — BROKEN

**Status:** Will fail after migration  
**Broken SELECT fields (in jsonb_agg):**

```sql
'thumbnail_url', s.thumbnail_url,
'images', s.images,
'video_url', s.video_url,
'gallery_enabled', s.gallery_enabled,
```

**Required changes:**
1. Remove those 4 fields from the `jsonb_build_object` inside `jsonb_agg`
2. Optionally add a media subquery:
```sql
'media', (
    SELECT COALESCE(jsonb_agg(jsonb_build_object(
        'id', mf.id,
        'url', mf.public_url,
        'role', sm.role,
        'display_order', sm.display_order
    ) ORDER BY sm.display_order), '[]'::jsonb)
    FROM %I.service_media sm
    JOIN %I.media_files mf ON sm.media_file_id = mf.id
    WHERE sm.service_id = s.id
)
```

---

#### `admin_get_tenant_service_by_id` — BROKEN

**Status:** Will fail after migration  
**Broken SELECT fields (same 4 columns):**

```sql
'thumbnail_url', s.thumbnail_url,
'images', s.images,
'video_url', s.video_url,
'gallery_enabled', s.gallery_enabled,
```

**Required changes:** Same as `admin_get_tenant_services` — remove those 4 fields, optionally add media subquery.

---

#### `admin_update_tenant_service` — BROKEN

**Status:** Will fail if client sends any of the 4 media fields  
**Broken SET clauses (under `-- Media columns` comment):**

```sql
IF p_data ? 'thumbnail_url' THEN
    v_set_clauses := array_append(v_set_clauses, format('thumbnail_url = %L', ...));
END IF;
IF p_data ? 'images' THEN
    v_set_clauses := array_append(v_set_clauses, format('images = %L::jsonb', ...));
END IF;
IF p_data ? 'video_url' THEN
    v_set_clauses := array_append(v_set_clauses, format('video_url = %L', ...));
END IF;
IF p_data ? 'gallery_enabled' THEN
    v_set_clauses := array_append(v_set_clauses, ...);
END IF;
```

**Required changes:**
1. Remove all 4 SET clause blocks (`thumbnail_url`, `images`, `video_url`, `gallery_enabled`)

**New media workflow:** Media updates go through `assign_media_to_service` / `remove_media_from_service` / `reorder_service_media`.

---

#### `admin_delete_tenant_service` — OK (no changes needed)

**Status:** Safe  
**Reason:** Checks ticket usage, then deletes. `service_media` junction has `ON DELETE CASCADE` on `service_id` FK.

---

## 3. RPC Impact Analysis — Template Schema

These functions live in the `template` schema and are cloned per-tenant. They are called by public-schema wrapper RPCs.

### 3.1 `template.get_product_categories` — BROKEN

**Status:** Will fail after migration  
**Called by:** `public.get_tenant_product_categories`

**Broken RETURNS TABLE column:** `image_url text`  
**Broken SELECT column:** `c.image_url`

**Current code (broken parts):**
```sql
RETURNS TABLE(
    ..., image_url text, ...
)
...
SELECT
    ..., c.image_url, ...
FROM template.product_categories c
```

**Required changes:**
1. Change RETURNS TABLE: `image_url text` → `image_media_id uuid` (optionally also add `image_url text` if resolving via join)
2. Change SELECT: `c.image_url` → `c.image_media_id`
3. Optionally join `media_files` to resolve URL:
```sql
FROM template.product_categories c
LEFT JOIN template.media_files mf ON c.image_media_id = mf.id
```
And SELECT `mf.public_url AS image_url`

---

### 3.2 `template.get_product_detail` — BROKEN

**Status:** Will fail after migration  
**Called by:** `public.get_tenant_product_detail`

**Broken SELECT fields:**
```sql
'thumbnail_url', p.thumbnail_url,
'images', p.images,
'video_url', p.video_url,
```

**Required changes:**
1. Remove `'thumbnail_url', p.thumbnail_url` from jsonb_build_object
2. Remove `'images', p.images` from jsonb_build_object
3. Remove `'video_url', p.video_url` from jsonb_build_object
4. Add media subquery to return product media:
```sql
'media', (
    SELECT COALESCE(jsonb_agg(jsonb_build_object(
        'id', mf.id,
        'url', mf.public_url,
        'file_name', mf.file_name,
        'mime_type', mf.mime_type,
        'role', pm.role,
        'display_order', pm.display_order
    ) ORDER BY pm.display_order), '[]'::jsonb)
    FROM template.product_media pm
    JOIN template.media_files mf ON pm.media_file_id = mf.id
    WHERE pm.product_id = p.id
)
```

---

### 3.3 `template.search_products` — BROKEN

**Status:** Will fail after migration  
**Called by:** `public.search_tenant_products`

**Broken RETURNS TABLE column:** `thumbnail_url text`  
**Broken SELECT column:** `p.thumbnail_url`

**Current code (broken parts):**
```sql
RETURNS TABLE(
    ..., thumbnail_url text, ...
)
...
SELECT
    ..., p.thumbnail_url, ...
FROM template.products p
```

**Required changes:**
1. Remove `thumbnail_url text` from RETURNS TABLE
2. Remove `p.thumbnail_url` from SELECT
3. Optionally add a primary image subquery:
```sql
(
    SELECT mf.public_url
    FROM template.product_media pm
    JOIN template.media_files mf ON pm.media_file_id = mf.id
    WHERE pm.product_id = p.id
    ORDER BY pm.display_order
    LIMIT 1
) AS primary_image_url
```
And add `primary_image_url text` to RETURNS TABLE

---

## 4. API Route Impact Analysis

### 4.1 Products Routes

#### `apps/admin/app/api/manager/products/route.ts`

| Method | Issue | Broken Fields |
|---|---|---|
| POST | Zod schema + RPC call params | `thumbnail_url`, `images`, `video_url` |

**Changes needed:**
1. Remove from `createProductSchema`: `thumbnail_url`, `images`, `video_url`
2. Remove from `supabase.rpc('admin_create_product', {...})`: `p_thumbnail_url`, `p_images`, `p_video_url`

---

#### `apps/admin/app/api/manager/products/[productId]/route.ts`

| Method | Issue | Broken Fields |
|---|---|---|
| PATCH | Zod schema passes dropped fields to RPC | `thumbnail_url`, `images`, `video_url` |

**Changes needed:**
1. Remove from `updateProductSchema`: `thumbnail_url`, `images`, `video_url`

---

#### `apps/admin/app/api/admin/tenants/[id]/products/route.ts`

| Method | Issue | Broken Fields |
|---|---|---|
| POST | Zod schema + RPC call params | `thumbnail_url`, `images`, `video_url` |

**Changes needed:**
1. Remove from `createProductSchema`: `thumbnail_url`, `images`, `video_url`
2. Remove from `supabase.rpc('admin_create_product', {...})`: `p_thumbnail_url`, `p_images`, `p_video_url`

---

#### `apps/admin/app/api/admin/tenants/[id]/products/[productId]/route.ts`

| Method | Issue | Broken Fields |
|---|---|---|
| PATCH | Zod schema passes dropped fields to RPC | `thumbnail_url`, `images`, `video_url` |

**Changes needed:**
1. Remove from `updateProductSchema`: `thumbnail_url`, `images`, `video_url`

---

### 4.2 Product Categories Routes

#### `apps/admin/app/api/manager/product-categories/route.ts`

| Method | Issue | Broken Fields |
|---|---|---|
| POST | Zod schema + RPC call param | `image_url` → `image_media_id` |

**Changes needed:**
1. Change in `createCategorySchema`: `image_url: z.string().url()` → `image_media_id: z.string().uuid().optional().nullable()`
2. Change in RPC call: `p_image_url: validated.image_url` → `p_image_media_id: validated.image_media_id`

---

#### `apps/admin/app/api/manager/product-categories/[categoryId]/route.ts`

| Method | Issue | Broken Fields |
|---|---|---|
| PATCH | Zod schema passes dropped field | `image_url` → `image_media_id` |

**Changes needed:**
1. Change in `updateCategorySchema`: `image_url: z.string().url()` → `image_media_id: z.string().uuid().optional().nullable()`

---

#### `apps/admin/app/api/admin/tenants/[id]/product-categories/route.ts`

| Method | Issue | Broken Fields |
|---|---|---|
| POST | Zod schema + RPC call param | `image_url` → `image_media_id` |

**Changes needed:**
1. Change in `createCategorySchema`: `image_url` → `image_media_id` (uuid)
2. Change in RPC call: `p_image_url` → `p_image_media_id`

---

#### `apps/admin/app/api/admin/tenants/[id]/product-categories/[categoryId]/route.ts`

| Method | Issue | Broken Fields |
|---|---|---|
| PATCH | Zod schema passes dropped field | `image_url` → `image_media_id` |

**Changes needed:**
1. Change in `updateCategorySchema`: `image_url` → `image_media_id` (uuid)

---

### 4.3 Services Routes

#### `apps/admin/app/api/manager/services/route.ts`

| Method | Issue | Broken Fields |
|---|---|---|
| POST | Zod schema + RPC call params | `thumbnail_url`, `images`, `video_url`, `gallery_enabled` |

**Changes needed:**
1. Remove from `createServiceSchema`: `thumbnail_url`, `images`, `video_url`, `gallery_enabled`
2. Remove from `supabase.rpc('create_service_catalog_entry', {...})`: `p_thumbnail_url`, `p_images`, `p_video_url`, `p_gallery_enabled`

---

#### `apps/admin/app/api/manager/services/[serviceId]/route.ts`

| Method | Issue | Broken Fields |
|---|---|---|
| PATCH | Zod schema passes dropped fields to RPC | `thumbnail_url`, `images`, `video_url`, `gallery_enabled` |

**Changes needed:**
1. Remove from `updateServiceSchema`: `thumbnail_url`, `images`, `video_url`, `gallery_enabled`

---

#### `apps/admin/app/api/admin/tenants/[id]/services/route.ts`

| Method | Issue | Broken Fields |
|---|---|---|
| POST | Zod schema + RPC call params | `thumbnail_url`, `images`, `video_url`, `gallery_enabled` |

**Changes needed:**
1. Remove from `createServiceSchema`: `thumbnail_url`, `images`, `video_url`, `gallery_enabled`
2. Remove from `supabase.rpc('create_service_catalog_entry', {...})`: `p_thumbnail_url`, `p_images`, `p_video_url`, `p_gallery_enabled`

---

#### `apps/admin/app/api/admin/tenants/[id]/services/[serviceId]/route.ts`

| Method | Issue | Broken Fields |
|---|---|---|
| PATCH | Zod schema passes dropped fields to RPC | `thumbnail_url`, `images`, `video_url`, `gallery_enabled` |

**Changes needed:**
1. Remove from `updateServiceSchema`: `thumbnail_url`, `images`, `video_url`, `gallery_enabled`

---

## 5. Complete Impact Matrix

### 5.1 RPCs Summary

| # | RPC Function | Schema | Status | Broken Columns | Action |
|---|---|---|---|---|---|
| 1 | `admin_create_product` | public | BROKEN | `thumbnail_url`, `images`, `video_url` | Remove media params + INSERT cols |
| 2 | `admin_update_product` | public | BROKEN | `thumbnail_url`, `images`, `video_url` | Remove 3 SET clause blocks |
| 3 | `admin_delete_product` | public | OK | — | No changes |
| 4 | `search_tenant_products` | public | BROKEN | `thumbnail_url` | Remove from RETURNS TABLE |
| 5 | `get_tenant_product_detail` | public | BROKEN | (via delegate) | Fix delegate `get_product_detail` |
| 6 | `admin_create_product_category` | public | BROKEN | `image_url` | Rename to `image_media_id` |
| 7 | `admin_update_product_category` | public | BROKEN | `image_url` | Replace SET clause with `image_media_id` |
| 8 | `admin_delete_product_category` | public | OK | — | No changes |
| 9 | `admin_get_product_category_by_id` | public | BROKEN | `image_url` | Replace SELECT field, optionally join `media_files` |
| 10 | `get_tenant_product_categories` | public | BROKEN | `image_url` | Change RETURNS TABLE col |
| 11 | `create_service_catalog_entry` (overload 2) | public | BROKEN | `thumbnail_url`, `images`, `video_url`, `gallery_enabled` | Remove media params + INSERT cols |
| 12 | `admin_get_tenant_services` | public | BROKEN | `thumbnail_url`, `images`, `video_url`, `gallery_enabled` | Remove 4 SELECT fields |
| 13 | `admin_get_tenant_service_by_id` | public | BROKEN | `thumbnail_url`, `images`, `video_url`, `gallery_enabled` | Remove 4 SELECT fields |
| 14 | `admin_update_tenant_service` | public | BROKEN | `thumbnail_url`, `images`, `video_url`, `gallery_enabled` | Remove 4 SET clause blocks |
| 15 | `admin_delete_tenant_service` | public | OK | — | No changes |
| 16 | `get_product_categories` | template | BROKEN | `image_url` | Replace RETURNS TABLE + SELECT col |
| 17 | `get_product_detail` | template | BROKEN | `thumbnail_url`, `images`, `video_url` | Remove 3 SELECT fields, add media subquery |
| 18 | `search_products` | template | BROKEN | `thumbnail_url` | Remove from RETURNS TABLE + SELECT |

**Total: 15 BROKEN / 3 OK**

### 5.2 API Routes Summary

| # | Route File | Methods Affected | Broken Fields |
|---|---|---|---|
| 1 | `manager/products/route.ts` | POST | `thumbnail_url`, `images`, `video_url` |
| 2 | `manager/products/[productId]/route.ts` | PATCH | `thumbnail_url`, `images`, `video_url` |
| 3 | `manager/services/route.ts` | POST | `thumbnail_url`, `images`, `video_url`, `gallery_enabled` |
| 4 | `manager/services/[serviceId]/route.ts` | PATCH | `thumbnail_url`, `images`, `video_url`, `gallery_enabled` |
| 5 | `manager/product-categories/route.ts` | POST | `image_url` → `image_media_id` |
| 6 | `manager/product-categories/[categoryId]/route.ts` | PATCH | `image_url` → `image_media_id` |
| 7 | `admin/tenants/[id]/products/route.ts` | POST | `thumbnail_url`, `images`, `video_url` |
| 8 | `admin/tenants/[id]/products/[productId]/route.ts` | PATCH | `thumbnail_url`, `images`, `video_url` |
| 9 | `admin/tenants/[id]/services/route.ts` | POST | `thumbnail_url`, `images`, `video_url`, `gallery_enabled` |
| 10 | `admin/tenants/[id]/services/[serviceId]/route.ts` | PATCH | `thumbnail_url`, `images`, `video_url`, `gallery_enabled` |
| 11 | `admin/tenants/[id]/product-categories/route.ts` | POST | `image_url` → `image_media_id` |
| 12 | `admin/tenants/[id]/product-categories/[categoryId]/route.ts` | PATCH | `image_url` → `image_media_id` |

**Total: 12 route files need updates**

---

## 6. Recommended Execution Order

### Phase 1: Template Schema Functions (must be first — public RPCs depend on these)
1. Update `template.get_product_categories()` — replace `image_url` with `image_media_id`
2. Update `template.get_product_detail()` — remove dropped cols, add media subquery
3. Update `template.search_products()` — remove `thumbnail_url`, optionally add primary image

### Phase 2: Public Schema RPCs — Product Categories
4. Update `admin_create_product_category()` — `image_url` → `image_media_id`
5. Update `admin_update_product_category()` — replace SET clause
6. Update `admin_get_product_category_by_id()` — replace SELECT field
7. Update `get_tenant_product_categories()` — change RETURNS TABLE

### Phase 3: Public Schema RPCs — Products
8. Update `admin_create_product()` — remove 3 media params
9. Update `admin_update_product()` — remove 3 SET clauses
10. Update `search_tenant_products()` — change RETURNS TABLE
11. (No change to `get_tenant_product_detail` — just depends on Phase 1 step 2)

### Phase 4: Public Schema RPCs — Services
12. Update/consolidate `create_service_catalog_entry()` — remove media params, drop overload 2
13. Update `admin_update_tenant_service()` — remove 4 SET clauses
14. Update `admin_get_tenant_services()` — remove 4 SELECT fields
15. Update `admin_get_tenant_service_by_id()` — remove 4 SELECT fields

### Phase 5: API Routes — Remove old media fields from Zod schemas + RPC calls
16. Update all 12 route files listed in Section 5.2

### Phase 6: Verification
17. Test all CRUD operations end-to-end
18. Verify media assignment workflow (create entity → assign media separately)
19. Verify GET endpoints return media via junction tables or resolved URLs

---

## 7. Notes

- **No data loss concern:** The migration drops columns with `DROP COLUMN IF EXISTS`, and the spec states these columns have "no data" currently.
- **Overload cleanup:** `create_service_catalog_entry` has 2 overloads. After the fix, only 1 should remain (without media params). PostgreSQL resolves overloads by argument count/types — removing the media-param overload is safe if no other callers use the 15-param version.
- **Frontend impact:** Any UI forms that currently send `thumbnail_url`, `images`, `video_url`, `gallery_enabled`, or `image_url` will need to be updated to use the new media picker + assignment flow.
- **New media routes already exist:** The `manager/media/assign/product/`, `manager/media/assign/service/`, `manager/media/reorder/product/`, `manager/media/reorder/service/` route directories are already present in the codebase.
