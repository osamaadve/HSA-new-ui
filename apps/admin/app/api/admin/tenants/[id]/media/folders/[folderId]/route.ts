import { NextResponse } from 'next/server'
import { createSupabaseAdminClient } from '@/lib/supabase'
import { withSystemAdminContext, getRouteId } from '@/lib/api/with-schema-context'
import { withPermissionCheck } from '@/lib/auth/api-permission-guard'

function getFolderId(params: Record<string, unknown> | undefined): string | undefined {
  const p = params as { params?: { folderId?: string }; folderId?: string } | undefined
  return p?.params?.folderId || p?.folderId
}

// PATCH /api/admin/tenants/[id]/media/folders/[folderId] — Update folder
// Requires: tenant_settings.media permission
export const PATCH = withPermissionCheck(
  'tenant_settings.media',
  withSystemAdminContext(async (request, context, params) => {
  try {
    const supabase = createSupabaseAdminClient()
    const tenantId = getRouteId(params)
    const folderId = getFolderId(params)

    if (!tenantId) {
      return NextResponse.json({ error: 'Tenant ID is required' }, { status: 400 })
    }
    if (!folderId) {
      return NextResponse.json({ error: 'Folder ID is required' }, { status: 400 })
    }

    const body = await request.json()

    const { data, error } = await supabase.rpc('update_media_folder', {
      p_tenant_id: tenantId,
      p_folder_id: folderId,
      p_data: body,
    })

    if (error) {
      console.error('[Admin Media Folders API] update error:', error)
      return NextResponse.json({ error: 'Failed to update folder' }, { status: 500 })
    }

    const result = data as { success: boolean; data?: unknown; error?: string }
    if (!result?.success) {
      const status = result?.error === 'Folder not found' ? 404 : 400
      return NextResponse.json({ error: result?.error || 'Failed to update folder' }, { status })
    }

    return NextResponse.json({ success: true, data: result.data })
  } catch (error) {
    console.error('[Admin Media Folders API] PATCH error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}))

// DELETE /api/admin/tenants/[id]/media/folders/[folderId] — Delete folder
// Requires: tenant_settings.media_delete permission
export const DELETE = withPermissionCheck(
  'tenant_settings.media_delete',
  withSystemAdminContext(async (request, context, params) => {
  try {
    const supabase = createSupabaseAdminClient()
    const tenantId = getRouteId(params)
    const folderId = getFolderId(params)

    if (!tenantId) {
      return NextResponse.json({ error: 'Tenant ID is required' }, { status: 400 })
    }
    if (!folderId) {
      return NextResponse.json({ error: 'Folder ID is required' }, { status: 400 })
    }

    const { searchParams } = new URL(request.url)
    const confirm = searchParams.get('confirm') === 'true'
    const moveFilesTo = searchParams.get('move_files_to') || null

    const { data, error } = await supabase.rpc('delete_media_folder', {
      p_tenant_id: tenantId,
      p_folder_id: folderId,
      p_move_files_to: moveFilesTo,
      p_confirm: confirm,
    })

    if (error) {
      console.error('[Admin Media Folders API] delete error:', error)
      return NextResponse.json({ error: 'Failed to delete folder' }, { status: 500 })
    }

    const result = data as {
      success: boolean
      error?: string
      files_count?: number
      subfolders_count?: number
      files_moved?: number
      subfolders_moved?: number
      hint?: string
    }

    if (!result?.success) {
      if (result?.error === 'Folder has contents') {
        return NextResponse.json(
          {
            error: result.error,
            files_count: result.files_count,
            subfolders_count: result.subfolders_count,
            hint: result.hint,
          },
          { status: 409 }
        )
      }
      return NextResponse.json({ error: result?.error || 'Failed to delete folder' }, { status: 400 })
    }

    return NextResponse.json({
      success: true,
      files_moved: result.files_moved,
      subfolders_moved: result.subfolders_moved,
    })
  } catch (error) {
    console.error('[Admin Media Folders API] DELETE error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}))
