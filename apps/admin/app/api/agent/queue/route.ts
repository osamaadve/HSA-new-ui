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

    if (!context.tenantId) {
      return NextResponse.json(
        { error: 'Tenant context required' },
        { status: 400 }
      )
    }

    // Parse query parameters
    const { searchParams } = new URL(request.url)
    const limit = Math.min(parseInt(searchParams.get('limit') || '50'), 100)
    const teamId = searchParams.get('team_id') || null

    // Get queue tickets
    const { data: tickets, error: ticketsError } = await supabase.rpc(
      'get_queue_tickets',
      {
        p_tenant_id: context.tenantId,
        p_team_id: teamId,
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
