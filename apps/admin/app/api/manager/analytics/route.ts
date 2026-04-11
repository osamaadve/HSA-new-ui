import { NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase'
import { withManagerContext } from '@/lib/api/with-schema-context'

// =====================================================
// Manager Analytics API
// =====================================================
// GET /api/manager/analytics - Get detailed analytics
// =====================================================

interface AnalyticsAgent {
  agent_id?: string
  agent_name?: string
  tickets_handled?: number
  tickets_resolved?: number
  avg_response_minutes?: number
  current_workload?: number
}

interface AnalyticsTicket {
  status?: string
  priority?: { name?: string }
  category?: { name?: string }
  created_at: string
  resolved_at?: string
}

interface DistributionItem {
  status?: string
  priority?: string
  category?: string
  count: number
}

interface AnalyticsData {
  summary: Record<string, unknown> & { tickets_by_district?: unknown[]; tickets_by_section?: unknown[] }
  ticket_distribution?: {
    by_status: DistributionItem[]
    by_priority: DistributionItem[]
    by_category: DistributionItem[]
    total: number
  }
  agent_performance?: {
    agents: AnalyticsAgent[]
    top_performers: AnalyticsAgent[]
    fastest_responders: AnalyticsAgent[]
    workload_distribution: { agent_name?: string; current_workload: number }[]
  }
  sla_metrics?: {
    compliance_percentage: number
    breached_count: number
    at_risk_count: number
    avg_response_time_hours: number
  }
  trends?: {
    period_days: number
    daily: Array<{ date: string; created: number; resolved: number }>
  }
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

    // Parse query parameters
    const { searchParams } = new URL(request.url)
    const daysBack = parseInt(searchParams.get('days') || '30')
    const type = searchParams.get('type') || 'all' // all, tickets, sla, agents
    const districtId = searchParams.get('district') || null  // NEW: district filter

    const analytics: AnalyticsData = { summary: {} }

    // Get dashboard stats as base
    const { data: dashboardStats } = await supabase.rpc(
      'get_manager_dashboard_stats',
      { p_tenant_id: context.tenantId }
    )
    analytics.summary = dashboardStats || {}

    // Get trend comparison data (real percentages)
    let trendData: Record<string, unknown> | null = null
    try {
      const { data: trends } = await supabase.rpc('get_ticket_stats_comparison', {
        p_tenant_id: context.tenantId,
        p_days_back: daysBack,
        p_district_id: districtId
      })
      trendData = trends
    } catch {
      // Function may not exist yet
    }

    // Ticket distribution by status
    if (type === 'all' || type === 'tickets') {
      const { data: ticketsByStatus } = await supabase.rpc('list_tickets', {
        p_tenant_id: context.tenantId,
        p_user_id: context.userId,
        p_user_role: 'support_manager',
        p_filters: { sortBy: 'status', sortOrder: 'asc' },
        p_pagination: { page: 1, limit: 1000 }
      })

      // Aggregate by status, priority, and category
      const statusCounts: Record<string, number> = {}
      const priorityCounts: Record<string, number> = {}
      const categoryCounts: Record<string, number> = {}

      const ticketList = Array.isArray(ticketsByStatus) ? ticketsByStatus : []
      ticketList.forEach((ticket: AnalyticsTicket) => {
        // Status counts
        const status = ticket.status || 'unknown'
        statusCounts[status] = (statusCounts[status] || 0) + 1
        
        // Priority counts
        if (ticket.priority?.name) {
          priorityCounts[ticket.priority.name] = (priorityCounts[ticket.priority.name] || 0) + 1
        }
        
        // Category counts
        if (ticket.category?.name) {
          categoryCounts[ticket.category.name] = (categoryCounts[ticket.category.name] || 0) + 1
        }
      })

      analytics.ticket_distribution = {
        by_status: Object.entries(statusCounts).map(([status, count]) => ({ status, count })),
        by_priority: Object.entries(priorityCounts).map(([priority, count]) => ({ priority, count })),
        by_category: Object.entries(categoryCounts).map(([category, count]) => ({ category, count })),
        total: ticketList.length
      }
    }

    // Team performance
    if (type === 'all' || type === 'agents') {
      const { data: teamPerformance } = await supabase.rpc(
        'get_enhanced_team_performance',  // Use enhanced version for district support
        { 
          p_tenant_id: context.tenantId, 
          p_days_back: daysBack,
          p_district_id: districtId  // District filter support
        }
      )

      // Sort by different metrics
      const agents = teamPerformance || []
      analytics.agent_performance = {
        agents,
        top_performers: [...agents].sort((a: AnalyticsAgent, b: AnalyticsAgent) => 
          (b.tickets_resolved || 0) - (a.tickets_resolved || 0)
        ).slice(0, 5),
        fastest_responders: [...agents].sort((a: AnalyticsAgent, b: AnalyticsAgent) => 
          (a.avg_response_minutes || 999999) - (b.avg_response_minutes || 999999)
        ).slice(0, 5),
        workload_distribution: agents.map((a: AnalyticsAgent) => ({
          agent_name: a.agent_name,
          current_workload: a.current_workload || 0
        }))
      }
    }

    // SLA metrics
    if (type === 'all' || type === 'sla') {
      analytics.sla_metrics = {
        compliance_percentage: dashboardStats?.sla_compliance_percentage || 100,
        breached_count: dashboardStats?.sla_breached || 0,
        at_risk_count: dashboardStats?.sla_at_risk || 0,
        avg_response_time_hours: dashboardStats?.avg_response_time_hours || 0
      }
    }

    // Trend data (simplified - tickets created per day)
    if (type === 'all' || type === 'tickets') {
      const { data: recentTickets } = await supabase.rpc('list_tickets', {
        p_tenant_id: context.tenantId,
        p_user_id: context.userId,
        p_user_role: 'support_manager',
        p_filters: { 
          dateFrom: new Date(Date.now() - daysBack * 24 * 60 * 60 * 1000).toISOString(),
          sortBy: 'created_at',
          sortOrder: 'desc'
        },
        p_pagination: { page: 1, limit: 1000 }
      })

      // Group by date
      const dailyCounts: Record<string, { created: number; resolved: number }> = {}
      const recentList = Array.isArray(recentTickets) ? recentTickets : []
      recentList.forEach((ticket: AnalyticsTicket) => {
        const date = new Date(ticket.created_at).toISOString().split('T')[0]
        if (!dailyCounts[date]) {
          dailyCounts[date] = { created: 0, resolved: 0 }
        }
        dailyCounts[date].created++
        
        if (ticket.resolved_at) {
          const resolvedDate = new Date(ticket.resolved_at).toISOString().split('T')[0]
          if (!dailyCounts[resolvedDate]) {
            dailyCounts[resolvedDate] = { created: 0, resolved: 0 }
          }
          dailyCounts[resolvedDate].resolved++
        }
      })

      analytics.trends = {
        period_days: daysBack,
        daily: Object.entries(dailyCounts)
          .map(([date, counts]) => ({ date, ...counts }))
          .sort((a, b) => a.date.localeCompare(b.date))
      }
    }

    // Transform to match frontend Analytics interface
    const totalTickets = analytics.ticket_distribution?.total || 0
    const categoryData = analytics.ticket_distribution?.by_category || []
    const priorityData = analytics.ticket_distribution?.by_priority || []
    const statusData = analytics.ticket_distribution?.by_status || []
    
    // Calculate KPIs with trends using real data from get_ticket_stats_comparison
    const avgResponseHours = analytics.sla_metrics?.avg_response_time_hours || 0
    
    // Use real trend data or calculate from counts
    const ticketsTrendPercent = (trendData as Record<string, number> | null)?.total_tickets_change_percent ?? 0
    const responseTrendPercent = (trendData as Record<string, number> | null)?.avg_response_change_percent ?? 0

    return NextResponse.json({
      data: {
        // KPIs for analytics page - using real trend data where available
        kpis: {
          total_tickets: totalTickets,
          total_tickets_change: Math.round(ticketsTrendPercent),
          avg_response_time: avgResponseHours > 0 ? `${avgResponseHours}h` : '1h',
          response_time_change: Math.round(responseTrendPercent * -1), // Negative = improvement
          first_contact_resolution: 75, // Placeholder - requires FCR tracking
          fcr_change: 0, // Placeholder
          csat_score: 4.5, // Placeholder - requires feedback system
          csat_change: 0 // Placeholder
        },
        
        // ticket_volume from trends.daily - includes both opened and resolved
        ticket_volume: (analytics.trends?.daily || []).map((d) => ({
          date: d.date,
          opened: d.created || 0,
          resolved: d.resolved || 0
        })),
        
        // priority_distribution
        priority_distribution: priorityData.map((p: DistributionItem) => ({
          priority: p.priority || 'غير محدد',
          count: p.count || 0,
          percentage: totalTickets > 0 ? Math.round((p.count / totalTickets) * 100) : 0
        })),
        
        // status_distribution
        status_distribution: statusData.map((s: DistributionItem) => ({
          status: translateStatus(s.status || 'unknown'),
          count: s.count || 0,
          percentage: totalTickets > 0 ? Math.round((s.count / totalTickets) * 100) : 0
        })),
        
        // category_breakdown from ticket_distribution.by_category
        category_breakdown: categoryData.map((c: DistributionItem) => ({
          category: c.category || 'غير مصنف',
          count: c.count || 0,
          percentage: totalTickets > 0 ? Math.round((c.count / totalTickets) * 100) : 0
        })),
        
        // sla_compliance from sla_metrics
        sla_compliance: {
          percentage: analytics.sla_metrics?.compliance_percentage || 100,
          met: totalTickets - (analytics.sla_metrics?.breached_count || 0),
          breached: analytics.sla_metrics?.breached_count || 0
        },
        
        // team_performance - matches UI interface field name
        team_performance: (analytics.agent_performance?.agents || []).map((a: AnalyticsAgent) => ({
          id: a.agent_id || '',
          name: a.agent_name || 'غير معروف',
          tickets_resolved: a.tickets_resolved || 0,
          avg_response_time: a.avg_response_minutes 
            ? `${Math.round(a.avg_response_minutes)}m` 
            : '0m',
          csat_score: 4.5, // Placeholder - requires feedback system
          fcr_rate: 75 // Placeholder - requires FCR tracking
        })),
        
        // Also provide agent_comparison for backwards compatibility
        agent_comparison: (analytics.agent_performance?.agents || []).map((a: AnalyticsAgent) => ({
          agent_name: a.agent_name || 'غير معروف',
          tickets_resolved: a.tickets_resolved || 0,
          avg_rating: 4.5 // Placeholder
        })),
        
        // Leaderboard for top performers
        agent_leaderboard: (analytics.agent_performance?.top_performers || []).map((a: AnalyticsAgent, index: number) => ({
          rank: index + 1,
          agent_name: a.agent_name || 'غير معروف',
          tickets_resolved: a.tickets_resolved || 0,
          avg_response_minutes: a.avg_response_minutes || 0,
          satisfaction_rate: 85 // Placeholder
        })),
        
        // NEW: District breakdown from get_manager_dashboard_stats
        tickets_by_district: analytics.summary?.tickets_by_district || [],
        
        // NEW: Section breakdown from get_manager_dashboard_stats
        tickets_by_section: analytics.summary?.tickets_by_section || []
      },
      meta: {
        period_days: daysBack,
        generated_at: new Date().toISOString()
      }
    })

  } catch (error) {
    console.error('Manager analytics API error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
})

/**
 * Translate status to Arabic
 */
function translateStatus(status: string): string {
  const translations: Record<string, string> = {
    'open': 'مفتوحة',
    'in_progress': 'قيد المعالجة',
    'pending': 'معلقة',
    'resolved': 'محلولة',
    'closed': 'مغلقة'
  }
  return translations[status] || status
}
