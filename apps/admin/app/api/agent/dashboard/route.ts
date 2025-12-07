import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase'
import { withAgentContext } from '@/lib/api/with-schema-context'

// =====================================================
// Agent Dashboard API
// =====================================================
// GET /api/agent/dashboard - Get agent dashboard stats
// =====================================================

export const GET = withAgentContext(async (request, context) => {
  try {
    const supabase = await createSupabaseServerClient()

    if (!context.tenantId || !context.userId) {
      return NextResponse.json(
        { error: 'Tenant and user context required' },
        { status: 400 }
      )
    }

    // Get agent dashboard stats from RPC
    const { data: stats, error: statsError } = await supabase.rpc(
      'get_agent_dashboard_stats',
      {
        p_tenant_id: context.tenantId,
        p_agent_id: context.userId
      }
    )

    if (statsError) {
      console.error('Error fetching agent stats:', statsError)
      return NextResponse.json(
        { error: 'Failed to fetch dashboard stats' },
        { status: 500 }
      )
    }

    // Get urgent tickets assigned to this agent (high priority, approaching SLA)
    const { data: urgentTickets, error: urgentError } = await supabase.rpc(
      'get_agent_urgent_tickets',
      {
        p_tenant_id: context.tenantId,
        p_agent_id: context.userId
      }
    )

    // Get ticket distribution for agent
    const { data: distribution, error: distError } = await supabase.rpc(
      'get_agent_ticket_distribution',
      {
        p_tenant_id: context.tenantId,
        p_agent_id: context.userId
      }
    )

    // Get agent info (including team)
    const { data: agentInfo } = await supabase.rpc(
      'get_user_with_team',
      {
        p_tenant_id: context.tenantId,
        p_user_id: context.userId
      }
    )

    // Build response in format expected by dashboard page
    const dashboardData = {
      assigned_tickets: stats?.assigned_tickets || 0,
      in_progress: stats?.in_progress || 0,
      pending: stats?.pending || 0,
      resolved_today: stats?.resolved_today || 0,
      resolved_this_week: stats?.resolved_this_week || 0,
      sla_at_risk: stats?.sla_at_risk || 0,
      sla_breached: stats?.sla_breached || 0,
      avg_response_time: stats?.avg_response_time_minutes 
        ? `${stats.avg_response_time_minutes}m` 
        : '0m',
      avg_response_time_minutes: stats?.avg_response_time_minutes || 0,
      urgent_tickets: urgentTickets || [],
      distribution: distribution || { open: 0, in_progress: 0, pending: 0, resolved: 0 },
      // Agent info
      agent_name: agentInfo?.full_name || agentInfo?.email || '',
      team_name: agentInfo?.team_name || null,
      team_id: agentInfo?.team_id || null
    }

    console.log('📊 Agent dashboard data:', {
      agentId: context.userId,
      agentName: dashboardData.agent_name,
      teamName: dashboardData.team_name,
      assigned: dashboardData.assigned_tickets,
      inProgress: dashboardData.in_progress,
      urgentCount: dashboardData.urgent_tickets.length
    })

    return NextResponse.json({ data: dashboardData })

  } catch (error) {
    console.error('Agent dashboard API error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
})
