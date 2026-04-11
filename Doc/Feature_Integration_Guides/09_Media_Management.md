# Media Management Feature — Complete Specification

> **Feature:** Centralized Media Management  
> **Priority:** High  
> **Status:** Design Phase  
> **Last Updated:** March 30, 2026  
> **Scope:** All tenants — template schema feature

---

## 1. Overview

Provide each tenant with a centralized media library where managers can upload, organize, browse, and assign media files (images, videos, documents) to services, products, user profiles, and other entities. All forms that accept media input will integrate a **Media Picker** that shows category-filtered files with options to pick existing, upload new, or paste an external URL.

### 1.1 Key Decisions

| Decision            | Choice                                             | Rationale                                                   |
| ------------------- | -------------------------------------------------- | ----------------------------------------------------------- |
| Storage bucket      | Single `tenant-media` bucket                       | Consolidate all media; old buckets deleted (no legacy data) |
| Schema location     | Template schema (cloned per tenant)                | Tenant isolation via schema-per-tenant pattern              |
| Linking strategy    | Junction tables with FK                            | Full normalization, no JSONB image arrays                   |
| Folder model        | Predefined system categories + user custom folders | Flexibility without chaos                                   |
| Video handling      | Direct Supabase Storage upload (max 100MB)         | Simplest approach, no external services                     |
| Image processing    | Store as-is (thumbnail/resize = future)            | MVP scope                                                   |
| Media picker        | Pick existing + upload new + paste external URL    | Maximum flexibility in forms                                |
| Landing page assets | Keep separate (`public.landing_page_assets`)       | Different lifecycle and access model                        |

### 1.2 Access Control

| Role              | Access Level                                |
| ----------------- | ------------------------------------------- |
| `system_admin`    | Read/browse media for ALL tenants           |
| `support_manager` | Full CRUD on own tenant media               |
| `support_agent`   | Read-only (or upload if granted by manager) |
| `customer`        | Upload own avatar only                      |

---

## 2. Database Schema

All tables below are created in the **template** schema and cloned per tenant.

### 2.1 `media_categories` — Predefined + Custom Categories

```sql
CREATE TABLE template.media_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name_ar varchar(100) NOT NULL,
  name_en varchar(100) NOT NULL,
  slug varchar(50) NOT NULL,
  description text,
  parent_id uuid REFERENCES template.media_categories(id) ON DELETE SET NULL,
  icon varchar(50),
  color varchar(20),
  is_system boolean NOT NULL DEFAULT false,
  display_order integer DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT media_categories_slug_unique UNIQUE (slug),
  CONSTRAINT media_categories_name_en_unique UNIQUE (name_en)
);

CREATE INDEX idx_media_categories_parent ON template.media_categories(parent_id);
CREATE INDEX idx_media_categories_system ON template.media_categories(is_system) WHERE is_system = true;
CREATE INDEX idx_media_categories_active ON template.media_categories(is_active) WHERE is_active = true;
```

**Seed Data (9 system categories):**

| slug                 | name_en             | name_ar               | icon             | is_system |
| -------------------- | ------------------- | --------------------- | ---------------- | --------- |
| `service_images`     | Service Images      | صور الخدمات           | `briefcase`      | true      |
| `product_images`     | Product Images      | صور المنتجات          | `shopping-bag`   | true      |
| `user_avatars`       | User Avatars        | صور المستخدمين        | `user`           | true      |
| `knowledge_docs`     | Knowledge Documents | ملفات المعرفة         | `file-text`      | true      |
| `chat_files`         | Chat Files          | ملفات المحادثات       | `message-circle` | true      |
| `ticket_attachments` | Ticket Attachments  | مرفقات التذاكر        | `paperclip`      | true      |
| `branding`           | Branding Assets     | أصول العلامة التجارية | `palette`        | true      |
| `videos`             | Videos              | فيديوهات              | `video`          | true      |
| `general`            | General             | عام                   | `folder`         | true      |

### 2.2 `media_folders` — User-Created Folders

```sql
CREATE TABLE template.media_folders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name varchar(100) NOT NULL,
  slug varchar(100) NOT NULL,
  parent_folder_id uuid REFERENCES template.media_folders(id) ON DELETE CASCADE,
  category_id uuid REFERENCES template.media_categories(id) ON DELETE SET NULL,
  description text,
  color varchar(20),
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT media_folders_unique_name_per_parent UNIQUE (parent_folder_id, slug)
);

CREATE INDEX idx_media_folders_parent ON template.media_folders(parent_folder_id);
CREATE INDEX idx_media_folders_category ON template.media_folders(category_id);
```

