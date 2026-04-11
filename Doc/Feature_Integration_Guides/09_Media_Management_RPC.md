# Media Management — RPC Functions Reference

> **Parent:** [09_Media_Management.md](./09_Media_Management.md)  
> **Last Updated:** March 30, 2026

---

## Overview

All RPCs follow the platform's existing pattern: `public.function_name(p_tenant_id, ...)` which internally resolves the tenant schema via `EXECUTE format(...)`. Total: **24 RPC functions**.

| #   | Function                    | Category    |
| --- | --------------------------- | ----------- |
| 1   | `create_media_file`         | File CRUD   |
| 2   | `list_media_files`          | File CRUD   |
| 3   | `get_media_file`            | File CRUD   |
| 4   | `update_media_file`         | File CRUD   |
| 5   | `delete_media_file`         | File CRUD   |
| 6   | `bulk_delete_media_files`   | File CRUD   |
| 7   | `create_media_folder`       | Folder CRUD |
| 8   | `list_media_folders`        | Folder CRUD |
| 9   | `update_media_folder`       | Folder CRUD |
| 10  | `delete_media_folder`       | Folder CRUD |
| 11  | `list_media_categories`     | Category    |
| 12  | `create_media_category`     | Category    |
| 13  | `delete_media_category`     | Category    |
| 14  | `assign_media_to_service`   | Assignment  |
| 15  | `assign_media_to_product`   | Assignment  |
| 16  | `remove_media_from_service` | Assignment  |
| 17  | `remove_media_from_product` | Assignment  |
| 18  | `reorder_service_media`     | Assignment  |
| 19  | `reorder_product_media`     | Assignment  |
| 20  | `get_service_media`         | Assignment  |
| 21  | `get_product_media`         | Assignment  |
| 22  | `check_tenant_media_quota`  | Storage     |
| 23  | `get_tenant_storage_usage`  | Storage     |
| 24  | `purge_trashed_media_files` | Storage     |

---

## 1. File CRUD

### 1.1 `create_media_file`

Registers an uploaded file (or external URL) in the media registry.

```sql
CREATE OR REPLACE FUNCTION public.create_media_file(
  p_tenant_id uuid,
  p_data jsonb,
  p_user_id uuid
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE
  v_schema text;
  v_result jsonb;
  v_media_id uuid;
BEGIN
  SELECT schema_name INTO v_schema FROM public.tenants WHERE id = p_tenant_id;
  IF v_schema IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Tenant not found');
  END IF;

  EXECUTE format($q$
    INSERT INTO %I.media_files (
      folder_id, category_id, file_name, original_file_name,
      file_path, file_size, mime_type, file_type,
      width, height, duration_seconds,
      alt_text_ar, alt_text_en, title_ar, title_en,
      source_type, external_url,
      tags, metadata, is_public, uploaded_by
    ) VALUES (
      ($1->>'folder_id')::uuid,
      ($1->>'category_id')::uuid,
      $1->>'file_name',
      $1->>'original_file_name',
      $1->>'file_path',
      ($1->>'file_size')::bigint,
      $1->>'mime_type',
      COALESCE($1->>'file_type', 'image'),
      ($1->>'width')::integer,
      ($1->>'height')::integer,
      ($1->>'duration_seconds')::integer,
      $1->>'alt_text_ar',
      $1->>'alt_text_en',
      $1->>'title_ar',
      $1->>'title_en',
      COALESCE($1->>'source_type', 'upload'),
      $1->>'external_url',
      COALESCE(ARRAY(SELECT jsonb_array_elements_text($1->'tags')), '{}'),
      COALESCE($1->'metadata', '{}'),
      COALESCE(($1->>'is_public')::boolean, false),
      $2
    )
    RETURNING id
  $q$, v_schema)
  USING p_data, p_user_id
  INTO v_media_id;

  EXECUTE format($q$
    SELECT to_jsonb(m.*) || jsonb_build_object(
      'category_name_en', c.name_en,
      'category_name_ar', c.name_ar,
      'category_slug', c.slug,
      'folder_name', f.name
    )
    FROM %I.media_files m
    LEFT JOIN %I.media_categories c ON c.id = m.category_id
    LEFT JOIN %I.media_folders f ON f.id = m.folder_id
    WHERE m.id = $1
  $q$, v_schema, v_schema, v_schema)
  USING v_media_id
  INTO v_result;

  RETURN jsonb_build_object('success', true, 'data', v_result);
END;
$$;
```

**`p_data` fields:**

| Field                | Type        | Required          | Notes                                                         |
| -------------------- | ----------- | ----------------- | ------------------------------------------------------------- |
| `file_name`          | text        | yes               | Sanitized storage name                                        |
| `original_file_name` | text        | yes               | Original from device                                          |
| `file_path`          | text        | yes (if upload)   | Storage path                                                  |
| `file_size`          | bigint      | yes               | Bytes                                                         |
| `mime_type`          | text        | yes               | e.g. `image/jpeg`                                             |
| `file_type`          | text        | no                | Default `image`. One of: image, video, document, audio, other |
| `source_type`        | text        | no                | Default `upload`. One of: upload, external_url                |
| `external_url`       | text        | yes (if external) | Pasted URL                                                    |
| `category_id`        | uuid        | no                | Category FK                                                   |
| `folder_id`          | uuid        | no                | Folder FK                                                     |
| `alt_text_ar`        | text        | no                | Arabic alt text                                               |
| `alt_text_en`        | text        | no                | English alt text                                              |
| `title_ar`           | text        | no                | Arabic title                                                  |
| `title_en`           | text        | no                | English title                                                 |
| `width`              | int         | no                | Image/video width                                             |
| `height`             | int         | no                | Image/video height                                            |
| `duration_seconds`   | int         | no                | Video/audio duration                                          |
| `tags`               | json array  | no                | `["tag1", "tag2"]`                                            |
| `metadata`           | json object | no                | Extra metadata                                                |
| `is_public`          | boolean     | no                | Default false                                                 |

---

### 1.2 `list_media_files`

Lists media files with filters, search, and pagination.

