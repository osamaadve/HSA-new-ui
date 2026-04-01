import { NextResponse } from 'next/server'
import { createSupabaseAdminClient } from '@/lib/supabase'
import { withSystemAdminContext, getRouteId } from '@/lib/api/with-schema-context'
import { removeStorageFiles } from '@/lib/media/storage'

function getFileId(params: Record<string, unknown> | undefined): string | undefined {
  const p = params as { params?: { fileId?: string }; fileId?: string } | undefined
  return p?.params?.fileId || p?.fileId
}

// GET /api/admin/tenants/[id]/media/[fileId] — Get single file detail
export const GET = withSystemAdminContext(async (request, context, params) => {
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

    return NextResponse.json({ data: result.data })
  } catch (error) {
    console.error('[Admin Media API] GET [fileId] error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
})

// PATCH /api/admin/tenants/[id]/media/[fileId] — Update metadata
export const PATCH = withSystemAdminContext(async (request, context, params) => {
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

    return NextResponse.json({ data: result.data })
  } catch (error) {
    console.error('[Admin Media API] PATCH [fileId] error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
})

// DELETE /api/admin/tenants/[id]/media/[fileId] — Soft or hard delete
export const DELETE = withSystemAdminContext(async (request, context, params) => {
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

    const { searchParams } = new URL(request.url)
    const hardDelete = searchParams.get('hard_delete') === 'true'

    const { data, error } = await supabase.rpc('delete_media_file', {
      p_tenant_id: tenantId,
      p_media_id: fileId,
      p_hard_delete: hardDelete,
    })

    if (error) {
      console.error('[Admin Media API] delete_media_file error:', error)
      return NextResponse.json({ error: 'Failed to delete media file' }, { status: 500 })
    }

    const result = data as {
      success: boolean
      file_path?: string
      hard_deleted?: boolean
      source_type?: string
      error?: string
      usage_count?: number
      hint?: string
    }

    if (!result?.success) {
      return NextResponse.json(
        {
          error: result?.error || 'Failed to delete media file',
          usage_count: result?.usage_count,
          hint: result?.hint,
        },
        { status: result?.error === 'Media file not found' ? 404 : 409 }
      )
    }

    // Physical file removal for hard deletes of uploaded files
    if (result.hard_deleted && result.source_type === 'upload' && result.file_path) {
      const { failed } = await removeStorageFiles(supabase, [result.file_path])
      if (failed.length > 0) {
        console.error('[Admin Media API] Failed to remove physical file:', failed)
      }
    }

    return NextResponse.json({
      success: true,
      hard_deleted: result.hard_deleted,
    })
  } catch (error) {
    console.error('[Admin Media API] DELETE [fileId] error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
})
