-- ============================================================
-- MIGRATION: Media Management System
-- Date: 2026-03-30
-- Purpose: Centralized media library for all tenants
-- Spec: Doc/Feature_Integration_Guides/09_Media_Management.md
-- ============================================================

-- ============================================================
-- STEP 0: Drop existing RPC functions (idempotent)
-- ============================================================
DROP FUNCTION IF EXISTS public.create_media_file(uuid, jsonb, uuid);
DROP FUNCTION IF EXISTS public.list_media_files(uuid, jsonb, jsonb);
DROP FUNCTION IF EXISTS public.get_media_file(uuid, uuid);
DROP FUNCTION IF EXISTS public.update_media_file(uuid, uuid, jsonb);
DROP FUNCTION IF EXISTS public.delete_media_file(uuid, uuid, boolean);
DROP FUNCTION IF EXISTS public.bulk_delete_media_files(uuid, uuid[], boolean);
DROP FUNCTION IF EXISTS public.create_media_folder(uuid, jsonb, uuid);
DROP FUNCTION IF EXISTS public.list_media_folders(uuid, uuid);
DROP FUNCTION IF EXISTS public.update_media_folder(uuid, uuid, jsonb);
DROP FUNCTION IF EXISTS public.delete_media_folder(uuid, uuid, uuid, boolean);
DROP FUNCTION IF EXISTS public.list_media_categories(uuid);
DROP FUNCTION IF EXISTS public.create_media_category(uuid, jsonb, uuid);
DROP FUNCTION IF EXISTS public.update_media_category(uuid, uuid, jsonb);
DROP FUNCTION IF EXISTS public.delete_media_category(uuid, uuid, uuid);
DROP FUNCTION IF EXISTS public.assign_media_to_service(uuid, uuid, uuid, varchar, integer, boolean, text, text);
DROP FUNCTION IF EXISTS public.assign_media_to_product(uuid, uuid, uuid, varchar, integer, boolean, text, text);
DROP FUNCTION IF EXISTS public.remove_media_from_service(uuid, uuid, uuid, varchar);
DROP FUNCTION IF EXISTS public.remove_media_from_product(uuid, uuid, uuid, varchar);
DROP FUNCTION IF EXISTS public.reorder_service_media(uuid, uuid, jsonb);
DROP FUNCTION IF EXISTS public.reorder_product_media(uuid, uuid, jsonb);
DROP FUNCTION IF EXISTS public.get_service_media(uuid, uuid);
DROP FUNCTION IF EXISTS public.get_product_media(uuid, uuid);
DROP FUNCTION IF EXISTS public.check_tenant_media_quota(uuid, bigint);
DROP FUNCTION IF EXISTS public.get_tenant_storage_usage(uuid);
DROP FUNCTION IF EXISTS public.purge_trashed_media_files(uuid, integer);
DROP FUNCTION IF EXISTS public.list_trashed_media_files(uuid, jsonb);
DROP FUNCTION IF EXISTS public.restore_trashed_media_files(uuid, uuid[]);
DROP FUNCTION IF EXISTS public.bulk_move_media_files(uuid, uuid[], uuid);

-- ============================================================
-- STEP 0.5: Enable pg_trgm extension for ILIKE index support
-- ============================================================
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- ============================================================
-- STEP 1: Create media_categories table in template schema
-- ============================================================
CREATE TABLE IF NOT EXISTS template.media_categories (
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

CREATE INDEX IF NOT EXISTS idx_media_categories_parent ON template.media_categories(parent_id);
CREATE INDEX IF NOT EXISTS idx_media_categories_system ON template.media_categories(is_system) WHERE is_system = true;
CREATE INDEX IF NOT EXISTS idx_media_categories_active ON template.media_categories(is_active) WHERE is_active = true;

-- ============================================================
-- STEP 2: Create media_folders table in template schema
-- ============================================================
CREATE TABLE IF NOT EXISTS template.media_folders (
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
  CONSTRAINT media_folders_unique_name_per_parent UNIQUE NULLS NOT DISTINCT (parent_folder_id, slug)
);

-- Fix for existing tables: update constraint to use NULLS NOT DISTINCT (PG 15+)
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'media_folders_unique_name_per_parent'
    AND connamespace = 'template'::regnamespace AND NOT connoinherit) THEN
    ALTER TABLE template.media_folders DROP CONSTRAINT media_folders_unique_name_per_parent;
    ALTER TABLE template.media_folders ADD CONSTRAINT media_folders_unique_name_per_parent
      UNIQUE NULLS NOT DISTINCT (parent_folder_id, slug);
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_media_folders_parent ON template.media_folders(parent_folder_id);
CREATE INDEX IF NOT EXISTS idx_media_folders_category ON template.media_folders(category_id);