```sql
CREATE OR REPLACE FUNCTION public.list_media_files(
  p_tenant_id uuid,
  p_filters jsonb DEFAULT '{}',
  p_pagination jsonb DEFAULT '{"page": 1, "limit": 50}'
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE
  v_schema text;
  v_where text := 'WHERE m.is_active = true';
  v_result jsonb;
  v_total bigint;
  v_limit int := LEAST(COALESCE((p_pagination->>'limit')::int, 50), 100);
  v_offset int := (COALESCE((p_pagination->>'page')::int, 1) - 1) * v_limit;
  v_sort text := COALESCE(p_filters->>'sort_by', 'created_at');
  v_order text := COALESCE(p_filters->>'sort_order', 'desc');
BEGIN
  SELECT schema_name INTO v_schema FROM public.tenants WHERE id = p_tenant_id;
  IF v_schema IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Tenant not found');
  END IF;

  -- Build WHERE from filters
  IF p_filters->>'category_id' IS NOT NULL THEN
    v_where := v_where || format(' AND m.category_id = %L::uuid', p_filters->>'category_id');
  END IF;
  IF p_filters->>'category_slug' IS NOT NULL THEN
    v_where := v_where || format(' AND c.slug = %L', p_filters->>'category_slug');
  END IF;
  IF p_filters->>'folder_id' IS NOT NULL THEN
    v_where := v_where || format(' AND m.folder_id = %L::uuid', p_filters->>'folder_id');
  END IF;
  IF p_filters->>'file_type' IS NOT NULL THEN
    v_where := v_where || format(' AND m.file_type = %L', p_filters->>'file_type');
  END IF;
  IF p_filters->>'mime_type' IS NOT NULL THEN
    v_where := v_where || format(' AND m.mime_type = %L', p_filters->>'mime_type');
  END IF;
  IF p_filters->>'search' IS NOT NULL THEN
    v_where := v_where || format(
      ' AND (m.original_file_name ILIKE %L OR m.title_ar ILIKE %L OR m.title_en ILIKE %L)',
      '%%' || (p_filters->>'search') || '%%',
      '%%' || (p_filters->>'search') || '%%',
      '%%' || (p_filters->>'search') || '%%'
    );
  END IF;
  IF p_filters->>'uploaded_by' IS NOT NULL THEN
    v_where := v_where || format(' AND m.uploaded_by = %L::uuid', p_filters->>'uploaded_by');
  END IF;
  IF p_filters->>'source_type' IS NOT NULL THEN
    v_where := v_where || format(' AND m.source_type = %L', p_filters->>'source_type');
  END IF;

  -- Validate sort
  IF v_sort NOT IN ('created_at', 'file_size', 'original_file_name', 'file_type', 'updated_at') THEN
    v_sort := 'created_at';
  END IF;
  IF v_order NOT IN ('asc', 'desc') THEN
    v_order := 'desc';
  END IF;

  -- Count
  EXECUTE format($q$
    SELECT COUNT(*)
    FROM %I.media_files m
    LEFT JOIN %I.media_categories c ON c.id = m.category_id
    %s
  $q$, v_schema, v_schema, v_where)
  INTO v_total;

  -- Paginated results
  EXECUTE format($q$
    SELECT COALESCE(jsonb_agg(row_data), '[]'::jsonb)
    FROM (
      SELECT to_jsonb(m.*) || jsonb_build_object(
        'category_name_en', c.name_en,
        'category_name_ar', c.name_ar,
        'category_slug', c.slug,
        'category_icon', c.icon,
        'folder_name', f.name
      ) AS row_data
      FROM %I.media_files m
      LEFT JOIN %I.media_categories c ON c.id = m.category_id
      LEFT JOIN %I.media_folders f ON f.id = m.folder_id
      %s
      ORDER BY m.%I %s
      LIMIT $1 OFFSET $2
    ) sub
  $q$, v_schema, v_schema, v_schema, v_where, v_sort, v_order)
  USING v_limit, v_offset
  INTO v_result;

  RETURN jsonb_build_object(
    'success', true,
    'data', v_result,
    'meta', jsonb_build_object(
      'total', v_total,
      'page', COALESCE((p_pagination->>'page')::int, 1),
      'limit', v_limit,
      'total_pages', CEIL(v_total::numeric / v_limit)
    )
  );
END;
$$;
```

**Filter fields (`p_filters`):**

| Field           | Type | Description                                                      |
| --------------- | ---- | ---------------------------------------------------------------- |
| `category_id`   | uuid | Filter by category                                               |
| `category_slug` | text | Filter by category slug                                          |
| `folder_id`     | uuid | Filter by folder                                                 |
| `file_type`     | text | image, video, document, audio                                    |
| `mime_type`     | text | Exact MIME type                                                  |
| `search`        | text | Search filename, title_ar, title_en                              |
| `uploaded_by`   | uuid | Filter by uploader                                               |
| `source_type`   | text | upload or external_url                                           |
| `sort_by`       | text | created_at, file_size, original_file_name, file_type, updated_at |
| `sort_order`    | text | asc or desc                                                      |

---

### 1.3 `get_media_file`

Returns single file with full metadata and usage references.

```sql
CREATE OR REPLACE FUNCTION public.get_media_file(
  p_tenant_id uuid,
  p_media_id uuid
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE
  v_schema text;
  v_result jsonb;
BEGIN
  SELECT schema_name INTO v_schema FROM public.tenants WHERE id = p_tenant_id;
  IF v_schema IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Tenant not found');
  END IF;

  EXECUTE format($q$
    SELECT to_jsonb(m.*) || jsonb_build_object(
      'category_name_en', c.name_en,
      'category_name_ar', c.name_ar,
      'category_slug', c.slug,
      'folder_name', f.name,
      'usage', jsonb_build_object(
        'services', (
          SELECT COALESCE(jsonb_agg(jsonb_build_object(
            'service_id', sm.service_catalog_id,
            'usage_type', sm.usage_type,
            'service_name', sc.service_name_ar
          )), '[]')
          FROM %I.service_media sm
          JOIN %I.service_catalog sc ON sc.id = sm.service_catalog_id
          WHERE sm.media_file_id = m.id
        ),
        'products', (
          SELECT COALESCE(jsonb_agg(jsonb_build_object(
            'product_id', pm.product_id,
            'usage_type', pm.usage_type,
            'product_name', p.name_ar
          )), '[]')
          FROM %I.product_media pm
          JOIN %I.products p ON p.id = pm.product_id
          WHERE pm.media_file_id = m.id
        ),
        'knowledge', (
          SELECT COALESCE(jsonb_agg(jsonb_build_object(
            'article_id', km.article_id,
            'usage_type', km.usage_type,
            'article_title', ka.title
          )), '[]')
          FROM %I.knowledge_media km
          JOIN %I.knowledge_articles ka ON ka.id = km.article_id
          WHERE km.media_file_id = m.id
        )
      )
    )
    FROM %I.media_files m
    LEFT JOIN %I.media_categories c ON c.id = m.category_id
    LEFT JOIN %I.media_folders f ON f.id = m.folder_id
    WHERE m.id = $1 AND m.is_active = true
  $q$, v_schema, v_schema, v_schema, v_schema, v_schema, v_schema, v_schema, v_schema)
  USING p_media_id
  INTO v_result;

  IF v_result IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Media file not found');
  END IF;

  RETURN jsonb_build_object('success', true, 'data', v_result);
END;
$$;
```

