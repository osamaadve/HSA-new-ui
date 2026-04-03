import { NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase'
import { withManagerContext } from '@/lib/api/with-schema-context'

// POST /api/manager/media/move — Bulk move media files to a folder
export const POST = withManagerContext(async (request, context) => {
  try {
    const supabase = await createSupabaseServerClient()
    const body = await request.json()
    const { media_ids, target_folder_id = null } = body as {
      media_ids: string[]
      target_folder_id?: string | null
    }

    if (!media_ids || !Array.isArray(media_ids) || media_ids.length === 0) {
      return NextResponse.json({ error: 'media_ids array is required' }, { status: 400 })
    }

    const { data, error } = await supabase.rpc('bulk_move_media_files', {
      p_tenant_id: context.tenantId,
      p_media_ids: media_ids,
      p_target_folder_id: target_folder_id,
    })

    if (error) {
      console.error('[Media Move API] error:', error)
      return NextResponse.json({ error: 'Failed to move media files' }, { status: 500 })
    }

    const result = data as { success: boolean; moved_count?: number; error?: string }
    if (!result?.success) {
      const status = result?.error === 'Target folder not found' ? 404 : 400
      return NextResponse.json({ error: result?.error || 'Failed to move media files' }, { status })
    }

    return NextResponse.json({ success: true, moved_count: result.moved_count })
  } catch (error) {
    console.error('[Media Move API] POST error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
})