-- ============================================================
-- STEP 3: Create media_files table in template schema
-- ============================================================
CREATE TABLE IF NOT EXISTS template.media_files (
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
  deleted_at timestamptz,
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

CREATE INDEX IF NOT EXISTS idx_media_files_folder ON template.media_files(folder_id);
CREATE INDEX IF NOT EXISTS idx_media_files_category ON template.media_files(category_id);
CREATE INDEX IF NOT EXISTS idx_media_files_file_type ON template.media_files(file_type);
CREATE INDEX IF NOT EXISTS idx_media_files_source_type ON template.media_files(source_type);
CREATE INDEX IF NOT EXISTS idx_media_files_uploaded_by ON template.media_files(uploaded_by);
CREATE INDEX IF NOT EXISTS idx_media_files_active ON template.media_files(is_active) WHERE is_active = true;
CREATE INDEX IF NOT EXISTS idx_media_files_created_at ON template.media_files(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_media_files_deleted_at ON template.media_files(deleted_at) WHERE deleted_at IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_media_files_mime_type ON template.media_files(mime_type);
CREATE INDEX IF NOT EXISTS idx_media_files_tags ON template.media_files USING gin(tags);
CREATE INDEX IF NOT EXISTS idx_media_files_name_trgm ON template.media_files USING gin(original_file_name gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_media_files_title_ar_trgm ON template.media_files USING gin(title_ar gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_media_files_title_en_trgm ON template.media_files USING gin(title_en gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_media_files_updated_at ON template.media_files(updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_media_files_file_size ON template.media_files(file_size);
CREATE INDEX IF NOT EXISTS idx_media_files_original_name ON template.media_files(original_file_name);
CREATE INDEX IF NOT EXISTS idx_media_files_trashed ON template.media_files(deleted_at DESC)
  WHERE is_active = false AND deleted_at IS NOT NULL;

-- ============================================================
-- STEP 4: Create junction tables
-- ============================================================

-- service_media: service_catalog <-> media_files
CREATE TABLE IF NOT EXISTS template.service_media (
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

CREATE INDEX IF NOT EXISTS idx_service_media_service ON template.service_media(service_catalog_id);
CREATE INDEX IF NOT EXISTS idx_service_media_file ON template.service_media(media_file_id);
CREATE INDEX IF NOT EXISTS idx_service_media_order ON template.service_media(service_catalog_id, display_order);
CREATE UNIQUE INDEX IF NOT EXISTS idx_service_media_one_primary
  ON template.service_media(service_catalog_id, usage_type) WHERE is_primary = true;

-- product_media: products <-> media_files
CREATE TABLE IF NOT EXISTS template.product_media (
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

CREATE INDEX IF NOT EXISTS idx_product_media_product ON template.product_media(product_id);
CREATE INDEX IF NOT EXISTS idx_product_media_file ON template.product_media(media_file_id);
CREATE INDEX IF NOT EXISTS idx_product_media_order ON template.product_media(product_id, display_order);
CREATE UNIQUE INDEX IF NOT EXISTS idx_product_media_one_primary
  ON template.product_media(product_id, usage_type) WHERE is_primary = true;

-- NOTE: knowledge_media junction table will be added later when knowledge base feature is complete

-- ============================================================
-- STEP 5: ALTER existing tables (no legacy data)
-- ============================================================

-- product_categories: replace image_url with FK
ALTER TABLE template.product_categories
  ADD COLUMN IF NOT EXISTS image_media_id uuid REFERENCES template.media_files(id) ON DELETE SET NULL;
ALTER TABLE template.product_categories DROP COLUMN IF EXISTS image_url;
CREATE INDEX IF NOT EXISTS idx_product_categories_image_media ON template.product_categories(image_media_id) WHERE image_media_id IS NOT NULL;

-- users: add avatar FK (keep avatar_url as fallback for now)
ALTER TABLE template.users
  ADD COLUMN IF NOT EXISTS avatar_media_id uuid REFERENCES template.media_files(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_users_avatar_media ON template.users(avatar_media_id) WHERE avatar_media_id IS NOT NULL;

-- NOTE: widget_config logo_media_id will be added later when widget feature is complete

-- service_catalog: drop JSONB image columns (no data)
ALTER TABLE template.service_catalog
  DROP COLUMN IF EXISTS images,
  DROP COLUMN IF EXISTS thumbnail_url,
  DROP COLUMN IF EXISTS video_url,
  DROP COLUMN IF EXISTS gallery_enabled;

-- products: drop all legacy media columns (no data)
ALTER TABLE template.products
  DROP COLUMN IF EXISTS images,
  DROP COLUMN IF EXISTS thumbnail_url,
  DROP COLUMN IF EXISTS video_url;

-- ============================================================
-- STEP 6: Seed 9 system categories
-- ============================================================
INSERT INTO template.media_categories (name_ar, name_en, slug, icon, is_system, display_order)
VALUES
  ('صور الخدمات', 'Service Images', 'service_images', 'briefcase', true, 1),
  ('صور المنتجات', 'Product Images', 'product_images', 'shopping-bag', true, 2),
  ('صور المستخدمين', 'User Avatars', 'user_avatars', 'user', true, 3),
  ('ملفات المعرفة', 'Knowledge Documents', 'knowledge_docs', 'file-text', true, 4),
  ('ملفات المحادثات', 'Chat Files', 'chat_files', 'message-circle', true, 5),
  ('مرفقات التذاكر', 'Ticket Attachments', 'ticket_attachments', 'paperclip', true, 6),
  ('أصول العلامة التجارية', 'Branding Assets', 'branding', 'palette', true, 7),
  ('فيديوهات', 'Videos', 'videos', 'video', true, 8),
  ('عام', 'General', 'general', 'folder', true, 9)
ON CONFLICT (slug) DO NOTHING;

-- ============================================================
-- STEP 7: Create tenant-media storage bucket + RLS policies
-- ============================================================

-- Create bucket (idempotent)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'tenant-media',
  'tenant-media',
  true,
  104857600,  -- 100MB max (video limit)
  ARRAY[
    'image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/svg+xml',
    'video/mp4', 'video/webm', 'video/quicktime',
    'application/pdf',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'text/plain', 'text/markdown', 'text/html',
    'audio/mpeg', 'audio/wav', 'audio/ogg', 'audio/webm'
  ]
)
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

-- RLS policies for tenant-media bucket
DROP POLICY IF EXISTS "public_read_tenant_media" ON storage.objects;
CREATE POLICY "public_read_tenant_media"
  ON storage.objects FOR SELECT
  TO public
  USING (bucket_id = 'tenant-media');

DROP POLICY IF EXISTS "system_admins_manage_all_media" ON storage.objects;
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

DROP POLICY IF EXISTS "tenant_users_upload_media" ON storage.objects;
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

DROP POLICY IF EXISTS "tenant_users_read_media" ON storage.objects;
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

DROP POLICY IF EXISTS "tenant_users_delete_media" ON storage.objects;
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

DROP POLICY IF EXISTS "service_role_full_media_access" ON storage.objects;
CREATE POLICY "service_role_full_media_access"
  ON storage.objects FOR ALL
  TO service_role
  USING (bucket_id = 'tenant-media');

-- ============================================================
-- STEP 8: Clean up old buckets (safe: removes objects first)
-- ============================================================
DROP POLICY IF EXISTS "Authenticated users can read from knowledge bucket" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users can upload to knowledge bucket" ON storage.objects;
DROP POLICY IF EXISTS "Service role full access to knowledge bucket" ON storage.objects;

-- NOTE: Old buckets (attachments, chat-attachments, knowledge) must be deleted
-- manually via the Supabase Dashboard → Storage tab.
-- Direct SQL deletion is blocked by storage.protect_delete() trigger.

-- ============================================================
-- STEP 9: RPC Functions — File CRUD (1-6)
-- ============================================================

-- 1. create_media_file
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
      CASE WHEN jsonb_typeof($1->'tags') = 'array' THEN ARRAY(SELECT jsonb_array_elements_text($1->'tags')) ELSE '{}' END,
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

-- 2. list_media_files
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

  IF v_sort NOT IN ('created_at', 'file_size', 'original_file_name', 'file_type', 'updated_at') THEN
    v_sort := 'created_at';
  END IF;
  IF v_order NOT IN ('asc', 'desc') THEN
    v_order := 'desc';
  END IF;

  EXECUTE format($q$
    SELECT COUNT(*)
    FROM %I.media_files m
    LEFT JOIN %I.media_categories c ON c.id = m.category_id
    %s
  $q$, v_schema, v_schema, v_where)
  INTO v_total;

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
      'total_pages', CEIL(v_total::numeric / GREATEST(v_limit, 1))
    )
  );
END;
$$;

-- 3. get_media_file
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
        )
      )
    )
    FROM %I.media_files m
    LEFT JOIN %I.media_categories c ON c.id = m.category_id
    LEFT JOIN %I.media_folders f ON f.id = m.folder_id
    WHERE m.id = $1 AND m.is_active = true
  $q$, v_schema, v_schema, v_schema, v_schema, v_schema, v_schema, v_schema)
  USING p_media_id
  INTO v_result;

  IF v_result IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Media file not found');
  END IF;

  RETURN jsonb_build_object('success', true, 'data', v_result);
END;
$$;

-- 4. update_media_file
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
          format('%I = CASE WHEN jsonb_typeof(%L::jsonb) = ''array'' THEN ARRAY(SELECT jsonb_array_elements_text(%L::jsonb)) ELSE ''{}''::text[] END', v_key, p_data->v_key, p_data->v_key));
      ELSIF v_key = 'is_public' THEN
        v_set_parts := array_append(v_set_parts, format('%I = %L::boolean', v_key, p_data->>v_key));
      ELSIF v_key = 'metadata' THEN
        v_set_parts := array_append(v_set_parts, format('%I = COALESCE(%I, ''{}''::jsonb) || COALESCE(NULLIF(%L::jsonb, ''null''::jsonb), ''{}''::jsonb)', v_key, v_key, p_data->v_key));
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

-- 5. delete_media_file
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

  EXECUTE format($q$
    SELECT
      m.file_path,
      m.source_type,
      (SELECT COUNT(*) FROM %I.service_media WHERE media_file_id = $1) +
      (SELECT COUNT(*) FROM %I.product_media WHERE media_file_id = $1)
    FROM %I.media_files m WHERE m.id = $1
  $q$, v_schema, v_schema, v_schema)
  USING p_media_id
  INTO v_file_path, v_source_type, v_usage_count;

  IF v_file_path IS NULL AND v_source_type IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Media file not found');
  END IF;

  IF v_usage_count > 0 AND NOT p_hard_delete THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', 'Media file is in use',
      'usage_count', v_usage_count,
      'hint', 'Use hard_delete=true to force delete and remove all references'
    );
  END IF;

  IF p_hard_delete THEN
    EXECUTE format('DELETE FROM %I.service_media WHERE media_file_id = $1', v_schema) USING p_media_id;
    EXECUTE format('DELETE FROM %I.product_media WHERE media_file_id = $1', v_schema) USING p_media_id;
    EXECUTE format('UPDATE %I.product_categories SET image_media_id = NULL WHERE image_media_id = $1', v_schema) USING p_media_id;
    EXECUTE format('UPDATE %I.users SET avatar_media_id = NULL WHERE avatar_media_id = $1', v_schema) USING p_media_id;
    EXECUTE format('DELETE FROM %I.media_files WHERE id = $1', v_schema) USING p_media_id;
  ELSE
    EXECUTE format($q$
      UPDATE %I.media_files
      SET is_active = false, deleted_at = now(), updated_at = now()
      WHERE id = $1
    $q$, v_schema) USING p_media_id;
  END IF;

  RETURN jsonb_build_object(
    'success', true,
    'file_path', v_file_path,
    'hard_deleted', p_hard_delete,
    'source_type', v_source_type
  );