---

### 1.4 `update_media_file`

Updates metadata fields only (not file content).

```sql
CREATE OR REPLACE FUNCTION public.update_media_file(
  p_tenant_id uuid,
  p_media_id uuid,
  p_data jsonb
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE
  v_schema text;
  v_set_parts text[] := '{}';
  v_key text;
  v_allowed_keys text[] := ARRAY[
    'folder_id', 'category_id', 'alt_text_ar', 'alt_text_en',
    'title_ar', 'title_en', 'tags', 'is_public', 'metadata'
  ];
  v_result jsonb;
BEGIN
  SELECT schema_name INTO v_schema FROM public.tenants WHERE id = p_tenant_id;
  IF v_schema IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Tenant not found');
  END IF;

  FOR v_key IN SELECT jsonb_object_keys(p_data)
  LOOP
    IF v_key = ANY(v_allowed_keys) THEN
      IF v_key IN ('folder_id', 'category_id') THEN
        IF p_data->>v_key IS NULL OR p_data->>v_key = 'null' THEN
          v_set_parts := array_append(v_set_parts, format('%I = NULL', v_key));
        ELSE
          v_set_parts := array_append(v_set_parts, format('%I = %L::uuid', v_key, p_data->>v_key));
        END IF;
      ELSIF v_key = 'tags' THEN
        v_set_parts := array_append(v_set_parts,
          format('%I = ARRAY(SELECT jsonb_array_elements_text(%L::jsonb))', v_key, p_data->v_key));
      ELSIF v_key = 'is_public' THEN
        v_set_parts := array_append(v_set_parts, format('%I = %L::boolean', v_key, p_data->>v_key));
      ELSIF v_key = 'metadata' THEN
        v_set_parts := array_append(v_set_parts, format('%I = %I || %L::jsonb', v_key, v_key, p_data->v_key));
      ELSE
        v_set_parts := array_append(v_set_parts, format('%I = %L', v_key, p_data->>v_key));
      END IF;
    END IF;
  END LOOP;

  IF array_length(v_set_parts, 1) IS NULL OR array_length(v_set_parts, 1) = 0 THEN
    RETURN jsonb_build_object('success', false, 'error', 'No valid fields to update');
  END IF;

  EXECUTE format($q$
    UPDATE %I.media_files
    SET %s, updated_at = now()
    WHERE id = $1 AND is_active = true
    RETURNING to_jsonb(media_files.*)
  $q$, v_schema, array_to_string(v_set_parts, ', '))
  USING p_media_id
  INTO v_result;

  IF v_result IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Media file not found');
  END IF;

  RETURN jsonb_build_object('success', true, 'data', v_result);
END;
$$;
```

---

### 1.5 `delete_media_file`

Soft deletes by default (sets `is_active = false` and `deleted_at = now()`). Hard delete removes junction references + DB record. **The API route is responsible for removing the physical file from storage** (see Section 8.2 of main spec).

```sql
CREATE OR REPLACE FUNCTION public.delete_media_file(
  p_tenant_id uuid,
  p_media_id uuid,
  p_hard_delete boolean DEFAULT false
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE
  v_schema text;
  v_file_path text;
  v_source_type text;
  v_usage_count int;
BEGIN
  SELECT schema_name INTO v_schema FROM public.tenants WHERE id = p_tenant_id;
  IF v_schema IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Tenant not found');
  END IF;

  -- Get file path, source type, and usage count
  EXECUTE format($q$
    SELECT
      m.file_path,
      m.source_type,
      (SELECT COUNT(*) FROM %I.service_media WHERE media_file_id = $1) +
      (SELECT COUNT(*) FROM %I.product_media WHERE media_file_id = $1) +
      (SELECT COUNT(*) FROM %I.knowledge_media WHERE media_file_id = $1)
    FROM %I.media_files m WHERE m.id = $1
  $q$, v_schema, v_schema, v_schema, v_schema)
  USING p_media_id
  INTO v_file_path, v_source_type, v_usage_count;

  IF v_file_path IS NULL AND v_source_type IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Media file not found');
  END IF;

  -- Block soft delete if in use (unless forcing hard delete)
  IF v_usage_count > 0 AND NOT p_hard_delete THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', 'Media file is in use',
      'usage_count', v_usage_count,
      'hint', 'Use hard_delete=true to force delete and remove all references'
    );
  END IF;

  IF p_hard_delete THEN
    -- Remove all junction references first
    EXECUTE format('DELETE FROM %I.service_media WHERE media_file_id = $1', v_schema) USING p_media_id;
    EXECUTE format('DELETE FROM %I.product_media WHERE media_file_id = $1', v_schema) USING p_media_id;
    EXECUTE format('DELETE FROM %I.knowledge_media WHERE media_file_id = $1', v_schema) USING p_media_id;
    -- Also clear any direct FK references
    EXECUTE format('UPDATE %I.product_categories SET image_media_id = NULL WHERE image_media_id = $1', v_schema) USING p_media_id;
    EXECUTE format('UPDATE %I.users SET avatar_media_id = NULL WHERE avatar_media_id = $1', v_schema) USING p_media_id;
    EXECUTE format('UPDATE %I.widget_config SET logo_media_id = NULL WHERE logo_media_id = $1', v_schema) USING p_media_id;
    -- Hard delete the record
    EXECUTE format('DELETE FROM %I.media_files WHERE id = $1', v_schema) USING p_media_id;
  ELSE
    -- Soft delete: mark inactive + set deleted_at for trash purge
    EXECUTE format($q$
      UPDATE %I.media_files
      SET is_active = false, deleted_at = now(), updated_at = now()
      WHERE id = $1
    $q$, v_schema) USING p_media_id;
  END IF;

  RETURN jsonb_build_object(
    'success', true,
    'file_path', v_file_path,      -- API uses this to remove from storage
    'hard_deleted', p_hard_delete,
    'source_type', v_source_type   -- external_url files have no storage file
  );
END;
$$;
```

