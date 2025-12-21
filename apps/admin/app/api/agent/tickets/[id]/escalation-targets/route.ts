import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase'
import { withAgentContext } from '@/lib/api/with-schema-context'

// =====================================================
// Get Escalation Targets API
// =====================================================
// GET /api/agent/tickets/[id]/escalation-targets - Get allowed escalation targets for a ticket
// =====================================================

export const GET = withAgentContext(async (
  request: NextRequest,
  context: any
) => {
  try {
    const supabase = await createSupabaseServerClient()

    // Extract ticket ID from URL
    const url = new URL(request.url)
    const pathParts = url.pathname.split('/')
    // URL is /api/agent/tickets/[id]/escalation-targets
    const ticketId = pathParts[pathParts.length - 2]

    if (!context.tenantId || !ticketId) {
      return NextResponse.json(
        { error: 'Tenant context and ticket ID required' },
        { status: 400 }
      )
    }

    // First, get the ticket's current team_id
    const { data: ticket, error: ticketError } = await supabase
      .from('tickets')
      .select('id, team_id')
      .eq('id', ticketId)
      .single()

    if (ticketError || !ticket) {
      return NextResponse.json(
        { error: 'Ticket not found' },
        { status: 404 }
      )
    }

    if (!ticket.team_id) {
      return NextResponse.json(
        { error: 'Ticket has no team assigned' },
        { status: 400 }
      )
    }

    // Call the get_escalation_targets RPC function
    const { data, error } = await supabase.rpc('get_escalation_targets', {
      p_source_team_id: ticket.team_id
    })

    if (error) {
      console.error('Error getting escalation targets:', error)
      return NextResponse.json(
        { error: 'Failed to get escalation targets', details: error.message },
        { status: 500 }
      )
    }

    // Check if request was successful
    if (data && !data.success) {
      return NextResponse.json({
        success: true,
        targets: [],
        can_escalate: false,
        reason: data.reason || 'No escalation targets available'
      })
    }

    return NextResponse.json({
      success: true,
      targets: data?.targets || [],
      can_escalate: data?.can_escalate || false,
      source_team_id: ticket.team_id
    })

  } catch (error) {
    console.error('Get escalation targets API error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
})
