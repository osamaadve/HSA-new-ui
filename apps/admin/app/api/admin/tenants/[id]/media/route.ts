import { NextResponse } from 'next/server'
import { createSupabaseAdminClient } from '@/lib/supabase'
import { withSystemAdminContext, getRouteId } from '@/lib/api/with-schema-context'
import { withPermissionCheck } from '@/lib/auth/api-permission-guard'
import { edgeUploadServiceRole } from '@/lib/media/edge-functions'

// GET /api/admin/tenants/[id]/media — System admin: browse tenant media
// Requires: tenant_settings.media permission
export const GET = withPermissionCheck(
  'tenant_settings.media',
  withSystemAdminContext(async (request, context, params) => {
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
}))

// POST /api/admin/tenants/[id]/media — Upload file or register external URL
// Requires: tenant_settings.media permission
export const POST = withPermissionCheck(
  'tenant_settings.media',
  withSystemAdminContext(async (request, context, params) => {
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

    // Handle file upload — delegate to media-files edge function (two-phase commit)
    const formData = await request.formData()
    const file = formData.get('file') as File | null

    if (!file) {
      return NextResponse.json({ error: 'No file provided' }, { status: 400 })
    }

    const edgeResult = await edgeUploadServiceRole({
      tenantId,
      userId: context.userId,
      file,
      categoryId: formData.get('category_id') as string | null,
      categorySlug: formData.get('category_slug') as string | null,
      folderId: formData.get('folder_id') as string | null,
      metadata: {
        alt_text_ar: formData.get('alt_text_ar') || null,
        alt_text_en: formData.get('alt_text_en') || null,
        title_ar: formData.get('title_ar') || null,
        title_en: formData.get('title_en') || null,
        tags: formData.get('tags') ? JSON.parse(formData.get('tags') as string) : [],
        is_public: formData.get('is_public') === 'true',
        width: formData.get('width') ? parseInt(formData.get('width') as string) : null,
        height: formData.get('height') ? parseInt(formData.get('height') as string) : null,
        duration_seconds: formData.get('duration_seconds')
          ? parseInt(formData.get('duration_seconds') as string)
          : null,
      },
    })

    if (!edgeResult.ok) {
      console.error('[Admin Media API] edge upload error:', edgeResult.data)
      return NextResponse.json(
        { error: (edgeResult.data as Record<string, unknown>).error || 'Upload failed' },
        { status: edgeResult.status }
      )
    }

    return NextResponse.json(edgeResult.data, { status: 201 })
  } catch (error) {
    console.error('[Admin Media API] POST error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}))