### 2.3 `media_files` — Central Media Registry

```sql
CREATE TABLE template.media_files (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  folder_id uuid REFERENCES template.media_folders(id) ON DELETE SET NULL,
  category_id uuid REFERENCES template.media_categories(id) ON DELETE SET NULL,
  file_name varchar(255) NOT NULL,
  original_file_name varchar(255) NOT NULL,
  file_path text,
  file_size bigint NOT NULL DEFAULT 0,
  mime_type varchar(100) NOT NULL,
  file_type varchar(20) NOT NULL DEFAULT 'image',
  width integer,
  height integer,
  duration_seconds integer,
  alt_text_ar text,
  alt_text_en text,
  title_ar varchar(255),
  title_en varchar(255),
  source_type varchar(20) NOT NULL DEFAULT 'upload',
  external_url text,
  tags text[] DEFAULT '{}',
  metadata jsonb DEFAULT '{}',
  is_public boolean NOT NULL DEFAULT false,
  is_active boolean NOT NULL DEFAULT true,
  uploaded_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,  -- NULL = active; set on soft-delete for trash/purge
  CONSTRAINT media_files_file_type_check CHECK (
    file_type IN ('image', 'video', 'document', 'audio', 'other')
  ),
  CONSTRAINT media_files_source_type_check CHECK (
    source_type IN ('upload', 'external_url')
  ),
  CONSTRAINT media_files_source_check CHECK (
    (source_type = 'upload' AND file_path IS NOT NULL) OR
    (source_type = 'external_url' AND external_url IS NOT NULL)
  ),
  CONSTRAINT media_files_file_size_check CHECK (file_size >= 0)
);

CREATE INDEX idx_media_files_folder ON template.media_files(folder_id);
CREATE INDEX idx_media_files_category ON template.media_files(category_id);
CREATE INDEX idx_media_files_file_type ON template.media_files(file_type);
CREATE INDEX idx_media_files_source_type ON template.media_files(source_type);
CREATE INDEX idx_media_files_uploaded_by ON template.media_files(uploaded_by);
CREATE INDEX idx_media_files_active ON template.media_files(is_active) WHERE is_active = true;
CREATE INDEX idx_media_files_created_at ON template.media_files(created_at DESC);
CREATE INDEX idx_media_files_deleted_at ON template.media_files(deleted_at)
  WHERE deleted_at IS NOT NULL;  -- for trash purge cron
CREATE INDEX idx_media_files_mime_type ON template.media_files(mime_type);
CREATE INDEX idx_media_files_tags ON template.media_files USING gin(tags);
CREATE INDEX idx_media_files_name_search ON template.media_files
  USING gin(to_tsvector('simple', original_file_name));
```

### 2.4 Junction Tables

#### `service_media` — service_catalog ↔ media_files

```sql
CREATE TABLE template.service_media (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  service_catalog_id uuid NOT NULL REFERENCES template.service_catalog(id) ON DELETE CASCADE,
  media_file_id uuid NOT NULL REFERENCES template.media_files(id) ON DELETE CASCADE,
  usage_type varchar(20) NOT NULL DEFAULT 'gallery',
  display_order integer NOT NULL DEFAULT 0,
  is_primary boolean NOT NULL DEFAULT false,
  alt_text_ar text,
  alt_text_en text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT service_media_usage_type_check CHECK (
    usage_type IN ('thumbnail', 'gallery', 'video', 'document')
  ),
  CONSTRAINT service_media_unique UNIQUE (service_catalog_id, media_file_id, usage_type)
);

CREATE INDEX idx_service_media_service ON template.service_media(service_catalog_id);
CREATE INDEX idx_service_media_file ON template.service_media(media_file_id);
CREATE INDEX idx_service_media_order ON template.service_media(service_catalog_id, display_order);
```

#### `product_media` — products ↔ media_files

