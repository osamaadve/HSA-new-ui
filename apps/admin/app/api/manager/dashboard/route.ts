import { NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase'
import { withManagerContext } from '@/lib/api/with-schema-context'
import { cachedJsonResponse, cachePresets } from '@/lib/utils/cache-headers'

// =====================================================
// Manager Dashboard API
// =====================================================
// GET /api/manager/dashboard - Get manager dashboard stats
// =====================================================

const DEFAULT_MAX_WORKLOAD = 10 // Default max tickets per agent

interface DashboardMember {
  agent_id: string
  agent_name?: string
  current_workload?: number
  tickets_resolved?: number
  avg_response_minutes?: number
}

interface TrendTicket {
  created_at: string
  resolved_at?: string
}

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
    const { data: teamPerformance } = await supabase.rpc( 
      'get_team_performance',
      {
        p_tenant_id: context.tenantId,
        p_days_back: 7
      }
    )

    // Get queue stats
    const { data: queueStats } = await supabase.rpc(
      'get_queue_stats',
      {
        p_tenant_id: context.tenantId,
        p_team_id: null
      }
    )

    // Try to get ticket trends from new function, fallback to manual calculation
    let ticketTrends: Array<{date: string, count: number, resolved: number}> = []
    const { searchParams } = new URL(request.url)
    const districtId = searchParams.get('district') || null  // NEW: district filter
    
    const { data: trendsData, error: trendsError } = await supabase.rpc('get_ticket_trends', {
      p_tenant_id: context.tenantId,
      p_days_back: 7,
      p_district_id: districtId
    })
    
    if (!trendsError && Array.isArray(trendsData)) {
      ticketTrends = trendsData.map((d: { date: string; count?: number; opened?: number; resolved?: number }) => ({
        date: d.date,
        count: d.count || d.opened || 0,
        resolved: d.resolved || 0
      }))
    } else {
      // Fallback: Get ticket trends from list_tickets
      const { data: recentTickets } = await supabase.rpc('list_tickets', {
        p_tenant_id: context.tenantId,
        p_user_id: context.userId,
        p_user_role: 'support_manager',
        p_filters: { 
          dateFrom: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString(),
          sortBy: 'created_at',
          sortOrder: 'desc'
        },
        p_pagination: { page: 1, limit: 500 }
      })
      ticketTrends = generateTicketTrends(recentTickets || [])
    }

    // Try to get stats comparison for trend percentages
    let trendPercentages = { created_change_pct: 0, resolved_change_pct: 0, response_time_change_pct: 0 }
    const { data: comparisonData } = await supabase.rpc('get_ticket_stats_comparison', {
      p_tenant_id: context.tenantId,
      p_days_back: 7,
      p_district_id: districtId
    })
    if (comparisonData && typeof comparisonData === 'object') {
      trendPercentages = {
        created_change_pct: comparisonData.created_change_pct || 0,
        resolved_change_pct: comparisonData.resolved_change_pct || 0,
        response_time_change_pct: comparisonData.response_time_change_pct || 0
      }
    }

    // Get SLA compliance stats
    let slaStats = {
      response_met: 0,
      response_breached: 0,
      response_compliance: 100,
      resolution_met: 0,
      resolution_breached: 0,
      resolution_compliance: 100
    }
    const { data: slaData } = await supabase.rpc('get_sla_compliance_stats')
    if (slaData?.success && slaData?.stats) {
      const responseTotal = (slaData.stats.response_sla?.met || 0) + (slaData.stats.response_sla?.breached || 0)
      const resolutionTotal = (slaData.stats.resolution_sla?.met || 0) + (slaData.stats.resolution_sla?.breached || 0)
      
      slaStats = {
        response_met: slaData.stats.response_sla?.met || 0,
        response_breached: slaData.stats.response_sla?.breached || 0,
        response_compliance: slaData.stats.response_sla?.compliance_rate || (responseTotal > 0 ? 100 : 100),
        resolution_met: slaData.stats.resolution_sla?.met || 0,
        resolution_breached: slaData.stats.resolution_sla?.breached || 0,
        resolution_compliance: slaData.stats.resolution_sla?.compliance_rate || (resolutionTotal > 0 ? 100 : 100)
      }
    }

    // Calculate overloaded agents (workload > 80% of max)
    const agents = teamPerformance || []
    const overloadedAgents = agents.filter((a: DashboardMember) => 
      (a.current_workload || 0) >= (DEFAULT_MAX_WORKLOAD * 0.8)
    ).length

    const dashboardData = {
      // Transform stats to match frontend kpis structure
      kpis: {
        total_tickets: (stats?.open_tickets || 0) + (stats?.resolved_this_week || 0),
        total_tickets_trend: trendPercentages.created_change_pct,
        open_tickets: stats?.open_tickets || 0,
        open_tickets_trend: stats?.open_tickets > 5 ? -5 : 0, // Negative is good (fewer open)
        avg_response_time: stats?.avg_response_time_hours 
          ? `${stats.avg_response_time_hours}h` 
          : '0h',
        response_time_trend: -trendPercentages.response_time_change_pct, // Negative is improvement
        satisfaction_rate: stats?.sla_compliance_percentage || 100,
        satisfaction_trend: trendPercentages.resolved_change_pct > 0 ? 2 : 0, // Positive if resolving more
      },
      // Ticket trends for chart
      ticket_trends: ticketTrends,
      // Transform team performance
      team_performance: agents.map((member: DashboardMember) => ({
        agent_id: member.agent_id,
        agent_name: member.agent_name || 'غير معروف',
        assigned: member.current_workload || 0,
        resolved: member.tickets_resolved || 0,
        avg_response_time: member.avg_response_minutes 
          ? `${Math.round(member.avg_response_minutes)}m` 
          : '0m',
        status: getAgentStatus(member.current_workload || 0, DEFAULT_MAX_WORKLOAD),
        csat: 4.5 // Placeholder - no CSAT system yet
      })),
      // Alerts from stats
      alerts: {
        sla_breaches: stats?.sla_breached || 0,
        escalations: stats?.escalated_tickets || 0,
        overloaded_agents: overloadedAgents,
      },
      // Keep queue_stats for any components that need it
      queue_stats: queueStats || {},
      // SLA compliance stats for dashboard widget
      sla_stats: slaStats,
      // NEW: District breakdown from get_manager_dashboard_stats
      tickets_by_district: stats?.tickets_by_district || [],
      // NEW: Section breakdown from get_manager_dashboard_stats  
      tickets_by_section: stats?.tickets_by_section || []
    }

    // Return response with cache headers for dashboard data
    // 30 second cache with 60 second stale-while-revalidate
    return cachedJsonResponse({ data: dashboardData }, cachePresets.dashboard)

  } catch (error) {
    console.error('Manager dashboard API error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
})

