import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase'
import { withManagerContext } from '@/lib/api/with-schema-context'

// =====================================================
// Manager Team API
// =====================================================
// GET /api/manager/team - Get team performance overview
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

    // Parse query parameters
    const { searchParams } = new URL(request.url)
    const daysBack = parseInt(searchParams.get('days') || '7')

    // Get team performance
    const { data: teamPerformance, error } = await supabase.rpc(
      'get_team_performance',
      {
        p_tenant_id: context.tenantId,
        p_days_back: daysBack
      }
    )

    if (error) {
      console.error('Error fetching team performance:', error)
      return NextResponse.json(
        { error: 'Failed to fetch team data' },
        { status: 500 }
      )
    }

    // Calculate team totals
    const agents = teamPerformance || []
    const totals = {
      total_agents: agents.length,
      total_tickets_handled: agents.reduce((sum: number, a: any) => sum + (a.tickets_handled || 0), 0),
      total_tickets_resolved: agents.reduce((sum: number, a: any) => sum + (a.tickets_resolved || 0), 0),
      avg_response_time_minutes: agents.length > 0
        ? Math.round(agents.reduce((sum: number, a: any) => sum + (a.avg_response_minutes || 0), 0) / agents.length)
        : 0,
      total_current_workload: agents.reduce((sum: number, a: any) => sum + (a.current_workload || 0), 0)
    }

    return NextResponse.json({
      data: agents.map((agent: any) => ({
        id: agent.agent_id,
        name: agent.agent_name || 'غير معروف',
        email: agent.email || '',
        avatar_url: agent.avatar_url,
        stats: {
          assigned: agent.current_workload || 0,
          in_progress: agent.current_workload || 0, // Same as current workload
          resolved_today: agent.tickets_resolved || 0,
          avg_response_time: agent.avg_response_minutes 
            ? `${Math.round(agent.avg_response_minutes)}m` 
            : '0m'
        },
        status: 'online' as const // TODO: Implement real online status
      })),
      totals,
      period_days: daysBack
    })

  } catch (error) {
    console.error('Manager team API error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
})