```sql
CREATE TABLE template.product_media (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL REFERENCES template.products(id) ON DELETE CASCADE,
  media_file_id uuid NOT NULL REFERENCES template.media_files(id) ON DELETE CASCADE,
  usage_type varchar(20) NOT NULL DEFAULT 'gallery',
  display_order integer NOT NULL DEFAULT 0,
  is_primary boolean NOT NULL DEFAULT false,
  alt_text_ar text,
  alt_text_en text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT product_media_usage_type_check CHECK (
    usage_type IN ('thumbnail', 'gallery', 'video')
  ),
  CONSTRAINT product_media_unique UNIQUE (product_id, media_file_id, usage_type)
);

CREATE INDEX idx_product_media_product ON template.product_media(product_id);
CREATE INDEX idx_product_media_file ON template.product_media(media_file_id);
CREATE INDEX idx_product_media_order ON template.product_media(product_id, display_order);
```

#### `knowledge_media` — knowledge_articles ↔ media_files

```sql
CREATE TABLE template.knowledge_media (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  article_id uuid NOT NULL REFERENCES template.knowledge_articles(id) ON DELETE CASCADE,
  media_file_id uuid NOT NULL REFERENCES template.media_files(id) ON DELETE CASCADE,
  usage_type varchar(20) NOT NULL DEFAULT 'source_document',
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT knowledge_media_usage_type_check CHECK (
    usage_type IN ('source_document', 'inline_image')
  ),
  CONSTRAINT knowledge_media_unique UNIQUE (article_id, media_file_id)
);

CREATE INDEX idx_knowledge_media_article ON template.knowledge_media(article_id);
CREATE INDEX idx_knowledge_media_file ON template.knowledge_media(media_file_id);
```

### 2.5 ALTER Existing Tables

Since there is **zero legacy data**, these are clean changes:

```sql
-- product_categories: replace image_url with FK
ALTER TABLE template.product_categories
  ADD COLUMN image_media_id uuid REFERENCES template.media_files(id) ON DELETE SET NULL;
ALTER TABLE template.product_categories DROP COLUMN IF EXISTS image_url;

-- users: add avatar FK (keep avatar_url as fallback for now)
ALTER TABLE template.users
  ADD COLUMN avatar_media_id uuid REFERENCES template.media_files(id) ON DELETE SET NULL;

-- widget_config: add logo FK (keep logo_url as fallback for now)
ALTER TABLE template.widget_config
  ADD COLUMN logo_media_id uuid REFERENCES template.media_files(id) ON DELETE SET NULL;

-- service_catalog: drop JSONB image columns (no data)
ALTER TABLE template.service_catalog
  DROP COLUMN IF EXISTS images,
  DROP COLUMN IF EXISTS thumbnail_url,
  DROP COLUMN IF EXISTS video_url,
  DROP COLUMN IF EXISTS gallery_enabled;

-- products: drop JSONB image columns (no data)
ALTER TABLE template.products
  DROP COLUMN IF EXISTS images,
  DROP COLUMN IF EXISTS thumbnail_url;
```

---

## 3. Storage Architecture

### 3.1 Single Bucket: `tenant-media`

**Path format:** `{tenant_id}/{category_slug}/{uuid}-{sanitized_filename}`
**For custom folders:** `{tenant_id}/folders/{folder_id}/{uuid}-{sanitized_filename}`

### 3.2 File Size Limits

| File Type | Max Size | MIME Types                           |
| --------- | -------- | ------------------------------------ |
| Images    | 10 MB    | jpeg, png, webp, gif, svg+xml        |
| Videos    | 100 MB   | mp4, webm, quicktime                 |
| Documents | 25 MB    | pdf, docx, pptx, xlsx, txt, md, html |
| Audio     | 50 MB    | mpeg, wav, ogg, webm                 |

### 3.3 Tenant Storage Quota

Uses existing `tenants.limits->>'max_storage_gb'` (default: 10 GB). Checked before each upload via `public.check_tenant_media_quota(p_tenant_id, p_file_size)` RPC.

**Quota counts ALL files (including soft-deleted)** because soft-deleted files still consume physical storage in the bucket. Physical files are only removed when hard-deleted.

See: [09_Media_Management_RPC.md](./09_Media_Management_RPC.md) for all RPC function definitions.
See: [09_Media_Management_Storage.md](./09_Media_Management_Storage.md) for bucket creation SQL and RLS policies.

---

## 4. API Routes

