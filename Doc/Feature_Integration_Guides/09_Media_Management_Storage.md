# Media Management — Storage Bucket & RLS Policies

> **Parent:** [09_Media_Management.md](./09_Media_Management.md)  
> **Last Updated:** March 30, 2026

---

## 1. Bucket Creation

```sql
-- =====================================================
-- Create the consolidated tenant-media bucket
-- =====================================================
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'tenant-media',
  'tenant-media',
  true,  -- public read for served media URLs
  104857600,  -- 100MB max (video limit)
  ARRAY[
    -- Images
    'image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/svg+xml',
    -- Videos
    'video/mp4', 'video/webm', 'video/quicktime',
    -- Documents
    'application/pdf',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'text/plain', 'text/markdown', 'text/html',
    -- Audio
    'audio/mpeg', 'audio/wav', 'audio/ogg', 'audio/webm'
  ]
);
```

---

## 2. Storage Path Convention

```
tenant-media/
└── {tenant_id}/
    ├── service_images/
    │   └── {uuid}-{sanitized_filename}
    ├── product_images/
    │   └── ...
    ├── user_avatars/
    │   └── ...
    ├── knowledge_docs/
    │   └── ...
    ├── chat_files/
    │   └── ...
    ├── ticket_attachments/
    │   └── ...
    ├── branding/
    │   └── ...
    ├── videos/
    │   └── ...
    ├── general/
    │   └── ...
    └── folders/
        └── {folder_id}/
            └── {uuid}-{sanitized_filename}
```

**Path format:** `{tenant_id}/{category_slug}/{uuid}-{sanitized_filename}`  
**Custom folders:** `{tenant_id}/folders/{folder_id}/{uuid}-{sanitized_filename}`

---

## 3. RLS Policies

Modeled after the existing `landing-page-assets` policies, adapted for the `tenant-media` bucket.

### 3.1 Public Read Access

All media served via public URLs (for landing pages, chat, etc.).

> **Security Note:** Since the bucket is `public: true` and this policy grants unrestricted SELECT, **anyone with a direct file URL can view the file**. The `tenant_users_read_media` policy (3.4) only gates `.list()` calls — it does NOT prevent direct URL access. File paths include a UUID prefix making URLs unguessable, but this is security-through-obscurity. For truly sensitive files, consider a future private bucket with signed URLs. See Edge Case 8.3 in the main spec.

```sql
CREATE POLICY "public_read_tenant_media"
  ON storage.objects FOR SELECT
  TO public
  USING (bucket_id = 'tenant-media');
```

### 3.2 System Admins: Full Access

System admins can manage media across all tenants.

```sql
CREATE POLICY "system_admins_manage_all_media"
  ON storage.objects FOR ALL
  TO authenticated
  USING (
    bucket_id = 'tenant-media'
    AND EXISTS (
      SELECT 1 FROM system_admins
      WHERE system_admins.auth_user_id = auth.uid()
      AND system_admins.is_active = true
    )
  );
```

### 3.3 Tenant Users: Upload to Own Tenant

Tenant managers/agents can upload files into their tenant's folder.

```sql
CREATE POLICY "tenant_users_upload_media"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'tenant-media'
    AND (storage.foldername(name))[1] IN (
      SELECT (user_tenant_mapping.tenant_id)::text
      FROM user_tenant_mapping
      WHERE user_tenant_mapping.user_id = auth.uid()
      AND user_tenant_mapping.is_active = true
    )
  );
```

### 3.4 Tenant Users: Read Own Tenant Media

> **Note:** This policy is effectively redundant for direct URL access (since 3.1 already grants public SELECT). It exists to gate `supabase.storage.from('tenant-media').list()` calls so tenants can only browse their own folder contents.

```sql
CREATE POLICY "tenant_users_read_media"
  ON storage.objects FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'tenant-media'
    AND (storage.foldername(name))[1] IN (
      SELECT (user_tenant_mapping.tenant_id)::text
      FROM user_tenant_mapping
      WHERE user_tenant_mapping.user_id = auth.uid()
      AND user_tenant_mapping.is_active = true
    )
  );
```

### 3.5 Tenant Users: Delete Own Tenant Media

```sql
CREATE POLICY "tenant_users_delete_media"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'tenant-media'
    AND (storage.foldername(name))[1] IN (
      SELECT (user_tenant_mapping.tenant_id)::text
      FROM user_tenant_mapping
      WHERE user_tenant_mapping.user_id = auth.uid()
      AND user_tenant_mapping.is_active = true
    )
  );
```

### 3.6 Service Role: Full Access

For edge functions and server-side operations.

```sql
CREATE POLICY "service_role_full_media_access"
  ON storage.objects FOR ALL
  TO service_role
  USING (bucket_id = 'tenant-media');
```

