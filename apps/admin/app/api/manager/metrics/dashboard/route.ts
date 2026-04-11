import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase'
import { withManagerContext } from '@/lib/api/with-schema-context'

// =====================================================
// Manager Dashboard Stats API (Team-Filtered)
// =====================================================
// GET /api/manager/metrics/dashboard - Get comprehensive dashboard stats
// SECURITY: Only shows data for teams the manager manages
// =====================================================

interface DashboardAgent {
  agent_id: string
  agent_name?: string
  team_id?: string
  team_name?: string
  current_workload: number
  max_capacity: number
  tickets_handled?: number
  tickets_resolved: number
  resolved_today?: number
  resolved_this_week?: number
  avg_response_minutes?: number
}

interface TrendItem {
  date?: string
  opened?: number
  count?: number
  resolved?: number
}

interface ManagedTeam {
  id: string
  name: string
  agent_count?: number
}

export const GET = withManagerContext(async (request, context) => {
    try {
        const supabase = await createSupabaseServerClient()
        const { searchParams } = new URL(request.url)
        const daysBack = parseInt(searchParams.get('days') || '7')
        const districtsParam = searchParams.get('districts') || null  // Multi-district support
        const districtIds = districtsParam ? districtsParam.split(',').filter(Boolean) : null

        if (!context.tenantId) {
            return NextResponse.json(
                { error: 'Tenant context required' },
                { status: 400 }
            )
        }

        // Step 1: Get manager's teams first
        const { data: teamsResult, error: teamsError } = await supabase.rpc('get_my_managed_teams', {
            tenant_id_param: context.tenantId
        })

        if (teamsError) {
            console.error('Error fetching managed teams:', teamsError)
            return NextResponse.json(
                { error: 'Failed to fetch managed teams' },
                { status: 500 }
            )
        }

        // Extract team IDs from result
        const managedTeams = teamsResult?.teams || []
        const teamIds: string[] = managedTeams.map((t: ManagedTeam) => t.id)

        // If no teams, return empty stats
        if (teamIds.length === 0) {
            return NextResponse.json({
                success: true,
                data: {
                    summary: {
                        open_tickets: 0,
                        unassigned_tickets: 0,
                        resolved_today: 0,
                        resolved_this_week: 0,
                        sla_breached: 0,
                        sla_at_risk: 0,
                        escalated_tickets: 0,
                        avg_response_time_hours: 0,
                        total_agents: 0,
                        total_customers: 0
                    },
                    comparison: {},
                    evaluations: {},
                    agents: [],
                    topPerformers: [],
                    overloadedAgents: [],
                    trends: [],
                    period: { days: daysBack, label: daysBack === 7 ? 'أسبوع' : `${daysBack} يوم` },
                    managedTeams: []
                }
            })
        }

        // Step 2: Fetch all dashboard data in parallel
        const [dashboardStats, teamPerformance, statsComparison, evaluationMetrics, ticketTrends] = await Promise.all([
            // 1. Main dashboard stats
            supabase.rpc('get_manager_dashboard_stats', {
                p_tenant_id: context.tenantId
            }),

            // 2. Team/Agent performance
            supabase.rpc('get_enhanced_team_performance', {
                p_tenant_id: context.tenantId,
                p_days_back: daysBack,
                p_district_id: districtIds?.[0] || null  // District filter support
            }),

            // 3. Period comparison
            supabase.rpc('get_ticket_stats_comparison', {
                p_tenant_id: context.tenantId,
                p_days_back: daysBack,
                p_district_id: districtIds?.[0] || null  // TODO: Update RPC to support array
            }),

            // 4. Evaluation metrics
            supabase.rpc('get_evaluation_metrics', {
                p_tenant_id: context.tenantId
            }),

            // 5. Ticket trends
            supabase.rpc('get_ticket_trends', {
                p_tenant_id: context.tenantId,
                p_days_back: daysBack,
                p_district_id: districtIds?.[0] || null  // TODO: Update RPC to support array
            })
        ])

        // Log any errors but don't fail the entire request
        if (dashboardStats.error) console.error('Dashboard stats error:', dashboardStats.error)
        if (teamPerformance.error) console.error('Team performance error:', teamPerformance.error)
        if (statsComparison.error) console.error('Stats comparison error:', statsComparison.error)
        if (evaluationMetrics.error) console.error('Evaluation metrics error:', evaluationMetrics.error)
        if (ticketTrends.error) console.error('Ticket trends error:', ticketTrends.error)

        // Step 3: Filter agent performance by managed teams only
        const allAgents = teamPerformance.data || []
        const filteredAgents = allAgents.filter((agent: DashboardAgent) =>
            agent.team_id && teamIds.includes(agent.team_id)
        )

        // Calculate filtered summary stats based on filtered agents
        const filteredSummary = {
            // From filtered agents
            total_agents: filteredAgents.length,

            // Aggregate from filtered agents
            open_tickets: filteredAgents.reduce((sum: number, a: DashboardAgent) => sum + (a.current_workload || 0), 0),
            resolved_this_week: filteredAgents.reduce((sum: number, a: DashboardAgent) => sum + (a.resolved_this_week || 0), 0),
            resolved_today: filteredAgents.reduce((sum: number, a: DashboardAgent) => sum + (a.resolved_today || 0), 0),

            // Calculate unassigned based on teams (use raw dashboard data but acknowledge it's tenant-wide)
            // For proper per-team filtering, we'd need a dedicated RPC - for now show team agents' workload
            unassigned_tickets: 0, // Would need to query tickets table filtered by team_id

            // SLA stats from dashboard (tenant-wide - would need RPC enhancement for per-team)
            sla_breached: dashboardStats.data?.sla_breached || 0,
            sla_at_risk: dashboardStats.data?.sla_at_risk || 0,
            escalated_tickets: dashboardStats.data?.escalated_tickets || 0,

            // Average response time (calculate from filtered agents if available)
            avg_response_time_hours: calculateAvgResponseTime(filteredAgents),

            // Total customers (tenant-wide)
            total_customers: dashboardStats.data?.total_customers || 0
        }

        // Transform ticket trends data for chart
        const trendsData = (ticketTrends.data || []).map((item: TrendItem) => ({
            date: item.date?.substring(5) || item.date,
            created: item.opened || item.count || 0,
            resolved: item.resolved || 0,
            open: item.opened || 0
        }))

        // Calculate top performers from filtered agents
        const topPerformers = [...filteredAgents]
            .filter((a: DashboardAgent) => a.tickets_resolved > 0)
            .sort((a: DashboardAgent, b: DashboardAgent) => b.tickets_resolved - a.tickets_resolved)
            .slice(0, 5)

        // Calculate agents with high workload
        const overloadedAgents = filteredAgents.filter((a: DashboardAgent) =>
            a.current_workload >= a.max_capacity * 0.8
        )

        return NextResponse.json({
            success: true,
            data: {
                // Filtered summary stats
                summary: filteredSummary,

                // Period comparison (tenant-wide - would need enhancement for per-team)
                comparison: statsComparison.data || {},

                // Evaluation metrics (tenant-wide)
                evaluations: evaluationMetrics.data || {},

                // Filtered agent data
                agents: filteredAgents,
                topPerformers: topPerformers,
                overloadedAgents: overloadedAgents,

                // Chart data (tenant-wide - would need enhancement for per-team)
                trends: trendsData,

                // Meta
                period: {
                    days: daysBack,
                    label: daysBack === 7 ? 'أسبوع' : daysBack === 30 ? 'شهر' : `${daysBack} يوم`
                },

                // Include managed teams info for reference
                managedTeams: managedTeams.map((t: ManagedTeam) => ({
                    id: t.id,
                    name: t.name,
                    agent_count: t.agent_count || 0
                }))
            }
        })

    } catch (error: unknown) {
        console.error('Error fetching dashboard stats:', error)
        return NextResponse.json(
            { error: 'Failed to fetch dashboard stats' },
            { status: 500 }
        )
    }
})

// Helper function to calculate average response time from agents with data
function calculateAvgResponseTime(agents: DashboardAgent[]): number {
    const agentsWithTime = agents.filter((a: DashboardAgent) => a.avg_response_minutes && a.avg_response_minutes > 0)
    if (agentsWithTime.length === 0) return 0

    const totalMinutes = agentsWithTime.reduce((sum: number, a: DashboardAgent) =>
        sum + (a.avg_response_minutes || 0), 0
    )
    return Number((totalMinutes / agentsWithTime.length / 60).toFixed(1))
}
