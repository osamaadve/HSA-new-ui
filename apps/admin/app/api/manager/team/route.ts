import { NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase'
import { withManagerContext } from '@/lib/api/with-schema-context'

// =====================================================
// Manager Team API
// =====================================================
// GET /api/manager/team - Get team performance overview
// =====================================================

const DEFAULT_MAX_WORKLOAD = 10 // Default max tickets per agent

interface AgentPerformance {
  agent_id: string
  agent_name?: string
  email?: string
  avatar_url?: string
  role?: string
  team_id?: string
  team_name?: string
  district_id?: string
  district_name?: string
  tickets_handled?: number
  tickets_resolved?: number
  resolved_today?: number
  resolved_this_week?: number
  avg_response_minutes?: number
  avg_resolution_hours?: number
  current_workload?: number
  max_capacity?: number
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
    const daysBack = parseInt(searchParams.get('days') || '7')
    const districtsParam = searchParams.get('districts') || null  // Multi-district support
    const districtIds = districtsParam ? districtsParam.split(',').filter(Boolean) : null

    // Try to get enhanced team performance with team info, fallback to basic version
    let teamPerformance: AgentPerformance[] = []
    const { data: enhancedData, error: enhancedError } = await supabase.rpc(
      'get_enhanced_team_performance',
      {
        p_tenant_id: context.tenantId,
        p_days_back: daysBack,
        p_district_id: districtIds?.[0] || null  // District filter support
      }
    )
    
    if (!enhancedError && Array.isArray(enhancedData)) {
      teamPerformance = enhancedData
    } else {
      // Fallback to basic function
      const { data: basicData, error: basicError } = await supabase.rpc(
        'get_team_performance',
        {
          p_tenant_id: context.tenantId,
          p_days_back: daysBack
        }
      )
      if (basicError) {
        console.error('Error fetching team performance:', basicError)
        return NextResponse.json(
          { error: 'Failed to fetch team data' },
          { status: 500 }
        )
      }
      teamPerformance = basicData || []
    }

    const agents = teamPerformance

    // Calculate team totals
    const totals = {
      total_agents: agents.length,
      total_tickets_handled: agents.reduce((sum: number, a: AgentPerformance) => sum + (a.tickets_handled || 0), 0),
      total_tickets_resolved: agents.reduce((sum: number, a: AgentPerformance) => sum + (a.tickets_resolved || 0), 0),
      avg_response_time_minutes: agents.length > 0
        ? Math.round(agents.reduce((sum: number, a: AgentPerformance) => sum + (a.avg_response_minutes || 0), 0) / agents.length)
        : 0,
      total_current_workload: agents.reduce((sum: number, a: AgentPerformance) => sum + (a.current_workload || 0), 0)
    }

    return NextResponse.json({
      data: agents.map((agent: AgentPerformance) => {
        const currentLoad = agent.current_workload || 0
        const maxLoad = agent.max_capacity || DEFAULT_MAX_WORKLOAD
        const loadPercentage = (currentLoad / maxLoad) * 100

        return {
          id: agent.agent_id,
          name: agent.agent_name || 'غير معروف',
          email: agent.email || '',
          avatar_url: agent.avatar_url,
          role: agent.role || 'support_agent',
          team_id: agent.team_id || null,
          team_name: agent.team_name || 'الفريق العام',
          // NEW: District info from get_enhanced_team_performance
          district_id: agent.district_id || null,
          district_name: agent.district_name || null,
          status: getAgentStatus(loadPercentage),
          stats: {
            assigned: currentLoad,
            in_progress: currentLoad,
            resolved_today: agent.resolved_today || agent.tickets_resolved || 0,
            resolved_week: agent.resolved_this_week || agent.tickets_resolved || 0,
            avg_response_time: agent.avg_response_minutes 
              ? `${Math.round(agent.avg_response_minutes)}m` 
              : '0m',
            avg_resolution_time: agent.avg_resolution_hours 
              ? `${agent.avg_resolution_hours}h` 
              : '2h',
            csat_score: 4.5, // Placeholder - no CSAT system yet
            rating: 4.5, // Placeholder
            current_load: currentLoad,
            max_load: maxLoad
          }
        }
      }),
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

/**
 * Determine agent status based on workload percentage
 */
function getAgentStatus(loadPercentage: number): 'online' | 'busy' | 'break' | 'offline' {
  if (loadPercentage >= 90) return 'busy'
  if (loadPercentage >= 70) return 'online' // Heavy load but still available
  return 'online' // Default to online (real status needs presence system)
}
