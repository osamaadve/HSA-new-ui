import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase'
import { withManagerContext } from '@/lib/api/with-schema-context'

// =====================================================
// Manager Analytics API
// =====================================================
// GET /api/manager/analytics - Get detailed analytics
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
    const daysBack = parseInt(searchParams.get('days') || '30')
    const type = searchParams.get('type') || 'all' // all, tickets, sla, agents

    const analytics: Record<string, any> = {}

    // Get dashboard stats as base
    const { data: dashboardStats } = await supabase.rpc(
      'get_manager_dashboard_stats',
      { p_tenant_id: context.tenantId }
    )
    analytics.summary = dashboardStats || {}

    // Ticket distribution by status
    if (type === 'all' || type === 'tickets') {
      const { data: ticketsByStatus } = await supabase.rpc('list_tickets', {
        p_tenant_id: context.tenantId,
        p_user_id: context.userId,
        p_user_role: 'support_manager',
        p_filters: { sortBy: 'status', sortOrder: 'asc' },
        p_pagination: { page: 1, limit: 1000 }
      })

      // Aggregate by status
      const statusCounts: Record<string, number> = {}
      const priorityCounts: Record<string, number> = {}
      const categoryCounts: Record<string, number> = {}

      const ticketList = Array.isArray(ticketsByStatus) ? ticketsByStatus : []
      ticketList.forEach((ticket: any) => {
        statusCounts[ticket.status] = (statusCounts[ticket.status] || 0) + 1
        if (ticket.priority?.name) {
          priorityCounts[ticket.priority.name] = (priorityCounts[ticket.priority.name] || 0) + 1
        }
        if (ticket.category?.name) {
          categoryCounts[ticket.category.name] = (categoryCounts[ticket.category.name] || 0) + 1
        }
      })

      analytics.ticket_distribution = {
        by_status: Object.entries(statusCounts).map(([status, count]) => ({ status, count })),
        by_priority: Object.entries(priorityCounts).map(([priority, count]) => ({ priority, count })),
        by_category: Object.entries(categoryCounts).map(([category, count]) => ({ category, count })),
        total: ticketsByStatus?.length || 0
      }
    }

    // Team performance
    if (type === 'all' || type === 'agents') {
      const { data: teamPerformance } = await supabase.rpc(
        'get_team_performance',
        { p_tenant_id: context.tenantId, p_days_back: daysBack }
      )

      // Sort by different metrics
      const agents = teamPerformance || []
      analytics.agent_performance = {
        agents,
        top_performers: [...agents].sort((a: any, b: any) => 
          (b.tickets_resolved || 0) - (a.tickets_resolved || 0)
        ).slice(0, 5),
        fastest_responders: [...agents].sort((a: any, b: any) => 
          (a.avg_response_minutes || 999999) - (b.avg_response_minutes || 999999)
        ).slice(0, 5),
        workload_distribution: agents.map((a: any) => ({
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
      // This would ideally be a separate DB function for efficiency
      // For now, calculate from ticket list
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
      recentList.forEach((ticket: any) => {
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
    
    return NextResponse.json({
      data: {
        // ticket_volume from trends.daily
        ticket_volume: (analytics.trends?.daily || []).map((d: any) => ({
          date: d.date,
          count: d.created || 0
        })),
        
        // category_breakdown from ticket_distribution.by_category
        category_breakdown: categoryData.map((c: any) => ({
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
        
        // agent_comparison from agent_performance
        agent_comparison: (analytics.agent_performance?.agents || []).map((a: any) => ({
          agent_name: a.agent_name || 'غير معروف',
          tickets_resolved: a.tickets_resolved || 0,
          avg_rating: 4.5 // TODO: Implement rating system
        }))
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
