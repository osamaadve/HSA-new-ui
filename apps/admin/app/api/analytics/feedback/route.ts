import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseAdminClient } from '@/lib/supabase'
import { withSchemaContext } from '@/lib/api/with-schema-context'

// =====================================================
// Feedback Analytics API
// GET /api/analytics/feedback - User satisfaction metrics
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
    const includeTrend = searchParams.get('include_trend') === 'true'
    const includeNegative = searchParams.get('include_negative') === 'true'

    // Get main stats
    const { data: stats, error } = await supabase.rpc('get_feedback_stats', {
      p_tenant_id: context.tenantId,
      p_start_date: startDate,
      p_end_date: endDate,
    })

    if (error) {
      console.error('Feedback stats error:', error)
      return NextResponse.json(
        { error: error instanceof Error ? error.message : 'Unknown error' },
        { status: 500 }
      )
    }

    const response: { stats: unknown; trend?: unknown; negative_responses?: unknown } = { stats }

    // Optionally include trend
    if (includeTrend) {
      const { data: trend } = await supabase.rpc('get_feedback_trend', {
        p_tenant_id: context.tenantId,
        p_start_date: startDate,
        p_end_date: endDate,
      })
      response.trend = trend || []
    }

    // Optionally include negative responses
    if (includeNegative) {
      const { data: negativeResponses } = await supabase.rpc('get_negative_feedback_responses', {
        p_tenant_id: context.tenantId,
        p_limit: 20,
      })
      response.negative_responses = negativeResponses || []
    }

    return NextResponse.json(response)

  } catch (error: unknown) {
    console.error('Feedback analytics API error:', error)
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Internal server error' },
      { status: 500 }
    )
  }
}, {
  requireContext: true,
  validate: false,
  allowedRoles: ['system_admin', 'support_manager'],
})
