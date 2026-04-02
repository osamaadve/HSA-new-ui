import { NextResponse } from 'next/server'
import { createSupabaseAdminClient } from '@/lib/supabase'
import { withSystemAdminContext, getRouteId } from '@/lib/api/with-schema-context'
import {
  getFileType,
  getMaxFileSize,
  sanitizeFileName,
  buildStoragePath,
  STORAGE_BUCKET,
  ALL_ALLOWED_MIME_TYPES,
} from '@/lib/media/constants'

// GET /api/admin/tenants/[id]/media — System admin: browse tenant media
export const GET = withSystemAdminContext(async (request, context, params) => {
  try {
    const supabase = createSupabaseAdminClient()
    const tenantId = getRouteId(params)

    if (!tenantId) {
      return NextResponse.json({ error: 'Tenant ID is required' }, { status: 400 })
    }

    const { searchParams } = new URL(request.url)
    const page = parseInt(searchParams.get('page') || '1')
    const limit = Math.min(parseInt(searchParams.get('limit') || '50'), 100)

    const filters: Record<string, string | null> = {
      category_slug: searchParams.get('category_slug'),
      category_id: searchParams.get('category_id'),
      folder_id: searchParams.get('folder_id'),
      file_type: searchParams.get('file_type'),
      search: searchParams.get('search'),
      uploaded_by: searchParams.get('uploaded_by'),
      source_type: searchParams.get('source_type'),
      sort_by: searchParams.get('sort_by'),
      sort_order: searchParams.get('sort_order'),
    }

    const cleanFilters = Object.fromEntries(
      Object.entries(filters).filter(([, v]) => v !== null)
    )

    const { data, error } = await supabase.rpc('list_media_files', {
      p_tenant_id: tenantId,
      p_filters: cleanFilters,
      p_pagination: { page, limit },
    })

    if (error) {
      console.error('[Admin Media API] list error:', error)
      return NextResponse.json({ error: 'Failed to list tenant media' }, { status: 500 })
    }

    const result = data as { success: boolean; data?: unknown; meta?: unknown; error?: string }
    if (!result?.success) {
      return NextResponse.json({ error: result?.error || 'Failed to list tenant media' }, { status: 400 })
    }

    return NextResponse.json({ data: result.data, meta: result.meta })
  } catch (error) {
    console.error('[Admin Media API] GET error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
})

// POST /api/admin/tenants/[id]/media — Upload file or register external URL
export const POST = withSystemAdminContext(async (request, context, params) => {
  try {
    const supabase = createSupabaseAdminClient()
    const tenantId = getRouteId(params)

    if (!tenantId) {
      return NextResponse.json({ error: 'Tenant ID is required' }, { status: 400 })
    }

    const contentType = request.headers.get('content-type') || ''

    // Handle external URL registration
    if (contentType.includes('application/json')) {
      const body = await request.json()
      if (!body.external_url) {
        return NextResponse.json({ error: 'external_url is required for URL registration' }, { status: 400 })
      }

      const { data, error } = await supabase.rpc('create_media_file', {
        p_tenant_id: tenantId,
        p_data: {
          file_name: body.title_en || body.external_url.split('/').pop() || 'external',
          original_file_name: body.title_en || body.external_url,
          file_size: 0,
          mime_type: body.mime_type || 'application/octet-stream',
          file_type: body.file_type || 'image',
          source_type: 'external_url',
          external_url: body.external_url,
          category_id: body.category_id || null,
          folder_id: body.folder_id || null,
          alt_text_ar: body.alt_text_ar || null,
          alt_text_en: body.alt_text_en || null,
          title_ar: body.title_ar || null,
          title_en: body.title_en || null,
          tags: body.tags || [],
          is_public: body.is_public ?? false,
        },
        p_user_id: context.userId,
      })

      if (error) {
        console.error('[Admin Media API] create_media_file (URL) error:', error)
        return NextResponse.json({ error: 'Failed to register external URL' }, { status: 500 })
      }

      const result = data as { success: boolean; data?: unknown; error?: string }
      if (!result?.success) {
        return NextResponse.json({ error: result?.error || 'Failed to register external URL' }, { status: 400 })
      }

      return NextResponse.json({ data: result.data }, { status: 201 })
    }

    // Handle file upload (multipart/form-data)
    const formData = await request.formData()
    const file = formData.get('file') as File | null

    if (!file) {
      return NextResponse.json({ error: 'No file provided' }, { status: 400 })
    }

    // Validate MIME type
    if (!ALL_ALLOWED_MIME_TYPES.includes(file.type as typeof ALL_ALLOWED_MIME_TYPES[number])) {
      return NextResponse.json(
        { error: `File type ${file.type} is not allowed` },
        { status: 400 }
      )
    }

    // Validate file size per type
    const maxSize = getMaxFileSize(file.type)
    if (file.size > maxSize) {
      return NextResponse.json(
        {
          error: `File size ${(file.size / 1024 / 1024).toFixed(1)}MB exceeds limit of ${(maxSize / 1024 / 1024).toFixed(0)}MB for ${getFileType(file.type)} files`,
        },
        { status: 400 }
      )
    }

    // Check tenant storage quota
    const { data: quotaData, error: quotaError } = await supabase.rpc('check_tenant_media_quota', {
      p_tenant_id: tenantId,
      p_file_size: file.size,
    })

    if (quotaError) {
      console.error('[Admin Media API] quota check error:', quotaError)
      return NextResponse.json({ error: 'Failed to check storage quota' }, { status: 500 })
    }

    const quota = Array.isArray(quotaData) ? quotaData[0] : quotaData
    if (quota && !quota.within_quota) {
      return NextResponse.json(
        {
          error: 'Storage quota exceeded',
          message: quota.message,
          current_usage_bytes: quota.current_usage_bytes,
          max_storage_bytes: quota.max_storage_bytes,
          remaining_bytes: quota.remaining_bytes,
        },
        { status: 429 }
      )
    }

    // Build storage path
    const categorySlug = formData.get('category_slug') as string | null
    const folderId = formData.get('folder_id') as string | null
    const fileUuid = crypto.randomUUID()
    const sanitized = sanitizeFileName(file.name)
    const filePath = buildStoragePath(tenantId, categorySlug, folderId, fileUuid, sanitized)

    // Upload to storage
    const arrayBuffer = await file.arrayBuffer()
    const { error: uploadError } = await supabase.storage
      .from(STORAGE_BUCKET)
      .upload(filePath, arrayBuffer, {
        contentType: file.type,
        upsert: false,
      })

    if (uploadError) {
      console.error('[Admin Media API] storage upload error:', uploadError)
      return NextResponse.json({ error: 'Failed to upload file to storage' }, { status: 500 })
    }

    // Register in DB
    const fileType = getFileType(file.type)
    const categoryId = formData.get('category_id') as string | null

    const { data, error } = await supabase.rpc('create_media_file', {
      p_tenant_id: tenantId,
      p_data: {
        file_name: `${fileUuid}-${sanitized}`,
        original_file_name: file.name,
        file_path: filePath,
        file_size: file.size,
        mime_type: file.type,
        file_type: fileType,
        source_type: 'upload',
        category_id: categoryId || null,
        folder_id: folderId || null,
        alt_text_ar: formData.get('alt_text_ar') as string | null,
        alt_text_en: formData.get('alt_text_en') as string | null,
        title_ar: formData.get('title_ar') as string | null,
        title_en: formData.get('title_en') as string | null,
        tags: formData.get('tags') ? JSON.parse(formData.get('tags') as string) : [],
        is_public: formData.get('is_public') === 'true',
        width: formData.get('width') ? parseInt(formData.get('width') as string) : null,
        height: formData.get('height') ? parseInt(formData.get('height') as string) : null,
        duration_seconds: formData.get('duration_seconds')
          ? parseInt(formData.get('duration_seconds') as string)
          : null,
      },
      p_user_id: context.userId,
    })

    if (error) {
      console.error('[Admin Media API] create_media_file error:', error)
      await supabase.storage.from(STORAGE_BUCKET).remove([filePath])
      return NextResponse.json({ error: 'Failed to register media file' }, { status: 500 })
    }

    const result = data as { success: boolean; data?: unknown; error?: string }
    if (!result?.success) {
      await supabase.storage.from(STORAGE_BUCKET).remove([filePath])
      return NextResponse.json({ error: result?.error || 'Failed to register media file' }, { status: 400 })
    }

    return NextResponse.json({ data: result.data }, { status: 201 })
  } catch (error) {
    console.error('[Admin Media API] POST error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
})