```
apps/admin/app/api/
├── manager/media/
│   ├── route.ts                        # GET list, POST upload
│   ├── [mediaId]/route.ts              # GET detail, PATCH update, DELETE
│   ├── bulk/route.ts                   # POST bulk upload, DELETE bulk delete
│   ├── folders/
│   │   ├── route.ts                    # GET list, POST create
│   │   └── [folderId]/route.ts         # PATCH update, DELETE
│   ├── categories/
│   │   ├── route.ts                    # GET list, POST create
│   │   └── [categoryId]/route.ts       # PATCH update, DELETE
│   ├── assign/
│   │   ├── service/route.ts            # POST assign, DELETE remove
│   │   └── product/route.ts            # POST assign, DELETE remove
│   ├── reorder/
│   │   ├── service/route.ts            # POST reorder
│   │   └── product/route.ts            # POST reorder
│   ├── usage/route.ts                  # GET storage usage stats
│   └── trash/
│       └── route.ts                    # GET list trashed, POST restore, DELETE purge
├── admin/tenants/[id]/media/route.ts   # GET (system admin view all)
└── customer/avatar/route.ts            # POST upload avatar
```

### Key Endpoints

| Method   | Path                                | Body/Params                                                               | Description                                       |
| -------- | ----------------------------------- | ------------------------------------------------------------------------- | ------------------------------------------------- |
| `POST`   | `/api/manager/media`                | `multipart: file, category_slug, folder_id, alt_text_ar, tags`            | Upload single file                                |
| `POST`   | `/api/manager/media/bulk`           | `multipart: files[], category_slug, folder_id, folder_structure`          | Bulk/folder upload                                |
| `GET`    | `/api/manager/media`                | `?category_slug&file_type&search&folder_id&page&limit&sort_by&sort_order` | List with filters                                 |
| `GET`    | `/api/manager/media/[id]`           | —                                                                         | File detail + usage info                          |
| `PATCH`  | `/api/manager/media/[id]`           | `{alt_text_ar, tags, category_id, folder_id}`                             | Update metadata                                   |
| `DELETE` | `/api/manager/media/[id]`           | `?hard_delete=true`                                                       | Soft/hard delete (hard also removes from storage) |
| `GET`    | `/api/manager/media/trash`          | `?page&limit`                                                             | List trashed files                                |
| `POST`   | `/api/manager/media/trash`          | `{action: 'restore', media_ids: [...]}`                                   | Restore trashed files                             |
| `DELETE` | `/api/manager/media/trash`          | `{media_ids: [...]}` or `?purge_all=true`                                 | Hard-delete + remove from storage                 |
| `POST`   | `/api/manager/media/assign/service` | `{service_id, media_file_id, usage_type, display_order, is_primary}`      | Link media to service                             |
| `POST`   | `/api/manager/media/assign/product` | `{product_id, media_file_id, usage_type, display_order, is_primary}`      | Link media to product                             |

---

## 5. UI Components

### 5.1 Component Tree

```
components/media/
├── media-library.tsx              # Full-page media library
├── media-grid.tsx                 # Grid/list view of files
├── media-card.tsx                 # File card (thumbnail + info)
├── media-detail-panel.tsx         # Side panel: details, metadata, usage
├── media-upload-zone.tsx          # Drag-and-drop + click upload
├── media-bulk-upload.tsx          # Multi-file + folder upload with progress
├── media-folder-tree.tsx          # Folder navigation sidebar
├── media-category-filter.tsx      # Category tab/filter bar
├── media-picker-dialog.tsx        # Modal for picking media in forms
├── media-picker-inline.tsx        # Inline picker for form fields
├── media-storage-bar.tsx          # Storage usage progress bar
├── media-url-input.tsx            # External URL input + preview
└── index.ts
```

### 5.2 Media Picker Interface (Reusable)

```tsx
interface MediaPickerProps {
  categorySlug?: string; // Pre-filter (e.g., 'product_images')
  fileType?: "image" | "video" | "document" | "audio";
  multiple?: boolean;
  value?: string | string[]; // Selected media_file_id(s)
  onChange: (media: MediaFile | MediaFile[] | null) => void;
  allowUpload?: boolean; // default true
  allowExternalUrl?: boolean; // default true
  maxSelection?: number;
  trigger?: React.ReactNode;
}
```

### 5.3 Integration in Existing Forms

| Form                  | Category Filter  | Usage Types               |
| --------------------- | ---------------- | ------------------------- |
| Service create/edit   | `service_images` | thumbnail, gallery, video |
| Product create/edit   | `product_images` | thumbnail, gallery, video |
| Product category edit | `product_images` | icon                      |
| User profile          | `user_avatars`   | avatar                    |
| Widget config         | `branding`       | logo                      |
| Knowledge article     | `knowledge_docs` | source_document           |

