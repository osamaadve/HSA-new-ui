import { NextResponse } from 'next/server'
import { createSupabaseAdminClient } from '@/lib/supabase'
import { withSystemAdminContext, getRouteId } from '@/lib/api/with-schema-context'
import { withPermissionCheck } from '@/lib/auth/api-permission-guard'

// POST /api/admin/tenants/[id]/media/reorder/service — Reorder service media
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

    if (!body.service_id || !body.order || !Array.isArray(body.order)) {
      return NextResponse.json(
        { error: 'service_id and order array are required' },
        { status: 400 }
      )
    }

    const { data, error } = await supabase.rpc('reorder_service_media', {
      p_tenant_id: tenantId,
      p_service_id: body.service_id,
      p_order: body.order,
    })

    if (error) {
      console.error('[Admin Media Reorder Service API] error:', error)
      return NextResponse.json({ error: 'Failed to reorder service media' }, { status: 500 })
    }

    const result = data as { success: boolean; updated?: number }
    return NextResponse.json({ success: true, updated: result?.updated || 0 })
  } catch (error) {
    console.error('[Admin Media Reorder Service API] POST error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}))
