import { NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase'
import { withManagerContext } from '@/lib/api/with-schema-context'
import { edgeDeleteServiceRole } from '@/lib/media/edge-functions'

function getMediaId(params: Record<string, unknown> | undefined): string | undefined {
  const p = params as { params?: { mediaId?: string }; mediaId?: string } | undefined
  return p?.params?.mediaId || p?.mediaId
}

// GET /api/manager/media/[mediaId] — Get single file detail with usage info
export const GET = withManagerContext(async (request, context, params) => {
  try {
    const supabase = await createSupabaseServerClient()
    const mediaId = getMediaId(params)

    if (!mediaId) {
      return NextResponse.json({ error: 'Media ID is required' }, { status: 400 })
    }

    const { data, error } = await supabase.rpc('get_media_file', {
      p_tenant_id: context.tenantId,
      p_media_id: mediaId,
    })

    if (error) {
      console.error('[Media API] get_media_file error:', error)
      return NextResponse.json({ error: 'Failed to fetch media file' }, { status: 500 })
    }

    const result = data as { success: boolean; data?: unknown; error?: string }
    if (!result?.success) {
      const status = result?.error === 'Media file not found' ? 404 : 400
      return NextResponse.json({ error: result?.error || 'Failed to fetch media file' }, { status })
    }

    return NextResponse.json({ success: true, data: result.data })
  } catch (error) {
    console.error('[Media API] GET [mediaId] error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
})

// PATCH /api/manager/media/[mediaId] — Update metadata
export const PATCH = withManagerContext(async (request, context, params) => {
  try {
    const supabase = await createSupabaseServerClient()
    const mediaId = getMediaId(params)

    if (!mediaId) {
      return NextResponse.json({ error: 'Media ID is required' }, { status: 400 })
    }

    const body = await request.json()

    const { data, error } = await supabase.rpc('update_media_file', {
      p_tenant_id: context.tenantId,
      p_media_id: mediaId,
      p_data: body,
    })

    if (error) {
      console.error('[Media API] update_media_file error:', error)
      return NextResponse.json({ error: 'Failed to update media file' }, { status: 500 })
    }

    const result = data as { success: boolean; data?: unknown; error?: string }
    if (!result?.success) {
      const status = result?.error === 'Media file not found' ? 404 : 400
      return NextResponse.json({ error: result?.error || 'Failed to update media file' }, { status })
    }

    return NextResponse.json({ success: true, data: result.data })
  } catch (error) {
    console.error('[Media API] PATCH [mediaId] error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
})

// DELETE /api/manager/media/[mediaId] — Soft or hard delete
export const DELETE = withManagerContext(async (request, context, params) => {
  try {
    const mediaId = getMediaId(params)

    if (!mediaId) {
      return NextResponse.json({ error: 'Media ID is required' }, { status: 400 })
    }

    const { searchParams } = new URL(request.url)
    const hardDelete = searchParams.get('hard_delete') === 'true'

    // Delegate to media-files edge function (handles DB + Storage atomically)
    const edgeResult = await edgeDeleteServiceRole({
      tenantId: context.tenantId,
      mediaId,
      hardDelete,
    })

    if (!edgeResult.ok) {
      const errData = edgeResult.data as Record<string, unknown>
      console.error('[Media API] edge delete error:', errData)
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
    console.error('[Media API] DELETE [mediaId] error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
})