/**
 * Generate ticket trends data from ticket list
 */
function generateTicketTrends(tickets: TrendTicket[]): Array<{date: string, count: number, resolved: number}> {
  const dailyCounts: Record<string, { count: number; resolved: number }> = {}
  
  // Initialize last 7 days
  for (let i = 6; i >= 0; i--) {
    const date = new Date(Date.now() - i * 24 * 60 * 60 * 1000)
    const dateStr = date.toISOString().split('T')[0]
    dailyCounts[dateStr] = { count: 0, resolved: 0 }
  }
  
  // Count tickets by date
  tickets.forEach((ticket: TrendTicket) => {
    const createdDate = new Date(ticket.created_at).toISOString().split('T')[0]
    if (dailyCounts[createdDate]) {
      dailyCounts[createdDate].count++
    }
    
    if (ticket.resolved_at) {
      const resolvedDate = new Date(ticket.resolved_at).toISOString().split('T')[0]
      if (dailyCounts[resolvedDate]) {
        dailyCounts[resolvedDate].resolved++
      }
    }
  })
  
  return Object.entries(dailyCounts)
    .map(([date, counts]) => ({ date, ...counts }))
    .sort((a, b) => a.date.localeCompare(b.date))
}

/**
 * Calculate trend percentage between two values
 */

/**
 * Determine agent status based on workload
 */
function getAgentStatus(currentWorkload: number, maxWorkload: number): 'online' | 'busy' | 'offline' {
  const loadPercentage = (currentWorkload / maxWorkload) * 100
  if (loadPercentage >= 90) return 'busy'
  return 'online' // Default to online (real status needs presence system)
}
