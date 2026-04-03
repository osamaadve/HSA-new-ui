import { NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase'
import { withManagerContext } from '@/lib/api/with-schema-context'
import { edgePurgeServiceRole, edgeBulkDeleteServiceRole } from '@/lib/media/edge-functions'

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
      // Delegate to media-purge edge function (handles DB purge + Storage batch removal)
      const edgeResult = await edgePurgeServiceRole({
        tenantId: context.tenantId,
        retentionDays: 0,
      })

      if (!edgeResult.ok) {
        const errData = edgeResult.data as Record<string, unknown>
        console.error('[Media Trash API] edge purge error:', errData)
        return NextResponse.json(
          { error: errData.error || 'Failed to purge trash' },
          { status: edgeResult.status }
        )
      }

      const result = edgeResult.data as Record<string, unknown>
      return NextResponse.json({
        success: true,
        purged: result.purged_records,
        storage_removed: result.storage_deleted,
        storage_failed: result.storage_errors,
      })
    }

    // Selective hard delete — delegate to media-files/bulk-delete edge function
    const edgeResult = await edgeBulkDeleteServiceRole({
      tenantId: context.tenantId,
      mediaIds,
      hardDelete: true,
    })

    if (!edgeResult.ok) {
      const errData = edgeResult.data as Record<string, unknown>
      console.error('[Media Trash API] edge selective purge error:', errData)
      return NextResponse.json(
        { error: errData.error || 'Failed to purge selected files' },
        { status: edgeResult.status }
      )
    }

    const result = edgeResult.data as Record<string, unknown>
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
