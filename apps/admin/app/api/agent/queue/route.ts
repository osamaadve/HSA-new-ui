import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase'
import { withAgentContext } from '@/lib/api/with-schema-context'

// =====================================================
// Agent Queue API
// =====================================================
// GET /api/agent/queue - Get unassigned tickets queue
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

    // Parse query parameters
    const { searchParams } = new URL(request.url)
    const limit = Math.min(parseInt(searchParams.get('limit') || '50'), 100)
    let teamId = searchParams.get('team_id') || null
    const districtId = searchParams.get('district_id') || null  // NEW: district filter
    const showAll = searchParams.get('show_all') === 'true' // Allow override to see all

    // If no team_id provided and not requesting all, get agent's team automatically
    if (!teamId && !showAll) {
      const { data: agent } = await supabase.rpc('get_user_by_id', {
        p_tenant_id: context.tenantId,
        p_user_id: context.userId
      })
      
      if (agent?.team_id) {
        teamId = agent.team_id
        console.log(`📋 Agent queue filtered by team: ${agent.team_id}`)
      }
    }

    // Get queue tickets
    const { data: tickets, error: ticketsError } = await supabase.rpc(
      'get_queue_tickets',
      {
        p_tenant_id: context.tenantId,
        p_team_id: teamId,
        p_district_id: districtId,  // NEW: district filter
        p_limit: limit
      }
    )

    if (ticketsError) {
      console.error('Error fetching queue tickets:', ticketsError)
      return NextResponse.json(
        { error: 'Failed to fetch queue' },
        { status: 500 }
      )
    }

    // Get queue stats
    const { data: stats, error: statsError } = await supabase.rpc(
      'get_queue_stats',
      {
        p_tenant_id: context.tenantId,
        p_team_id: teamId
      }
    )

    return NextResponse.json({
      data: {
        tickets: tickets || [],
        stats: stats || {
          total_unassigned: 0,
          urgent_count: 0,
          avg_wait_time_minutes: 0,
          oldest_ticket_minutes: 0
        }
      }
    })

  } catch (error) {
    console.error('Agent queue API error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
})
