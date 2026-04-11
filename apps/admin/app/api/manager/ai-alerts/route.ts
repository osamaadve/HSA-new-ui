import { NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase'
import { withManagerContext } from '@/lib/api/with-schema-context'

// =====================================================
// AI Conversation Alerts API
// =====================================================
// GET  /api/manager/ai-alerts - List alerts
// POST /api/manager/ai-alerts - Mark all as read
// =====================================================

export const GET = withManagerContext(async (request, context) => {
  try {
    const supabase = await createSupabaseServerClient()
    if (!context.tenantId) {
      return NextResponse.json({ error: 'Tenant context required' }, { status: 400 })
    }
    const { searchParams } = new URL(request.url)
    const unreadOnly = searchParams.get('unread_only') === 'true'
    const limit = Math.min(parseInt(searchParams.get('limit') || '30'), 100)

    const { data, error } = await supabase.rpc('list_ai_alerts', {
      p_tenant_id: context.tenantId,
      p_unread_only: unreadOnly,
      p_limit: limit,
    })
    if (error) {
      console.error('Error listing AI alerts:', error)
      return NextResponse.json({ error: 'Failed to list alerts' }, { status: 500 })
    }
    return NextResponse.json({ data: data || [] })
  } catch (error) {
    console.error('AI alerts API error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
})

// Mark all alerts as read
export const POST = withManagerContext(async (_request, context) => {
  try {
    const supabase = await createSupabaseServerClient()
    if (!context.tenantId || !context.userId) {
      return NextResponse.json({ error: 'Context required' }, { status: 400 })
    }
    const { data: count, error } = await supabase.rpc('mark_all_ai_alerts_read', {
      p_tenant_id: context.tenantId,
      p_user_id: context.userId,
    })
    if (error) {
      return NextResponse.json({ error: 'Failed to mark alerts read' }, { status: 500 })
    }
    return NextResponse.json({ success: true, marked: count || 0 })
  } catch (error) {
    console.error('Mark alerts read API error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
})