### 5.4 Manager Media Page

```
apps/admin/app/(manager)/manager-media/
├── page.tsx        # Main media library page
└── layout.tsx      # Layout with sidebar
```

---

## 6. Implementation Phases

### Phase 1: Database Foundation

1. Create migration: `media_categories`, `media_folders`, `media_files` (with `deleted_at` column)
2. Create migration: `service_media`, `product_media`, `knowledge_media`
3. ALTER existing tables (drop JSONB, add FK columns)
4. Seed 9 system categories
5. Create `tenant-media` storage bucket + RLS policies
6. Create core RPC functions (24 total)
7. Delete old buckets (`attachments`, `chat-attachments`, `knowledge`)

### Phase 2: API Layer

1. Media file CRUD routes (upload, list, get, update, delete)
2. Bulk upload route
3. Folder/category CRUD routes
4. Assignment routes (service, product)
5. Storage usage route
6. **Trash routes** (list trashed, restore, purge + physical storage removal)
7. System admin + customer avatar routes
8. Physical file deletion in all hard-delete paths (`storage.remove()`)

### Phase 3: Media Library UI

1. Media library page with grid/list view
2. Folder tree sidebar + category filter tabs
3. Upload zone (drag-and-drop, multi-file, folder)
4. File detail panel + bulk operations toolbar
5. Storage usage bar (showing active, trashed, physical, quota)
6. **Trash view** with restore/purge actions

### Phase 4: Media Picker Integration

1. `MediaPickerDialog` + `MediaPickerInline` components
2. Integrate into service, product, user, widget, knowledge forms
3. Update existing RPCs to join via junction tables
4. Update customer-facing components to read from junction

### Phase 5: Automation

1. **Trash auto-purge cron** (pg_cron or Edge Function, daily, 30-day retention)
2. Storage usage alerts (optional: warn at 80%, block at 100%)

---

## 7. New Database Objects Summary

| Object             | Schema   | Type      | Purpose                                     |
| ------------------ | -------- | --------- | ------------------------------------------- |
| `media_categories` | template | table     | Predefined + custom categories              |
| `media_folders`    | template | table     | User-created folder hierarchy               |
| `media_files`      | template | table     | Central media file registry                 |
| `service_media`    | template | table     | Junction: service ↔ media                   |
| `product_media`    | template | table     | Junction: product ↔ media                   |
| `knowledge_media`  | template | table     | Junction: knowledge ↔ media                 |
| `tenant-media`     | storage  | bucket    | Single consolidated storage bucket          |
| 24 RPC functions   | public   | functions | CRUD, assignment, quota, usage, trash purge |

**Altered Tables:** `product_categories`, `users`, `widget_config`, `service_catalog`, `products`

---

## 8. Edge Cases & Safety Guards

These are critical behavioral notes that **must** be respected during implementation.

### 8.1 Soft-Delete Quota Accounting

**Problem:** If quota only counts `is_active = true` files, a user can soft-delete 5GB, re-upload 5GB, and the platform silently hosts 10GB of physical files while the DB reports only 5GB.

**Fix:** `check_tenant_media_quota` counts `SUM(file_size)` for ALL rows (active + soft-deleted) because physical storage is still consumed. The `get_tenant_storage_usage` dashboard shows both active and trashed sizes separately for transparency.

**Trash purge strategy:**

- Soft-deleted files get `deleted_at = now()` and `is_active = false`.
- A scheduled cron job (or Supabase pg_cron) runs daily: hard-deletes records where `deleted_at < now() - interval '30 days'`.
- The API route that performs the hard-delete also calls `supabase.storage.from('tenant-media').remove([filePaths])` to purge the physical files. **Must be batched** (see 8.6).
- Manager can manually empty trash (hard-delete) from the UI at any time to reclaim quota immediately.

### 8.2 Physical File Deletion (Storage ↔ Database Sync)

**Problem:** The `delete_media_file` RPC only modifies DB records. It does NOT remove the physical file from Supabase Storage.

**Fix (API-level, not DB-level):** The API route is responsible for physical deletion:

```
DELETE /api/manager/media/[id] flow:
1. Call delete_media_file RPC → get back { success, file_path, hard_deleted }
2. If hard_deleted = true AND file_path is not null:
   → supabase.storage.from('tenant-media').remove([file_path])
3. If soft-delete only: no storage action (file remains until trash purge)
```