> **Important:** After calling this RPC, the API route **must** call `supabase.storage.from('tenant-media').remove([file_path])` if `hard_deleted = true` AND `source_type = 'upload'` AND `file_path` is not null.

---

### 1.6 `bulk_delete_media_files`

```sql
CREATE OR REPLACE FUNCTION public.bulk_delete_media_files(
  p_tenant_id uuid,
  p_media_ids uuid[],
  p_hard_delete boolean DEFAULT false
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE
  v_deleted int := 0;
  v_skipped int := 0;
  v_file_paths text[] := '{}';
  v_id uuid;
  v_result jsonb;
BEGIN
  FOREACH v_id IN ARRAY p_media_ids
  LOOP
    v_result := public.delete_media_file(p_tenant_id, v_id, p_hard_delete);
    IF (v_result->>'success')::boolean THEN
      v_deleted := v_deleted + 1;
      IF v_result->>'file_path' IS NOT NULL THEN
        v_file_paths := array_append(v_file_paths, v_result->>'file_path');
      END IF;
    ELSE
      v_skipped := v_skipped + 1;
    END IF;
  END LOOP;

  RETURN jsonb_build_object(
    'success', true,
    'deleted', v_deleted,
    'skipped', v_skipped,
    'file_paths', to_jsonb(v_file_paths)
  );
END;
$$;
```

---

## 2. Folder CRUD

### 2.1 `create_media_folder`

```sql
CREATE OR REPLACE FUNCTION public.create_media_folder(
  p_tenant_id uuid,
  p_data jsonb,
  p_user_id uuid
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE
  v_schema text;
  v_result jsonb;
  v_slug text;
BEGIN
  SELECT schema_name INTO v_schema FROM public.tenants WHERE id = p_tenant_id;
  IF v_schema IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Tenant not found');
  END IF;

  v_slug := lower(regexp_replace(COALESCE(p_data->>'name', ''), '[^a-zA-Z0-9\-]', '_', 'g'));

  EXECUTE format($q$
    INSERT INTO %I.media_folders (name, slug, parent_folder_id, category_id, description, color, created_by)
    VALUES ($1->>'name', $2, ($1->>'parent_folder_id')::uuid, ($1->>'category_id')::uuid,
            $1->>'description', $1->>'color', $3)
    RETURNING to_jsonb(media_folders.*)
  $q$, v_schema)
  USING p_data, v_slug, p_user_id
  INTO v_result;

  RETURN jsonb_build_object('success', true, 'data', v_result);
EXCEPTION
  WHEN unique_violation THEN
    RETURN jsonb_build_object('success', false, 'error', 'Folder name already exists at this level');
END;
$$;
```

### 2.2 `list_media_folders`

```sql
CREATE OR REPLACE FUNCTION public.list_media_folders(
  p_tenant_id uuid,
  p_parent_folder_id uuid DEFAULT NULL
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE
  v_schema text;
  v_result jsonb;
BEGIN
  SELECT schema_name INTO v_schema FROM public.tenants WHERE id = p_tenant_id;
  IF v_schema IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Tenant not found');
  END IF;

  EXECUTE format($q$
    SELECT COALESCE(jsonb_agg(
      to_jsonb(f.*) || jsonb_build_object(
        'file_count', (SELECT COUNT(*) FROM %I.media_files mf
                       WHERE mf.folder_id = f.id AND mf.is_active = true),
        'subfolder_count', (SELECT COUNT(*) FROM %I.media_folders sf
                            WHERE sf.parent_folder_id = f.id),
        'category_name', c.name_en
      )
      ORDER BY f.name
    ), '[]'::jsonb)
    FROM %I.media_folders f
    LEFT JOIN %I.media_categories c ON c.id = f.category_id
    WHERE ($1::uuid IS NULL AND f.parent_folder_id IS NULL)
       OR f.parent_folder_id = $1
  $q$, v_schema, v_schema, v_schema, v_schema)
  USING p_parent_folder_id
  INTO v_result;

  RETURN jsonb_build_object('success', true, 'data', v_result);
END;
$$;
```

### 2.3 `update_media_folder`

```sql
CREATE OR REPLACE FUNCTION public.update_media_folder(
  p_tenant_id uuid,
  p_folder_id uuid,
  p_data jsonb
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE
  v_schema text;
  v_result jsonb;
BEGIN
  SELECT schema_name INTO v_schema FROM public.tenants WHERE id = p_tenant_id;
  IF v_schema IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Tenant not found');
  END IF;

  EXECUTE format($q$
    UPDATE %I.media_folders SET
      name = COALESCE($2->>'name', name),
      slug = COALESCE(
        lower(regexp_replace(COALESCE($2->>'name', name), '[^a-zA-Z0-9\-]', '_', 'g')),
        slug
      ),
      description = COALESCE($2->>'description', description),
      color = COALESCE($2->>'color', color),
      category_id = CASE WHEN $2 ? 'category_id' THEN ($2->>'category_id')::uuid ELSE category_id END,
      parent_folder_id = CASE WHEN $2 ? 'parent_folder_id' THEN ($2->>'parent_folder_id')::uuid ELSE parent_folder_id END,
      updated_at = now()
    WHERE id = $1
    RETURNING to_jsonb(media_folders.*)
  $q$, v_schema)
  USING p_folder_id, p_data
  INTO v_result;

  IF v_result IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Folder not found');
  END IF;

  RETURN jsonb_build_object('success', true, 'data', v_result);
END;
$$;
```

