import { NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase'
import { withManagerContext } from '@/lib/api/with-schema-context'

// POST /api/manager/media/reorder/service — Reorder service media
export const POST = withManagerContext(async (request, context) => {
  try {
    const supabase = await createSupabaseServerClient()
    const body = await request.json()

    if (!body.service_id || !body.order || !Array.isArray(body.order)) {
      return NextResponse.json(
        { error: 'service_id and order array are required' },
        { status: 400 }
      )
    }

    const { data, error } = await supabase.rpc('reorder_service_media', {
      p_tenant_id: context.tenantId,
      p_service_id: body.service_id,
      p_order: body.order,
    })

    if (error) {
      console.error('[Media Reorder Service API] error:', error)
      return NextResponse.json({ error: 'Failed to reorder service media' }, { status: 500 })
    }

    const result = data as { success: boolean; updated?: number }
    return NextResponse.json({ success: true, updated: result?.updated || 0 })
  } catch (error) {
    console.error('[Media Reorder Service API] POST error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
})