Same applies to `bulk_delete_media_files` — the API iterates the returned `file_paths` array and removes them from storage in batches (see 8.6).

### 8.3 Public URL Exposure

**Problem:** The `tenant-media` bucket is `public: true` with a `public_read_tenant_media` RLS policy. This means **anyone with the direct URL can view any file** — the URL itself is the only access control.

**Implications:**

- This is acceptable for media intended to be displayed on public-facing pages (service images, product images, landing page content, branding).
- For **sensitive files** (knowledge docs, ticket attachments, internal chat files), this is a security consideration.
- The `tenant_users_read_media` policy only gates `.list()` calls (browsing bucket contents), not direct URL access.

**Mitigations:**

- File paths include a UUID prefix (`{uuid}-filename`), making URLs unguessable.
- For truly sensitive media, consider a future `is_private` flag that stores files in a separate **private bucket** with signed URLs.
- Document this trade-off clearly for tenant managers.

### 8.4 Folder Deletion Cascade Safety

**Problem:** `media_folders.parent_folder_id` has `ON DELETE CASCADE`. If the `delete_media_folder` RPC is bypassed (e.g., direct SQL), deleting a top-level folder will **instantly wipe the entire subfolder tree** without moving files first.

**Safeguards:**

- The RPC explicitly moves files and subfolders to `p_move_files_to` (or root) **before** deleting.
- The RPC returns `files_moved` and `subfolders_moved` counts so the API/UI can confirm.
- **UI must show a confirmation dialog** with counts: "This folder contains X files and Y subfolders. They will be moved to [target]. Continue?"
- If `p_move_files_to` is NULL, files go to root (folder_id = NULL) — they are NOT deleted.
- Consider adding a DB trigger on `media_folders` that prevents direct DELETE if the folder has children, forcing use of the RPC.

### 8.5 Storage Removal Batching

**Problem:** Supabase Edge Functions have execution timeouts (~5s synchronous, longer for background). The `supabase.storage.from('tenant-media').remove()` API also has practical limits per call. A trash purge of 10,000+ files in one shot will timeout.

**Fix:** All code paths that call `storage.remove()` must chunk file paths into batches:

```typescript
// lib/media/storage.ts
const STORAGE_REMOVE_BATCH_SIZE = 100;

export async function removeStorageFiles(
  supabase: SupabaseClient,
  filePaths: string[],
): Promise<{ removed: number; failed: string[] }> {
  const failed: string[] = [];
  let removed = 0;

  for (let i = 0; i < filePaths.length; i += STORAGE_REMOVE_BATCH_SIZE) {
    const batch = filePaths.slice(i, i + STORAGE_REMOVE_BATCH_SIZE);
    const { error } = await supabase.storage.from("tenant-media").remove(batch);
    if (error) {
      failed.push(...batch);
    } else {
      removed += batch.length;
    }
  }

  return { removed, failed };
}
```

**Applies to:**

- `DELETE /api/manager/media/[id]` (single hard-delete — typically 1 file, no batching needed)
- `DELETE /api/manager/media/bulk` (batch of file paths from `bulk_delete_media_files` RPC)
- `DELETE /api/manager/media/trash?purge_all=true` (potentially thousands of files)
- Trash auto-purge cron (calls `purge_trashed_media_files` per tenant, then batches `storage.remove()`)

### 8.6 Future Scalability Notes

**Pagination:** `list_media_files` uses OFFSET-based pagination. This is fine for typical tenant media libraries (< 10,000 files). For tenants exceeding 50,000+ files, deeper pages will degrade. Future improvement: cursor-based pagination using `(created_at, id)` as the cursor.

**Reordering:** `reorder_service_media` and `reorder_product_media` loop individual UPDATEs. This is fine for typical galleries (5-20 items). For massive galleries, optimize with a single `UPDATE ... FROM (VALUES ...) AS v(id, ord)` statement.

---

## 9. Related Documentation

- [Product & Service Display](./03_Product_Service_Display.md)
- [Landing Page System](./08_Landing_Page_Analysis.md)
- [Default Schema Tables Reference](./00_default_schema_template_tables_reference.md)
- [RPC Functions — Media Management](./09_Media_Management_RPC.md)
- [Storage Policies — Media Management](./09_Media_Management_Storage.md)
