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
        // Transform stats to match frontend kpis structure
        kpis: {
          total_tickets: (stats?.open_tickets || 0) + (stats?.resolved_this_week || 0),
          total_tickets_trend: 0, // TODO: Calculate from historical data
          open_tickets: stats?.open_tickets || 0,
          open_tickets_trend: 0, // TODO: Calculate from historical data
          avg_response_time: stats?.avg_response_time_hours 
            ? `${stats.avg_response_time_hours}h` 
            : '0h',
          response_time_trend: 0, // TODO: Calculate from historical data
          satisfaction_rate: stats?.sla_compliance_percentage || 100,
          satisfaction_trend: 0, // TODO: Calculate from historical data
        },
        // Transform team performance
        team_performance: (teamPerformance || []).map((member: any) => ({
          agent_id: member.agent_id,
          agent_name: member.agent_name || 'غير معروف',
          assigned: member.current_workload || 0,
          resolved: member.tickets_resolved || 0,
          avg_response_time: member.avg_response_minutes 
            ? `${Math.round(member.avg_response_minutes)}m` 
            : '0m',
        })),
        // Alerts from stats
        alerts: {
          sla_breaches: stats?.sla_breached || 0,
          escalations: stats?.escalated_tickets || 0,
          overloaded_agents: 0, // TODO: Calculate based on workload thresholds
        },
        // Keep queue_stats for any components that need it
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
