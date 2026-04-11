import { NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase'
import { withManagerContext } from '@/lib/api/with-schema-context'

// =====================================================
// Single AI Alert API
// =====================================================
// PATCH /api/manager/ai-alerts/[id] - Mark single alert as read
// =====================================================

export const PATCH = withManagerContext(async (_request, context, params) => {
  try {
    const supabase = await createSupabaseServerClient()
    if (!context.tenantId || !context.userId) {
      return NextResponse.json({ error: 'Context required' }, { status: 400 })
    }
    const resolvedParams = params?.params as { id?: string } | undefined
    const alertId = resolvedParams?.id
    if (!alertId) {
      return NextResponse.json({ error: 'Alert ID required' }, { status: 400 })
    }

    const { data: success, error } = await supabase.rpc('mark_ai_alert_read', {
      p_tenant_id: context.tenantId,
      p_alert_id: alertId,
      p_user_id: context.userId,
    })
    if (error) {
      return NextResponse.json({ error: 'Failed to mark alert read' }, { status: 500 })
    }
    return NextResponse.json({ success: !!success })
  } catch (error) {
    console.error('Mark alert read API error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
})
