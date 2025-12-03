import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase'
import { withManagerContext } from '@/lib/api/with-schema-context'

// =====================================================
// Manager Dashboard API
// =====================================================
// GET /api/manager/dashboard - Get manager dashboard stats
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

    // Get manager dashboard stats
    const { data: stats, error: statsError } = await supabase.rpc(
      'get_manager_dashboard_stats',
      {
        p_tenant_id: context.tenantId
      }
    )

    if (statsError) {
      console.error('Error fetching manager stats:', statsError)
      return NextResponse.json(
        { error: 'Failed to fetch dashboard stats' },
        { status: 500 }
      )
    }

    // Get team performance
    const { data: teamPerformance, error: teamError } = await supabase.rpc(
      'get_team_performance',
      {
        p_tenant_id: context.tenantId,
        p_days_back: 7
      }
    )

    // Get queue stats
    const { data: queueStats, error: queueError } = await supabase.rpc(
      'get_queue_stats',
      {
        p_tenant_id: context.tenantId,
        p_team_id: null
      }
    )

    return NextResponse.json({
      data: {
        stats: stats || {},
        team_performance: teamPerformance || [],
        queue_stats: queueStats || {}
      }
    })

  } catch (error) {
    console.error('Manager dashboard API error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
})