END;
$$;

-- 6. bulk_delete_media_files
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

-- ============================================================
-- STEP 10: RPC Functions — Folder CRUD (7-10)
-- ============================================================

-- 7. create_media_folder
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

  v_slug := lower(regexp_replace(COALESCE(p_data->>'name', ''), '[^\w\-]', '_', 'g'));
  v_slug := regexp_replace(v_slug, '_+', '_', 'g');
  v_slug := trim(BOTH '_' FROM v_slug);
  IF v_slug = '' THEN v_slug := 'folder-' || left(gen_random_uuid()::text, 8); END IF;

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

-- 8. list_media_folders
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
    WHERE $1::uuid IS NULL
       OR f.parent_folder_id = $1
  $q$, v_schema, v_schema, v_schema, v_schema)
  USING p_parent_folder_id
  INTO v_result;

  RETURN jsonb_build_object('success', true, 'data', v_result);
END;
$$;

-- 9. update_media_folder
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
        NULLIF(trim(BOTH '_' FROM regexp_replace(lower(regexp_replace(COALESCE($2->>'name', name), '[^\w\-]', '_', 'g')), '_+', '_', 'g')), ''),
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

-- 10. delete_media_folder
CREATE OR REPLACE FUNCTION public.delete_media_folder(
  p_tenant_id uuid,
  p_folder_id uuid,
  p_move_files_to uuid DEFAULT NULL,
  p_confirm boolean DEFAULT false
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE
  v_schema text;
  v_file_count int;
  v_subfolder_count int;
  v_total_nested_files int;
  v_is_descendant boolean;
BEGIN
  SELECT schema_name INTO v_schema FROM public.tenants WHERE id = p_tenant_id;
  IF v_schema IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Tenant not found');
  END IF;

  EXECUTE format($q$
    SELECT COUNT(*) FROM %I.media_files WHERE folder_id = $1
  $q$, v_schema) USING p_folder_id INTO v_file_count;

  EXECUTE format($q$
    SELECT COUNT(*) FROM %I.media_folders WHERE parent_folder_id = $1
  $q$, v_schema) USING p_folder_id INTO v_subfolder_count;

  IF (v_file_count > 0 OR v_subfolder_count > 0) AND NOT p_confirm THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', 'Folder has contents',
      'files_count', v_file_count,
      'subfolders_count', v_subfolder_count,
      'hint', 'Set confirm=true to proceed. Files and subfolders will be moved to the target folder (or root).'
    );
  END IF;

  -- Guard: prevent circular reference (target must not be self or a descendant)
  IF p_move_files_to IS NOT NULL THEN
    IF p_move_files_to = p_folder_id THEN
      RETURN jsonb_build_object('success', false, 'error', 'Cannot move contents into the folder being deleted');
    END IF;

    EXECUTE format($q$
      WITH RECURSIVE descendants AS (
        SELECT id FROM %I.media_folders WHERE parent_folder_id = $1
        UNION ALL
        SELECT f.id FROM %I.media_folders f
        JOIN descendants d ON f.parent_folder_id = d.id
      )
      SELECT EXISTS (SELECT 1 FROM descendants WHERE id = $2)
    $q$, v_schema, v_schema)
    USING p_folder_id, p_move_files_to
    INTO v_is_descendant;

    IF v_is_descendant THEN
      RETURN jsonb_build_object('success', false, 'error', 'Target folder is a descendant of the folder being deleted');
    END IF;
  END IF;

  EXECUTE format($q$
    UPDATE %I.media_files SET folder_id = $2 WHERE folder_id = $1
  $q$, v_schema)
  USING p_folder_id, p_move_files_to;
  GET DIAGNOSTICS v_file_count = ROW_COUNT;

  EXECUTE format($q$
    UPDATE %I.media_folders SET parent_folder_id = $2 WHERE parent_folder_id = $1
  $q$, v_schema)
  USING p_folder_id, p_move_files_to;
  GET DIAGNOSTICS v_subfolder_count = ROW_COUNT;

  EXECUTE format('DELETE FROM %I.media_folders WHERE id = $1', v_schema) USING p_folder_id;

  RETURN jsonb_build_object(
    'success', true,
    'files_moved', v_file_count,
    'subfolders_moved', v_subfolder_count
  );