### 2.4 `delete_media_folder`

Returns counts of affected files and subfolders for UI confirmation. Moves children to target **before** deletion to avoid `ON DELETE CASCADE` wiping the tree.

```sql
CREATE OR REPLACE FUNCTION public.delete_media_folder(
  p_tenant_id uuid,
  p_folder_id uuid,
  p_move_files_to uuid DEFAULT NULL,  -- NULL = move to root
  p_confirm boolean DEFAULT false     -- safety: must be true to proceed
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE
  v_schema text;
  v_file_count int;
  v_subfolder_count int;
  v_total_nested_files int;
BEGIN
  SELECT schema_name INTO v_schema FROM public.tenants WHERE id = p_tenant_id;
  IF v_schema IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Tenant not found');
  END IF;

  -- Count direct files
  EXECUTE format($q$
    SELECT COUNT(*) FROM %I.media_files WHERE folder_id = $1
  $q$, v_schema) USING p_folder_id INTO v_file_count;

  -- Count direct subfolders
  EXECUTE format($q$
    SELECT COUNT(*) FROM %I.media_folders WHERE parent_folder_id = $1
  $q$, v_schema) USING p_folder_id INTO v_subfolder_count;

  -- If there are children and confirm is false, return preview only
  IF (v_file_count > 0 OR v_subfolder_count > 0) AND NOT p_confirm THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', 'Folder has contents',
      'files_count', v_file_count,
      'subfolders_count', v_subfolder_count,
      'hint', 'Set confirm=true to proceed. Files and subfolders will be moved to the target folder (or root).'
    );
  END IF;

  -- Move files to target folder (or root)
  EXECUTE format($q$
    UPDATE %I.media_files SET folder_id = $2 WHERE folder_id = $1
  $q$, v_schema)
  USING p_folder_id, p_move_files_to;
  GET DIAGNOSTICS v_file_count = ROW_COUNT;

  -- Move subfolders to target parent (or root)
  EXECUTE format($q$
    UPDATE %I.media_folders SET parent_folder_id = $2 WHERE parent_folder_id = $1
  $q$, v_schema)
  USING p_folder_id, p_move_files_to;
  GET DIAGNOSTICS v_subfolder_count = ROW_COUNT;

  -- Now safe to delete (no children remain, CASCADE won't wipe anything)
  EXECUTE format('DELETE FROM %I.media_folders WHERE id = $1', v_schema) USING p_folder_id;

  RETURN jsonb_build_object(
    'success', true,
    'files_moved', v_file_count,
    'subfolders_moved', v_subfolder_count
  );
END;
$$;
```

> **Safety:** If `p_confirm = false` and the folder has children, the RPC returns a preview with counts and does NOT delete. The UI should call this first without `confirm` to get counts, show a dialog, then re-call with `confirm = true`.

---

## 3. Category Management

### 3.1 `list_media_categories`

```sql
CREATE OR REPLACE FUNCTION public.list_media_categories(
  p_tenant_id uuid
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE
  v_schema text;
  v_result jsonb;
BEGIN
  SELECT schema_name INTO v_schema FROM public.tenants WHERE id = p_tenant_id;
  IF v_schema IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Tenant not found');
  END IF;

  EXECUTE format($q$
    SELECT COALESCE(jsonb_agg(
      to_jsonb(c.*) || jsonb_build_object(
        'file_count', (SELECT COUNT(*) FROM %I.media_files m
                       WHERE m.category_id = c.id AND m.is_active = true)
      )
      ORDER BY c.is_system DESC, c.display_order, c.name_en
    ), '[]'::jsonb)
    FROM %I.media_categories c
    WHERE c.is_active = true
  $q$, v_schema, v_schema)
  INTO v_result;

  RETURN jsonb_build_object('success', true, 'data', v_result);
END;
$$;
```

### 3.2 `create_media_category`

```sql
CREATE OR REPLACE FUNCTION public.create_media_category(
  p_tenant_id uuid,
  p_data jsonb,
  p_user_id uuid
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE
  v_schema text;
  v_result jsonb;
  v_slug text;
BEGIN
  SELECT schema_name INTO v_schema FROM public.tenants WHERE id = p_tenant_id;
  IF v_schema IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Tenant not found');
  END IF;

  v_slug := lower(regexp_replace(
    COALESCE(p_data->>'name_en', p_data->>'name_ar', ''), '[^a-zA-Z0-9]', '_', 'g'
  ));

  EXECUTE format($q$
    INSERT INTO %I.media_categories (
      name_ar, name_en, slug, description,
      parent_id, icon, color, is_system, display_order, created_by
    ) VALUES (
      $1->>'name_ar', $1->>'name_en', $2,
      $1->>'description', ($1->>'parent_id')::uuid,
      $1->>'icon', $1->>'color', false,
      COALESCE(($1->>'display_order')::int, 0), $3
    )
    RETURNING to_jsonb(media_categories.*)
  $q$, v_schema)
  USING p_data, v_slug, p_user_id
  INTO v_result;

  RETURN jsonb_build_object('success', true, 'data', v_result);
EXCEPTION
  WHEN unique_violation THEN
    RETURN jsonb_build_object('success', false, 'error', 'Category slug or name already exists');
END;
$$;
```

### 3.3 `delete_media_category`

System categories are protected from deletion.

```sql
CREATE OR REPLACE FUNCTION public.delete_media_category(
  p_tenant_id uuid,
  p_category_id uuid,
  p_move_files_to uuid DEFAULT NULL
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE
  v_schema text;
  v_is_system boolean;
BEGIN
  SELECT schema_name INTO v_schema FROM public.tenants WHERE id = p_tenant_id;
  IF v_schema IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Tenant not found');
  END IF;

  EXECUTE format('SELECT is_system FROM %I.media_categories WHERE id = $1', v_schema)
  USING p_category_id INTO v_is_system;

  IF v_is_system THEN
    RETURN jsonb_build_object('success', false, 'error', 'Cannot delete system category');
  END IF;

  EXECUTE format('UPDATE %I.media_files SET category_id = $2 WHERE category_id = $1', v_schema)
  USING p_category_id, p_move_files_to;

  EXECUTE format('DELETE FROM %I.media_categories WHERE id = $1 AND is_system = false', v_schema)
  USING p_category_id;

  RETURN jsonb_build_object('success', true);
END;
$$;
```

