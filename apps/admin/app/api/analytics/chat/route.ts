import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseAdminClient } from '@/lib/supabase'
import { withSchemaContext } from '@/lib/api/with-schema-context'

// =====================================================
// Chat Analytics API
// GET /api/analytics/chat - Chat session and message metrics
// =====================================================

export const GET = withSchemaContext(async (request, context) => {
  try {
    const supabase = createSupabaseAdminClient()

    if (!context.tenantId) {
      return NextResponse.json(
        { error: 'Tenant context required' },
        { status: 400 }
      )
    }

    const { searchParams } = new URL(request.url)
    const startDate = searchParams.get('start_date') || undefined
    const endDate = searchParams.get('end_date') || undefined
    const includeDaily = searchParams.get('include_daily') === 'true'
    const includePeakHours = searchParams.get('include_peak_hours') === 'true'

    // Get main analytics
    const { data: analytics, error } = await supabase.rpc('get_chat_analytics', {
      p_tenant_id: context.tenantId,
      p_start_date: startDate,
      p_end_date: endDate,
    })

    if (error) {
      console.error('Chat analytics error:', error)
      return NextResponse.json(
        { error: error.message },
        { status: 500 }
      )
    }

    const response: any = { analytics }

    // Optionally include daily stats
    if (includeDaily) {
      const { data: dailyStats } = await supabase.rpc('get_chat_daily_stats', {
        p_tenant_id: context.tenantId,
        p_start_date: startDate,
        p_end_date: endDate,
      })
      response.daily_stats = dailyStats || []
    }

    // Optionally include peak hours
    if (includePeakHours) {
      const { data: peakHours } = await supabase.rpc('get_chat_peak_hours', {
        p_tenant_id: context.tenantId,
        p_start_date: startDate,
        p_end_date: endDate,
      })
      response.peak_hours = peakHours || []
    }

    return NextResponse.json(response)

  } catch (error: any) {
    console.error('Chat analytics API error:', error)
    return NextResponse.json(
      { error: error.message || 'Internal server error' },
      { status: 500 }
    )
  }
}, {
  requireContext: true,
  validate: false,
  allowedRoles: ['system_admin', 'support_manager'],
})