END;
$$;

-- ============================================================
-- STEP 11: RPC Functions — Category Management (11-13)
-- ============================================================

-- 11. list_media_categories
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

-- 12. create_media_category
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
    COALESCE(p_data->>'name_en', p_data->>'name_ar', ''), '[^\w]', '_', 'g'
  ));
  v_slug := regexp_replace(v_slug, '_+', '_', 'g');
  v_slug := trim(BOTH '_' FROM v_slug);
  IF v_slug = '' THEN v_slug := 'cat-' || left(gen_random_uuid()::text, 8); END IF;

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

-- 12b. update_media_category
CREATE OR REPLACE FUNCTION public.update_media_category(
  p_tenant_id uuid,
  p_category_id uuid,
  p_data jsonb
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE
  v_schema text;
  v_result jsonb;
  v_is_system boolean;
  v_slug text;
BEGIN
  SELECT schema_name INTO v_schema FROM public.tenants WHERE id = p_tenant_id;
  IF v_schema IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Tenant not found');
  END IF;

  EXECUTE format('SELECT is_system FROM %I.media_categories WHERE id = $1', v_schema)
  USING p_category_id INTO v_is_system;

  IF v_is_system IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Category not found');
  END IF;

  IF v_is_system THEN
    RETURN jsonb_build_object('success', false, 'error', 'Cannot update system category');
  END IF;

  -- Regenerate slug if name_en or name_ar changed
  IF p_data ? 'name_en' OR p_data ? 'name_ar' THEN
    v_slug := lower(regexp_replace(
      COALESCE(p_data->>'name_en', p_data->>'name_ar', ''), '[^\w]', '_', 'g'
    ));
    v_slug := regexp_replace(v_slug, '_+', '_', 'g');
    v_slug := trim(BOTH '_' FROM v_slug);
    IF v_slug = '' THEN v_slug := NULL; END IF;
  END IF;

  EXECUTE format($q$
    UPDATE %I.media_categories SET
      name_ar = COALESCE($2->>'name_ar', name_ar),
      name_en = COALESCE($2->>'name_en', name_en),
      slug = COALESCE($3, slug),
      description = COALESCE($2->>'description', description),
      icon = COALESCE($2->>'icon', icon),
      color = COALESCE($2->>'color', color),
      display_order = CASE WHEN $2 ? 'display_order' THEN ($2->>'display_order')::int ELSE display_order END,
      parent_id = CASE WHEN $2 ? 'parent_id' THEN ($2->>'parent_id')::uuid ELSE parent_id END,
      is_active = CASE WHEN $2 ? 'is_active' THEN ($2->>'is_active')::boolean ELSE is_active END,
      updated_at = now()
    WHERE id = $1
    RETURNING to_jsonb(media_categories.*)
  $q$, v_schema)
  USING p_category_id, p_data, v_slug
  INTO v_result;

  RETURN jsonb_build_object('success', true, 'data', v_result);
EXCEPTION
  WHEN unique_violation THEN
    RETURN jsonb_build_object('success', false, 'error', 'Category slug or name already exists');
END;
$$;

-- 13. delete_media_category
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

  IF v_is_system IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Category not found');
  END IF;

  IF v_is_system THEN
    RETURN jsonb_build_object('success', false, 'error', 'Cannot delete system category');
  END IF;

  EXECUTE format('UPDATE %I.media_files SET category_id = $2 WHERE category_id = $1', v_schema)
  USING p_category_id, p_move_files_to;

  EXECUTE format('UPDATE %I.media_folders SET category_id = $2 WHERE category_id = $1', v_schema)
  USING p_category_id, p_move_files_to;

  EXECUTE format('DELETE FROM %I.media_categories WHERE id = $1 AND is_system = false', v_schema)
  USING p_category_id;

  RETURN jsonb_build_object('success', true);
END;
$$;

-- ============================================================
-- STEP 12: RPC Functions — Media Assignment (14-21)
-- ============================================================

-- 14. assign_media_to_service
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

-- 15. assign_media_to_product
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

-- 16. remove_media_from_service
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

-- 17. remove_media_from_product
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

-- 18. reorder_service_media
CREATE OR REPLACE FUNCTION public.reorder_service_media(
  p_tenant_id uuid,
  p_service_id uuid,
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

-- 19. reorder_product_media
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

-- 20. get_service_media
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

-- 21. get_product_media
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

-- ============================================================
-- STEP 13: RPC Functions — Storage Quota (22-24)
-- ============================================================

-- 22. check_tenant_media_quota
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
          round(v_current_usage / 1073741824.0, 2), COALESCE(v_max_gb, 10))
      ELSE 'Within quota'
    END;
END;
$$;

-- 23. get_tenant_storage_usage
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
      'active_files', COUNT(*) FILTER (WHERE is_active = true),
      'active_bytes', COALESCE(SUM(file_size) FILTER (WHERE is_active = true), 0),
      'active_formatted', pg_size_pretty(COALESCE(SUM(file_size) FILTER (WHERE is_active = true), 0)),

      'trashed_files', COUNT(*) FILTER (WHERE is_active = false AND deleted_at IS NOT NULL),
      'trashed_bytes', COALESCE(SUM(file_size) FILTER (WHERE is_active = false AND deleted_at IS NOT NULL), 0),
      'trashed_formatted', pg_size_pretty(COALESCE(SUM(file_size) FILTER (WHERE is_active = false AND deleted_at IS NOT NULL), 0)),

      'physical_bytes', COALESCE(SUM(file_size) FILTER (WHERE source_type = 'upload'), 0),
      'physical_formatted', pg_size_pretty(COALESCE(SUM(file_size) FILTER (WHERE source_type = 'upload'), 0)),

      'max_bytes', ($1 * 1024 * 1024 * 1024)::bigint,
      'max_formatted', pg_size_pretty(($1 * 1024 * 1024 * 1024)::bigint),
      'usage_percent', ROUND(
        COALESCE(SUM(file_size) FILTER (WHERE source_type = 'upload'), 0)::numeric /
        NULLIF($1 * 1024 * 1024 * 1024, 0) * 100, 2
      ),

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
  USING COALESCE(v_max_gb, 10)
  INTO v_result;

  RETURN jsonb_build_object('success', true, 'data', v_result);
END;
$$;

-- 24. purge_trashed_media_files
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

  -- Defensive: nullify direct FK references before deleting
  EXECUTE format($q$
    WITH purgeable AS (
      SELECT id FROM %I.media_files
      WHERE is_active = false AND deleted_at IS NOT NULL
        AND deleted_at < now() - ($1 || ' days')::interval
    )
    UPDATE %I.product_categories SET image_media_id = NULL
    WHERE image_media_id IN (SELECT id FROM purgeable)
  $q$, v_schema, v_schema)
  USING p_retention_days;

  EXECUTE format($q$
    WITH purgeable AS (
      SELECT id FROM %I.media_files
      WHERE is_active = false AND deleted_at IS NOT NULL
        AND deleted_at < now() - ($1 || ' days')::interval
    )
    UPDATE %I.users SET avatar_media_id = NULL
    WHERE avatar_media_id IN (SELECT id FROM purgeable)
  $q$, v_schema, v_schema)
  USING p_retention_days;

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

-- 25. list_trashed_media_files
CREATE OR REPLACE FUNCTION public.list_trashed_media_files(
  p_tenant_id uuid,
  p_pagination jsonb DEFAULT '{"page": 1, "limit": 50}'
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE
  v_schema text;
  v_result jsonb;
  v_total bigint;
  v_limit int := LEAST(COALESCE((p_pagination->>'limit')::int, 50), 100);
  v_offset int := (COALESCE((p_pagination->>'page')::int, 1) - 1) * v_limit;
  v_retention_days int := 30;
BEGIN
  SELECT schema_name INTO v_schema FROM public.tenants WHERE id = p_tenant_id;
  IF v_schema IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Tenant not found');
  END IF;

  EXECUTE format($q$
    SELECT COUNT(*)
    FROM %I.media_files
    WHERE is_active = false AND deleted_at IS NOT NULL
  $q$, v_schema)
  INTO v_total;

  EXECUTE format($q$
    SELECT COALESCE(jsonb_agg(row_data), '[]'::jsonb)
    FROM (
      SELECT to_jsonb(m.*) || jsonb_build_object(
        'category_name_en', c.name_en,
        'category_slug', c.slug,
        'folder_name', f.name,
        'days_until_purge', GREATEST(0, %s - EXTRACT(DAY FROM (now() - m.deleted_at))::int)
      ) AS row_data
      FROM %I.media_files m
      LEFT JOIN %I.media_categories c ON c.id = m.category_id
      LEFT JOIN %I.media_folders f ON f.id = m.folder_id
      WHERE m.is_active = false AND m.deleted_at IS NOT NULL
      ORDER BY m.deleted_at DESC
      LIMIT $1 OFFSET $2
    ) sub
  $q$, v_retention_days, v_schema, v_schema, v_schema)
  USING v_limit, v_offset
  INTO v_result;

  RETURN jsonb_build_object(
    'success', true,
    'data', v_result,
    'meta', jsonb_build_object(
      'total', v_total,
      'page', COALESCE((p_pagination->>'page')::int, 1),
      'limit', v_limit,
      'total_pages', CEIL(v_total::numeric / GREATEST(v_limit, 1))
    )
  );
END;
$$;

-- 26. restore_trashed_media_files
CREATE OR REPLACE FUNCTION public.restore_trashed_media_files(
  p_tenant_id uuid,
  p_media_ids uuid[]
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE
  v_schema text;
  v_restored int;
BEGIN
  SELECT schema_name INTO v_schema FROM public.tenants WHERE id = p_tenant_id;
  IF v_schema IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Tenant not found');
  END IF;

  EXECUTE format($q$
    UPDATE %I.media_files
    SET is_active = true, deleted_at = NULL, updated_at = now()
    WHERE id = ANY($1) AND is_active = false AND deleted_at IS NOT NULL
  $q$, v_schema)
  USING p_media_ids;

  GET DIAGNOSTICS v_restored = ROW_COUNT;

  RETURN jsonb_build_object('success', true, 'restored', v_restored);
END;
$$;

-- 27. bulk_move_media_files
CREATE OR REPLACE FUNCTION public.bulk_move_media_files(
  p_tenant_id uuid,
  p_media_ids uuid[],
  p_target_folder_id uuid DEFAULT NULL
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE
  v_schema text;
  v_moved int;
BEGIN
  SELECT schema_name INTO v_schema FROM public.tenants WHERE id = p_tenant_id;
  IF v_schema IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Tenant not found');
  END IF;

  -- Validate target folder exists (if not moving to root)
  IF p_target_folder_id IS NOT NULL THEN
    DECLARE v_exists int;
    BEGIN
      EXECUTE format('SELECT 1 FROM %I.media_folders WHERE id = $1', v_schema)
      USING p_target_folder_id
      INTO v_exists;
      IF v_exists IS NULL THEN
        RETURN jsonb_build_object('success', false, 'error', 'Target folder not found');
      END IF;
    END;
  END IF;

  EXECUTE format($q$
    UPDATE %I.media_files
    SET folder_id = $2, updated_at = now()
    WHERE id = ANY($1) AND is_active = true
  $q$, v_schema)
  USING p_media_ids, p_target_folder_id;

  GET DIAGNOSTICS v_moved = ROW_COUNT;

  RETURN jsonb_build_object('success', true, 'moved_count', v_moved);
END;
$$;