---

## 4. Media Assignment

### 4.1 `assign_media_to_service`

```sql
CREATE OR REPLACE FUNCTION public.assign_media_to_service(
  p_tenant_id uuid,
  p_service_id uuid,
  p_media_file_id uuid,
  p_usage_type varchar DEFAULT 'gallery',
  p_display_order integer DEFAULT 0,
  p_is_primary boolean DEFAULT false,
  p_alt_text_ar text DEFAULT NULL,
  p_alt_text_en text DEFAULT NULL
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE
  v_schema text;
  v_result jsonb;
BEGIN
  SELECT schema_name INTO v_schema FROM public.tenants WHERE id = p_tenant_id;
  IF v_schema IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Tenant not found');
  END IF;

  IF p_is_primary THEN
    EXECUTE format($q$
      UPDATE %I.service_media SET is_primary = false
      WHERE service_catalog_id = $1 AND usage_type = $2
    $q$, v_schema)
    USING p_service_id, p_usage_type;
  END IF;

  EXECUTE format($q$
    INSERT INTO %I.service_media (
      service_catalog_id, media_file_id, usage_type,
      display_order, is_primary, alt_text_ar, alt_text_en
    ) VALUES ($1, $2, $3, $4, $5, $6, $7)
    ON CONFLICT (service_catalog_id, media_file_id, usage_type)
    DO UPDATE SET display_order = EXCLUDED.display_order,
                  is_primary = EXCLUDED.is_primary,
                  alt_text_ar = EXCLUDED.alt_text_ar,
                  alt_text_en = EXCLUDED.alt_text_en
    RETURNING to_jsonb(service_media.*)
  $q$, v_schema)
  USING p_service_id, p_media_file_id, p_usage_type,
        p_display_order, p_is_primary, p_alt_text_ar, p_alt_text_en
  INTO v_result;

  RETURN jsonb_build_object('success', true, 'data', v_result);
END;
$$;
```

### 4.2 `assign_media_to_product`

```sql
CREATE OR REPLACE FUNCTION public.assign_media_to_product(
  p_tenant_id uuid,
  p_product_id uuid,
  p_media_file_id uuid,
  p_usage_type varchar DEFAULT 'gallery',
  p_display_order integer DEFAULT 0,
  p_is_primary boolean DEFAULT false,
  p_alt_text_ar text DEFAULT NULL,
  p_alt_text_en text DEFAULT NULL
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE
  v_schema text;
  v_result jsonb;
BEGIN
  SELECT schema_name INTO v_schema FROM public.tenants WHERE id = p_tenant_id;
  IF v_schema IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Tenant not found');
  END IF;

  IF p_is_primary THEN
    EXECUTE format($q$
      UPDATE %I.product_media SET is_primary = false
      WHERE product_id = $1 AND usage_type = $2
    $q$, v_schema)
    USING p_product_id, p_usage_type;
  END IF;

  EXECUTE format($q$
    INSERT INTO %I.product_media (
      product_id, media_file_id, usage_type,
      display_order, is_primary, alt_text_ar, alt_text_en
    ) VALUES ($1, $2, $3, $4, $5, $6, $7)
    ON CONFLICT (product_id, media_file_id, usage_type)
    DO UPDATE SET display_order = EXCLUDED.display_order,
                  is_primary = EXCLUDED.is_primary,
                  alt_text_ar = EXCLUDED.alt_text_ar,
                  alt_text_en = EXCLUDED.alt_text_en
    RETURNING to_jsonb(product_media.*)
  $q$, v_schema)
  USING p_product_id, p_media_file_id, p_usage_type,
        p_display_order, p_is_primary, p_alt_text_ar, p_alt_text_en
  INTO v_result;

  RETURN jsonb_build_object('success', true, 'data', v_result);
END;
$$;
```

### 4.3 `remove_media_from_service`

```sql
CREATE OR REPLACE FUNCTION public.remove_media_from_service(
  p_tenant_id uuid,
  p_service_id uuid,
  p_media_file_id uuid,
  p_usage_type varchar DEFAULT NULL
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE
  v_schema text;
  v_deleted int;
BEGIN
  SELECT schema_name INTO v_schema FROM public.tenants WHERE id = p_tenant_id;

  IF p_usage_type IS NOT NULL THEN
    EXECUTE format($q$
      DELETE FROM %I.service_media
      WHERE service_catalog_id = $1 AND media_file_id = $2 AND usage_type = $3
    $q$, v_schema) USING p_service_id, p_media_file_id, p_usage_type;
  ELSE
    EXECUTE format($q$
      DELETE FROM %I.service_media
      WHERE service_catalog_id = $1 AND media_file_id = $2
    $q$, v_schema) USING p_service_id, p_media_file_id;
  END IF;

  GET DIAGNOSTICS v_deleted = ROW_COUNT;
  RETURN jsonb_build_object('success', true, 'deleted', v_deleted);
END;
$$;
```

### 4.4 `remove_media_from_product`

```sql
CREATE OR REPLACE FUNCTION public.remove_media_from_product(
  p_tenant_id uuid,
  p_product_id uuid,
  p_media_file_id uuid,
  p_usage_type varchar DEFAULT NULL
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE
  v_schema text;
  v_deleted int;
BEGIN
  SELECT schema_name INTO v_schema FROM public.tenants WHERE id = p_tenant_id;

  IF p_usage_type IS NOT NULL THEN
    EXECUTE format($q$
      DELETE FROM %I.product_media
      WHERE product_id = $1 AND media_file_id = $2 AND usage_type = $3
    $q$, v_schema) USING p_product_id, p_media_file_id, p_usage_type;
  ELSE
    EXECUTE format($q$
      DELETE FROM %I.product_media
      WHERE product_id = $1 AND media_file_id = $2
    $q$, v_schema) USING p_product_id, p_media_file_id;
  END IF;

  GET DIAGNOSTICS v_deleted = ROW_COUNT;
  RETURN jsonb_build_object('success', true, 'deleted', v_deleted);
END;
$$;
```

### 4.5 `reorder_service_media`

