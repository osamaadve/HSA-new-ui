import { NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase'
import { withManagerContext } from '@/lib/api/with-schema-context'
import { removeStorageFiles } from '@/lib/media/storage'
import { TRASH_RETENTION_DAYS } from '@/lib/media/constants'

// GET /api/manager/media/trash — List trashed (soft-deleted) files
export const GET = withManagerContext(async (request, context) => {
  try {
    const supabase = await createSupabaseServerClient()
    const { searchParams } = new URL(request.url)
    const page = parseInt(searchParams.get('page') || '1')
    const limit = Math.min(parseInt(searchParams.get('limit') || '50'), 100)

    const { data, error } = await supabase.rpc('list_trashed_media_files', {
      p_tenant_id: context.tenantId,
      p_pagination: { page, limit },
    })

    if (error) {
      console.error('[Media Trash API] list error:', error)
      return NextResponse.json({ error: 'Failed to list trashed files' }, { status: 500 })
    }

    const result = data as { success: boolean; data?: unknown; meta?: unknown; error?: string }
    if (!result?.success) {
      return NextResponse.json({ error: result?.error || 'Failed to list trashed files' }, { status: 400 })
    }

    return NextResponse.json({ data: result.data, meta: result.meta })
  } catch (error) {
    console.error('[Media Trash API] GET error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
})

// POST /api/manager/media/trash — Restore trashed files
export const POST = withManagerContext(async (request, context) => {
  try {
    const supabase = await createSupabaseServerClient()
    const body = await request.json()

    if (body.action !== 'restore' || !body.media_ids || !Array.isArray(body.media_ids)) {
      return NextResponse.json(
        { error: 'action must be "restore" with a media_ids array' },
        { status: 400 }
      )
    }

    // Validate all IDs are proper UUIDs
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
    const validIds = (body.media_ids as string[]).filter(id => uuidRegex.test(id))
    if (validIds.length === 0) {
      return NextResponse.json({ error: 'No valid media IDs provided' }, { status: 400 })
    }

    const { data, error } = await supabase.rpc('restore_trashed_media_files', {
      p_tenant_id: context.tenantId,
      p_media_ids: validIds,
    })

    if (error) {
      console.error('[Media Trash API] restore error:', error)
      return NextResponse.json({ error: 'Failed to restore files' }, { status: 500 })
    }

    const result = data as { success: boolean; restored?: number; error?: string }
    if (!result?.success) {
      return NextResponse.json({ error: result?.error || 'Failed to restore files' }, { status: 400 })
    }

    return NextResponse.json({
      success: true,
      restored: result.restored || 0,
    })
  } catch (error) {
    console.error('[Media Trash API] POST error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
})

// DELETE /api/manager/media/trash — Hard-delete trashed files (purge) + remove from storage
export const DELETE = withManagerContext(async (request, context) => {
  try {
    const supabase = await createSupabaseServerClient()
    const { searchParams } = new URL(request.url)
    const purgeAll = searchParams.get('purge_all') === 'true'

    let mediaIds: string[] = []
    if (!purgeAll) {
      const body = await request.json()
      mediaIds = body.media_ids || []
      if (mediaIds.length === 0) {
        return NextResponse.json(
          { error: 'media_ids array is required or set purge_all=true' },
          { status: 400 }
        )
      }
    }

    if (purgeAll) {
      // Purge all trashed files using the RPC (retention_days = 0 to purge all)
      const { data, error } = await supabase.rpc('purge_trashed_media_files', {
        p_tenant_id: context.tenantId,
        p_retention_days: 0,
      })

      if (error) {
        console.error('[Media Trash API] purge_all error:', error)
        return NextResponse.json({ error: 'Failed to purge trash' }, { status: 500 })
      }

      const result = data as { success: boolean; purged_count?: number; file_paths?: string[] }

      // Remove physical files
      if (result.file_paths && result.file_paths.length > 0) {
        const { removed, failed } = await removeStorageFiles(supabase, result.file_paths)
        return NextResponse.json({
          success: true,
          purged: result.purged_count,
          storage_removed: removed,
          storage_failed: failed.length,
        })
      }

      return NextResponse.json({ success: true, purged: result.purged_count })
    }

    // Selective hard delete
    const { data, error } = await supabase.rpc('bulk_delete_media_files', {
      p_tenant_id: context.tenantId,
      p_media_ids: mediaIds,
      p_hard_delete: true,
    })

    if (error) {
      console.error('[Media Trash API] selective purge error:', error)
      return NextResponse.json({ error: 'Failed to purge selected files' }, { status: 500 })
    }

    const result = data as {
      success: boolean
      deleted?: number
      skipped?: number
      file_paths?: string[]
    }

    if (result.file_paths && result.file_paths.length > 0) {
      const { removed, failed } = await removeStorageFiles(supabase, result.file_paths)
      return NextResponse.json({
        success: true,
        deleted: result.deleted,
        skipped: result.skipped,
        storage_removed: removed,
        storage_failed: failed.length,
      })
    }

    return NextResponse.json({
      success: true,
      deleted: result.deleted,
      skipped: result.skipped,
    })
  } catch (error) {
    console.error('[Media Trash API] DELETE error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
})
