import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase'
import { withAgentContext } from '@/lib/api/with-schema-context'
import { cachedJsonResponse, cachePresets } from '@/lib/utils/cache-headers'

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

    // Calculate SLA compliance for agent's assigned tickets
    let slaStats = {
      response_met: 0,
      response_breached: 0,
      response_compliance: 100,
      resolution_met: 0,
      resolution_breached: 0,
      resolution_compliance: 100
    }
    
    // Try to get agent-specific SLA stats from get_sla_performance_by_agent
    const { data: slaData } = await supabase.rpc('get_sla_performance_by_agent')
    if (slaData?.success && Array.isArray(slaData?.agents)) {
      // Find this agent's stats
      const agentStats = slaData.agents.find((a: { agent_id?: string; user_id?: string }) => 
        a.agent_id === context.userId || a.user_id === context.userId
      )
      if (agentStats) {
        const responseMet = agentStats.response_sla_met || 0
        const responseBreached = agentStats.response_sla_breached || 0
        const resolutionMet = agentStats.resolution_sla_met || 0
        const resolutionBreached = agentStats.resolution_sla_breached || 0
        
        slaStats = {
          response_met: responseMet,
          response_breached: responseBreached,
          response_compliance: (responseMet + responseBreached) > 0 
            ? Math.round((responseMet / (responseMet + responseBreached)) * 100)
            : 100,
          resolution_met: resolutionMet,
          resolution_breached: resolutionBreached,
          resolution_compliance: (resolutionMet + resolutionBreached) > 0
            ? Math.round((resolutionMet / (resolutionMet + resolutionBreached)) * 100)
            : 100
        }
      }
    }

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
      team_id: agentInfo?.team_id || null,
      // NEW: District info from get_user_with_team
      district_id: agentInfo?.district_id || null,
      district_name: agentInfo?.district_name || null,
      district: agentInfo?.district || null,
      // SLA compliance stats
      sla_stats: slaStats
    }

    console.log('📊 Agent dashboard data:', {
      agentId: context.userId,
      agentName: dashboardData.agent_name,
      teamName: dashboardData.team_name,
      assigned: dashboardData.assigned_tickets,
      inProgress: dashboardData.in_progress,
      urgentCount: dashboardData.urgent_tickets.length,
      slaCompliance: slaStats.resolution_compliance
    })

    // Return response with cache headers for dashboard data
    // 30 second cache with 60 second stale-while-revalidate
    return cachedJsonResponse({ data: dashboardData }, cachePresets.dashboard)

  } catch (error) {
    console.error('Agent dashboard API error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
})
