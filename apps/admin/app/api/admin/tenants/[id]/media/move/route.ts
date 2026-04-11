import { NextResponse } from 'next/server'
import { createSupabaseAdminClient } from '@/lib/supabase'
import { withSystemAdminContext, getRouteId } from '@/lib/api/with-schema-context'
import { withPermissionCheck } from '@/lib/auth/api-permission-guard'

// POST /api/admin/tenants/[id]/media/move — Bulk move media files to a folder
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

    const body = await request.json()
    const { media_ids, target_folder_id = null } = body as {
      media_ids: string[]
      target_folder_id?: string | null
    }

    if (!media_ids || !Array.isArray(media_ids) || media_ids.length === 0) {
      return NextResponse.json({ error: 'media_ids array is required' }, { status: 400 })
    }

    const { data, error } = await supabase.rpc('bulk_move_media_files', {
      p_tenant_id: tenantId,
      p_media_ids: media_ids,
      p_target_folder_id: target_folder_id,
    })

    if (error) {
      console.error('[Admin Media Move API] error:', error)
      return NextResponse.json({ error: 'Failed to move media files' }, { status: 500 })
    }

    const result = data as { success: boolean; moved_count?: number; error?: string }
    if (!result?.success) {
      const status = result?.error === 'Target folder not found' ? 404 : 400
      return NextResponse.json({ error: result?.error || 'Failed to move media files' }, { status })
    }

    return NextResponse.json({ success: true, moved_count: result.moved_count })
  } catch (error) {
    console.error('[Admin Media Move API] POST error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}))