```sql
CREATE OR REPLACE FUNCTION public.reorder_service_media(
  p_tenant_id uuid,
  p_service_id uuid,
  p_order jsonb  -- [{"media_file_id": "...", "display_order": 0}, ...]
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE
  v_schema text;
  v_item jsonb;
  v_updated int := 0;
BEGIN
  SELECT schema_name INTO v_schema FROM public.tenants WHERE id = p_tenant_id;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_order)
  LOOP
    EXECUTE format($q$
      UPDATE %I.service_media
      SET display_order = ($1->>'display_order')::int
      WHERE service_catalog_id = $2 AND media_file_id = ($1->>'media_file_id')::uuid
    $q$, v_schema)
    USING v_item, p_service_id;
    v_updated := v_updated + 1;
  END LOOP;

  RETURN jsonb_build_object('success', true, 'updated', v_updated);
END;
$$;
```

### 4.6 `reorder_product_media`

```sql
CREATE OR REPLACE FUNCTION public.reorder_product_media(
  p_tenant_id uuid,
  p_product_id uuid,
  p_order jsonb
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE
  v_schema text;
  v_item jsonb;
  v_updated int := 0;
BEGIN
  SELECT schema_name INTO v_schema FROM public.tenants WHERE id = p_tenant_id;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_order)
  LOOP
    EXECUTE format($q$
      UPDATE %I.product_media
      SET display_order = ($1->>'display_order')::int
      WHERE product_id = $2 AND media_file_id = ($1->>'media_file_id')::uuid
    $q$, v_schema)
    USING v_item, p_product_id;
    v_updated := v_updated + 1;
  END LOOP;

  RETURN jsonb_build_object('success', true, 'updated', v_updated);
END;
$$;
```

### 4.7 `get_service_media`

```sql
CREATE OR REPLACE FUNCTION public.get_service_media(
  p_tenant_id uuid,
  p_service_id uuid
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE
  v_schema text;
  v_result jsonb;
BEGIN
  SELECT schema_name INTO v_schema FROM public.tenants WHERE id = p_tenant_id;

  EXECUTE format($q$
    SELECT COALESCE(jsonb_agg(
      to_jsonb(sm.*) || jsonb_build_object(
        'file', to_jsonb(m.*) || jsonb_build_object('category_slug', c.slug)
      )
      ORDER BY sm.display_order
    ), '[]'::jsonb)
    FROM %I.service_media sm
    JOIN %I.media_files m ON m.id = sm.media_file_id AND m.is_active = true
    LEFT JOIN %I.media_categories c ON c.id = m.category_id
    WHERE sm.service_catalog_id = $1
  $q$, v_schema, v_schema, v_schema)
  USING p_service_id
  INTO v_result;

  RETURN jsonb_build_object('success', true, 'data', v_result);
END;
$$;
```

### 4.8 `get_product_media`

```sql
CREATE OR REPLACE FUNCTION public.get_product_media(
  p_tenant_id uuid,
  p_product_id uuid
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE
  v_schema text;
  v_result jsonb;
BEGIN
  SELECT schema_name INTO v_schema FROM public.tenants WHERE id = p_tenant_id;

  EXECUTE format($q$
    SELECT COALESCE(jsonb_agg(
      to_jsonb(pm.*) || jsonb_build_object(
        'file', to_jsonb(m.*) || jsonb_build_object('category_slug', c.slug)
      )
      ORDER BY pm.display_order
    ), '[]'::jsonb)
    FROM %I.product_media pm
    JOIN %I.media_files m ON m.id = pm.media_file_id AND m.is_active = true
    LEFT JOIN %I.media_categories c ON c.id = m.category_id
    WHERE pm.product_id = $1
  $q$, v_schema, v_schema, v_schema)
  USING p_product_id
  INTO v_result;

  RETURN jsonb_build_object('success', true, 'data', v_result);
END;
$$;
```

---

## 5. Storage Quota

### 5.1 `check_tenant_media_quota`

**Counts ALL files (active + soft-deleted)** because soft-deleted files still occupy physical storage. See Edge Case 8.1.

```sql
CREATE OR REPLACE FUNCTION public.check_tenant_media_quota(
  p_tenant_id uuid,
  p_file_size bigint
) RETURNS TABLE (
  within_quota boolean,
  current_usage_bytes bigint,
  max_storage_bytes bigint,
  remaining_bytes bigint,
  message text
)
LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE
  v_schema text;
  v_current_usage bigint;
  v_max_gb numeric;
  v_max_bytes bigint;
BEGIN
  SELECT t.schema_name, (t.limits->>'max_storage_gb')::numeric
  INTO v_schema, v_max_gb
  FROM public.tenants t WHERE t.id = p_tenant_id;

  IF v_schema IS NULL THEN
    RETURN QUERY SELECT false, 0::bigint, 0::bigint, 0::bigint, 'Tenant not found'::text;
    RETURN;
  END IF;

  v_max_bytes := (COALESCE(v_max_gb, 10) * 1024 * 1024 * 1024)::bigint;

  -- CRITICAL: Count ALL files, not just active ones.
  -- Soft-deleted files still consume physical storage in the bucket.
  -- They are only freed when hard-deleted (purged from trash).
  EXECUTE format(
    'SELECT COALESCE(SUM(file_size), 0) FROM %I.media_files WHERE source_type = ''upload''',
    v_schema
  ) INTO v_current_usage;

  RETURN QUERY SELECT
    (v_current_usage + p_file_size) <= v_max_bytes,
    v_current_usage,
    v_max_bytes,
    GREATEST(v_max_bytes - v_current_usage, 0),
    CASE
      WHEN (v_current_usage + p_file_size) > v_max_bytes
        THEN format('Storage quota exceeded. Used: %s / %s GB',
          round(v_current_usage / 1073741824.0, 2), v_max_gb)
      ELSE 'Within quota'
    END;
END;
$$;
```

> **Note:** External URL files (`source_type = 'external_url'`) are excluded from quota since they don't consume bucket storage.

### 5.2 `get_tenant_storage_usage`

Shows **both active and trashed** sizes separately for transparency. The `physical_bytes` field reflects actual storage consumption (quota basis).

