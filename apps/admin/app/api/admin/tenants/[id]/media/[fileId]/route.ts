import { NextResponse } from 'next/server'
import { createSupabaseAdminClient } from '@/lib/supabase'
import { withSystemAdminContext, getRouteId } from '@/lib/api/with-schema-context'
import { withPermissionCheck } from '@/lib/auth/api-permission-guard'
import { edgeDeleteServiceRole } from '@/lib/media/edge-functions'

function getFileId(params: Record<string, unknown> | undefined): string | undefined {
  const p = params as { params?: { fileId?: string }; fileId?: string } | undefined
  return p?.params?.fileId || p?.fileId
}

// GET /api/admin/tenants/[id]/media/[fileId] — Get single file detail
// Requires: tenant_settings.media permission
export const GET = withPermissionCheck(
  'tenant_settings.media',
  withSystemAdminContext(async (request, context, params) => {
  try {
    const supabase = createSupabaseAdminClient()
    const tenantId = getRouteId(params)
    const fileId = getFileId(params)

    if (!tenantId) {
      return NextResponse.json({ error: 'Tenant ID is required' }, { status: 400 })
    }
    if (!fileId) {
      return NextResponse.json({ error: 'File ID is required' }, { status: 400 })
    }

    const { data, error } = await supabase.rpc('get_media_file', {
      p_tenant_id: tenantId,
      p_media_id: fileId,
    })

    if (error) {
      console.error('[Admin Media API] get_media_file error:', error)
      return NextResponse.json({ error: 'Failed to fetch media file' }, { status: 500 })
    }

    const result = data as { success: boolean; data?: unknown; error?: string }
    if (!result?.success) {
      const status = result?.error === 'Media file not found' ? 404 : 400
      return NextResponse.json({ error: result?.error || 'Failed to fetch media file' }, { status })
    }

    return NextResponse.json({ success: true, data: result.data })
  } catch (error) {
    console.error('[Admin Media API] GET [fileId] error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}))

// PATCH /api/admin/tenants/[id]/media/[fileId] — Update metadata
// Requires: tenant_settings.media permission
export const PATCH = withPermissionCheck(
  'tenant_settings.media',
  withSystemAdminContext(async (request, context, params) => {
  try {
    const supabase = createSupabaseAdminClient()
    const tenantId = getRouteId(params)
    const fileId = getFileId(params)

    if (!tenantId) {
      return NextResponse.json({ error: 'Tenant ID is required' }, { status: 400 })
    }
    if (!fileId) {
      return NextResponse.json({ error: 'File ID is required' }, { status: 400 })
    }

    const body = await request.json()

    const { data, error } = await supabase.rpc('update_media_file', {
      p_tenant_id: tenantId,
      p_media_id: fileId,
      p_data: body,
    })

    if (error) {
      console.error('[Admin Media API] update_media_file error:', error)
      return NextResponse.json({ error: 'Failed to update media file' }, { status: 500 })
    }

    const result = data as { success: boolean; data?: unknown; error?: string }
    if (!result?.success) {
      const status = result?.error === 'Media file not found' ? 404 : 400
      return NextResponse.json({ error: result?.error || 'Failed to update media file' }, { status })
    }

    return NextResponse.json({ success: true, data: result.data })
  } catch (error) {
    console.error('[Admin Media API] PATCH [fileId] error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}))

// DELETE /api/admin/tenants/[id]/media/[fileId] — Soft or hard delete
// Requires: tenant_settings.media_delete permission
export const DELETE = withPermissionCheck(
  'tenant_settings.media_delete',
  withSystemAdminContext(async (request, context, params) => {
  try {
    const tenantId = getRouteId(params)
    const fileId = getFileId(params)

    if (!tenantId) {
      return NextResponse.json({ error: 'Tenant ID is required' }, { status: 400 })
    }
    if (!fileId) {
      return NextResponse.json({ error: 'File ID is required' }, { status: 400 })
    }

    const { searchParams } = new URL(request.url)
    const hardDelete = searchParams.get('hard_delete') === 'true'

    // Delegate to media-files edge function (handles DB + Storage atomically)
    const edgeResult = await edgeDeleteServiceRole({
      tenantId,
      mediaId: fileId,
      hardDelete,
    })

    if (!edgeResult.ok) {
      const errData = edgeResult.data as Record<string, unknown>
      console.error('[Admin Media API] edge delete error:', errData)
      return NextResponse.json(
        {
          error: errData.error || 'Failed to delete media file',
          usage_count: errData.usage_count,
          hint: errData.hint,
        },
        { status: edgeResult.status }
      )
    }

    const result = edgeResult.data as Record<string, unknown>
    return NextResponse.json({
      success: true,
      hard_deleted: result.hard_deleted,
    })
  } catch (error) {
    console.error('[Admin Media API] DELETE [fileId] error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}))
