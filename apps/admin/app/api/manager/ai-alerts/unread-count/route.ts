import { NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase'
import { withManagerContext } from '@/lib/api/with-schema-context'

// =====================================================
// AI Alert Unread Count API
// =====================================================
// GET /api/manager/ai-alerts/unread-count
// =====================================================

export const GET = withManagerContext(async (_request, context) => {
  try {
    const supabase = await createSupabaseServerClient()
    if (!context.tenantId) {
      return NextResponse.json({ error: 'Tenant context required' }, { status: 400 })
    }

    const { data: alertCount, error: alertError } = await supabase.rpc('get_ai_unread_alert_count', {
      p_tenant_id: context.tenantId,
    })

    const { data: convCount, error: convError } = await supabase.rpc('get_ai_unread_count', {
      p_tenant_id: context.tenantId,
      p_user_id: context.userId || '',
    })

    if (alertError || convError) {
      console.error('Error getting unread counts:', alertError, convError)
    }

    return NextResponse.json({
      unread_alerts: typeof alertCount === 'number' ? alertCount : 0,
      unread_conversations: typeof convCount === 'number' ? convCount : 0,
      total: (typeof alertCount === 'number' ? alertCount : 0) + (typeof convCount === 'number' ? convCount : 0),
    })
  } catch (error) {
    console.error('Unread count API error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
})