---

## 4. Old Buckets Cleanup

Since there is **zero legacy data**, the following buckets are consolidated into `tenant-media`. The `landing-page-assets` bucket and its policies are **kept separate** (per design decision Q3.4).

```sql
-- Remove old bucket policies for buckets being deleted
DROP POLICY IF EXISTS "Authenticated users can read from knowledge bucket" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users can upload to knowledge bucket" ON storage.objects;
DROP POLICY IF EXISTS "Service role full access to knowledge bucket" ON storage.objects;

-- Delete old buckets that are being consolidated (no data)
DELETE FROM storage.buckets WHERE id = 'attachments';
DELETE FROM storage.buckets WHERE id = 'chat-attachments';
DELETE FROM storage.buckets WHERE id = 'knowledge';

-- KEEP: landing-page-assets bucket and its policies (separate system)
```

---

## 5. File Size Limits (Application-Level)

While the bucket allows up to 100MB (for video), the API layer enforces per-type limits:

| File Type | Max Size | Validated In            |
| --------- | -------- | ----------------------- |
| Images    | 10 MB    | API route before upload |
| Videos    | 100 MB   | API route before upload |
| Documents | 25 MB    | API route before upload |
| Audio     | 50 MB    | API route before upload |

```typescript
// lib/media/constants.ts
export const MEDIA_SIZE_LIMITS = {
  image: 10 * 1024 * 1024, // 10MB
  video: 100 * 1024 * 1024, // 100MB
  document: 25 * 1024 * 1024, // 25MB
  audio: 50 * 1024 * 1024, // 50MB
} as const;

export const MEDIA_MIME_TYPES = {
  image: [
    "image/jpeg",
    "image/png",
    "image/webp",
    "image/gif",
    "image/svg+xml",
  ],
  video: ["video/mp4", "video/webm", "video/quicktime"],
  document: [
    "application/pdf",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "text/plain",
    "text/markdown",
    "text/html",
  ],
  audio: ["audio/mpeg", "audio/wav", "audio/ogg", "audio/webm"],
} as const;

export function getFileType(
  mimeType: string,
): "image" | "video" | "document" | "audio" | "other" {
  for (const [type, mimes] of Object.entries(MEDIA_MIME_TYPES)) {
    if ((mimes as readonly string[]).includes(mimeType)) {
      return type as "image" | "video" | "document" | "audio";
    }
  }
  return "other";
}

export function getMaxFileSize(mimeType: string): number {
  const type = getFileType(mimeType);
  return MEDIA_SIZE_LIMITS[type] ?? MEDIA_SIZE_LIMITS.document;
}
```

---

## 6. Tenant Storage Quota

Uses existing `tenants.limits->>'max_storage_gb'` field (default: `10`).

Checked before every upload via `public.check_tenant_media_quota(p_tenant_id, p_file_size)`.

**Quota counts ALL uploaded files (active + soft-deleted)** because soft-deleted files still occupy physical storage. External URL files are excluded from quota.

### Upload Flow

```
1. Client sends file to API route
2. API validates file type + per-type size limit
3. API calls check_tenant_media_quota RPC
4. If within_quota = false → return 429 with usage info
5. If within_quota = true → proceed with storage upload
6. Upload to tenant-media bucket: {tenant_id}/{category_slug}/{uuid}-{filename}
7. Call create_media_file RPC to register in DB
8. Return media file record to client
```

### Delete Flow (Physical File Sync)

```
Soft Delete:
1. API calls delete_media_file RPC (hard_delete = false)
2. RPC sets is_active = false, deleted_at = now()
3. NO storage action — file remains in bucket (still counted toward quota)
4. File appears in "Trash" view in UI

Hard Delete (manual or trash purge):
1. API calls delete_media_file RPC (hard_delete = true)
   — OR purge_trashed_media_files for batch cleanup
2. RPC deletes DB record + cleans junction references
3. RPC returns file_path(s)
4. API calls supabase.storage.from('tenant-media').remove([filePaths])
5. Physical storage freed → quota reclaimed

Trash Auto-Purge (daily cron):
1. pg_cron or Edge Function calls purge_trashed_media_files(tenant_id, 30)
2. Purges records where deleted_at < now() - 30 days
3. Returned file_paths are removed from storage
```

### Storage Usage Dashboard

The `get_tenant_storage_usage` RPC provides:

- **Active:** file count + bytes (what the user sees)
- **Trashed:** file count + bytes (soft-deleted, still in storage)
- **Physical:** total bytes on storage (quota basis = active + trashed uploads)
- **Quota:** max bytes + usage percentage
- **Breakdown by type:** image, video, document, audio (active only)
- **Breakdown by category:** service_images, product_images, etc. (active only)
