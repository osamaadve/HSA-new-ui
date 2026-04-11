import { NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase'
import { withManagerContext } from '@/lib/api/with-schema-context'

// =====================================================
// Manager Conversation Analytics API
// =====================================================
// GET /api/manager/conversation-analytics - Get AI conversation analytics
// =====================================================

export const GET = withManagerContext(async (request, context) => {
  try {
    const supabase = await createSupabaseServerClient()

    if (!context.tenantId) {
      return NextResponse.json(
        { error: 'Tenant context required' },
        { status: 400 }
      )
    }

    const { searchParams } = new URL(request.url)
    const dateFrom = searchParams.get('date_from') || undefined
    const dateTo = searchParams.get('date_to') || undefined

    const { data, error } = await supabase.rpc('get_conversation_analytics', {
      p_tenant_id: context.tenantId,
      p_date_from: dateFrom || null,
      p_date_to: dateTo || null,
    })

    if (error) {
      console.error('Error fetching conversation analytics:', error)
      return NextResponse.json(
        { error: 'Failed to fetch analytics' },
        { status: 500 }
      )
    }

    return NextResponse.json({
      data: data || {},
    })
  } catch (error) {
    console.error('Conversation analytics API error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
})