```sql
CREATE OR REPLACE FUNCTION public.get_tenant_storage_usage(
  p_tenant_id uuid
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE
  v_schema text;
  v_result jsonb;
  v_max_gb numeric;
BEGIN
  SELECT t.schema_name, (t.limits->>'max_storage_gb')::numeric
  INTO v_schema, v_max_gb
  FROM public.tenants t WHERE t.id = p_tenant_id;

  IF v_schema IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Tenant not found');
  END IF;

  EXECUTE format($q$
    SELECT jsonb_build_object(
      -- Active files (what the user sees)
      'active_files', COUNT(*) FILTER (WHERE is_active = true),
      'active_bytes', COALESCE(SUM(file_size) FILTER (WHERE is_active = true), 0),
      'active_formatted', pg_size_pretty(COALESCE(SUM(file_size) FILTER (WHERE is_active = true), 0)),

      -- Trashed files (soft-deleted, still consuming storage)
      'trashed_files', COUNT(*) FILTER (WHERE is_active = false AND deleted_at IS NOT NULL),
      'trashed_bytes', COALESCE(SUM(file_size) FILTER (WHERE is_active = false AND deleted_at IS NOT NULL), 0),
      'trashed_formatted', pg_size_pretty(COALESCE(SUM(file_size) FILTER (WHERE is_active = false AND deleted_at IS NOT NULL), 0)),

      -- Physical total (active + trashed uploads = actual bucket usage = quota basis)
      'physical_bytes', COALESCE(SUM(file_size) FILTER (WHERE source_type = 'upload'), 0),
      'physical_formatted', pg_size_pretty(COALESCE(SUM(file_size) FILTER (WHERE source_type = 'upload'), 0)),

      -- Quota
      'max_bytes', ($1 * 1024 * 1024 * 1024)::bigint,
      'max_formatted', pg_size_pretty(($1 * 1024 * 1024 * 1024)::bigint),
      'usage_percent', ROUND(
        COALESCE(SUM(file_size) FILTER (WHERE source_type = 'upload'), 0)::numeric /
        NULLIF($1 * 1024 * 1024 * 1024, 0) * 100, 2
      ),

      -- Breakdown by type (active only)
      'by_type', (
        SELECT COALESCE(jsonb_object_agg(file_type, stats), '{}')
        FROM (
          SELECT file_type, jsonb_build_object(
            'count', COUNT(*), 'bytes', SUM(file_size),
            'formatted', pg_size_pretty(SUM(file_size))
          ) AS stats
          FROM %I.media_files WHERE is_active = true GROUP BY file_type
        ) sub
      ),

      -- Breakdown by category (active only)
      'by_category', (
        SELECT COALESCE(jsonb_object_agg(COALESCE(slug, 'uncategorized'), stats), '{}')
        FROM (
          SELECT c.slug, jsonb_build_object(
            'count', COUNT(m.*), 'bytes', SUM(m.file_size),
            'formatted', pg_size_pretty(SUM(m.file_size))
          ) AS stats
          FROM %I.media_files m
          LEFT JOIN %I.media_categories c ON c.id = m.category_id
          WHERE m.is_active = true GROUP BY c.slug
        ) sub
      )
    )
    FROM %I.media_files
  $q$, v_schema, v_schema, v_schema, v_schema)
  USING v_max_gb
  INTO v_result;

  RETURN jsonb_build_object('success', true, 'data', v_result);
END;
$$;
```

### 5.3 `purge_trashed_media_files`

Purges soft-deleted files older than the specified retention period. Returns file paths so the API/cron can remove them from storage.

```sql
CREATE OR REPLACE FUNCTION public.purge_trashed_media_files(
  p_tenant_id uuid,
  p_retention_days integer DEFAULT 30
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE
  v_schema text;
  v_file_paths text[];
  v_purged_count int;
BEGIN
  SELECT schema_name INTO v_schema FROM public.tenants WHERE id = p_tenant_id;
  IF v_schema IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Tenant not found');
  END IF;

  -- Collect file paths of purgeable files
  EXECUTE format($q$
    SELECT COALESCE(array_agg(file_path), '{}')
    FROM %I.media_files
    WHERE is_active = false
      AND deleted_at IS NOT NULL
      AND deleted_at < now() - ($1 || ' days')::interval
      AND source_type = 'upload'
      AND file_path IS NOT NULL
  $q$, v_schema)
  USING p_retention_days
  INTO v_file_paths;

  -- Clean up junction references for files being purged
  EXECUTE format($q$
    WITH purgeable AS (
      SELECT id FROM %I.media_files
      WHERE is_active = false
        AND deleted_at IS NOT NULL
        AND deleted_at < now() - ($1 || ' days')::interval
    )
    DELETE FROM %I.service_media WHERE media_file_id IN (SELECT id FROM purgeable)
  $q$, v_schema, v_schema)
  USING p_retention_days;

  EXECUTE format($q$
    WITH purgeable AS (
      SELECT id FROM %I.media_files
      WHERE is_active = false
        AND deleted_at IS NOT NULL
        AND deleted_at < now() - ($1 || ' days')::interval
    )
    DELETE FROM %I.product_media WHERE media_file_id IN (SELECT id FROM purgeable)
  $q$, v_schema, v_schema)
  USING p_retention_days;

  EXECUTE format($q$
    WITH purgeable AS (
      SELECT id FROM %I.media_files
      WHERE is_active = false
        AND deleted_at IS NOT NULL
        AND deleted_at < now() - ($1 || ' days')::interval
    )
    DELETE FROM %I.knowledge_media WHERE media_file_id IN (SELECT id FROM purgeable)
  $q$, v_schema, v_schema)
  USING p_retention_days;

  -- Hard delete the records
  EXECUTE format($q$
    DELETE FROM %I.media_files
    WHERE is_active = false
      AND deleted_at IS NOT NULL
      AND deleted_at < now() - ($1 || ' days')::interval
  $q$, v_schema)
  USING p_retention_days;

  GET DIAGNOSTICS v_purged_count = ROW_COUNT;

  RETURN jsonb_build_object(
    'success', true,
    'purged_count', v_purged_count,
    'file_paths', to_jsonb(v_file_paths)
  );
END;
$$;
```

> **Usage:** Called by a daily pg_cron job or a scheduled Edge Function. The caller must iterate `file_paths` and call `supabase.storage.from('tenant-media').remove(filePaths)` to actually free storage.
