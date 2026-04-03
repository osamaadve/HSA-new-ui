import { NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase'
import { withManagerContext } from '@/lib/api/with-schema-context'

function getFolderId(params: Record<string, unknown> | undefined): string | undefined {
  const p = params as { params?: { folderId?: string }; folderId?: string } | undefined
  return p?.params?.folderId || p?.folderId
}

// PATCH /api/manager/media/folders/[folderId] — Update folder
export const PATCH = withManagerContext(async (request, context, params) => {
  try {
    const supabase = await createSupabaseServerClient()
    const folderId = getFolderId(params)

    if (!folderId) {
      return NextResponse.json({ error: 'Folder ID is required' }, { status: 400 })
    }

    const body = await request.json()

    const { data, error } = await supabase.rpc('update_media_folder', {
      p_tenant_id: context.tenantId,
      p_folder_id: folderId,
      p_data: body,
    })

    if (error) {
      console.error('[Media Folders API] update error:', error)
      return NextResponse.json({ error: 'Failed to update folder' }, { status: 500 })
    }

    const result = data as { success: boolean; data?: unknown; error?: string }
    if (!result?.success) {
      const status = result?.error === 'Folder not found' ? 404 : 400
      return NextResponse.json({ error: result?.error || 'Failed to update folder' }, { status })
    }

    return NextResponse.json({ success: true, data: result.data })
  } catch (error) {
    console.error('[Media Folders API] PATCH error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
})

// DELETE /api/manager/media/folders/[folderId] — Delete folder (with safety)
export const DELETE = withManagerContext(async (request, context, params) => {
  try {
    const supabase = await createSupabaseServerClient()
    const folderId = getFolderId(params)

    if (!folderId) {
      return NextResponse.json({ error: 'Folder ID is required' }, { status: 400 })
    }

    const { searchParams } = new URL(request.url)
    const confirm = searchParams.get('confirm') === 'true'
    const moveFilesTo = searchParams.get('move_files_to') || null

    const { data, error } = await supabase.rpc('delete_media_folder', {
      p_tenant_id: context.tenantId,
      p_folder_id: folderId,
      p_move_files_to: moveFilesTo,
      p_confirm: confirm,
    })

    if (error) {
      console.error('[Media Folders API] delete error:', error)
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
      // Folder has contents — return preview for confirmation dialog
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
    console.error('[Media Folders API] DELETE error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
})
