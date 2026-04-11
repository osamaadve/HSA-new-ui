import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase'
import { withAgentContext, getRouteId } from '@/lib/api/with-schema-context'

// =====================================================
// Agent Ticket Detail API
// =====================================================
// GET /api/agent/tickets/[id] - Get ticket detail with messages
// =====================================================

export const GET = withAgentContext(async (request, context, routeParams) => {
  try {
    const supabase = await createSupabaseServerClient()
    const ticketId = getRouteId(routeParams)

    if (!context.tenantId || !context.userId) {
      return NextResponse.json(
        { error: 'Tenant and user context required' },
        { status: 400 }
      )
    }

    if (!ticketId) {
      return NextResponse.json(
        { error: 'Ticket ID is required' },
        { status: 400 }
      )
    }

    // Get ticket detail
    const { data: ticket, error: ticketError } = await supabase.rpc('get_ticket', {
      p_tenant_id: context.tenantId,
      p_ticket_id: ticketId,
      p_user_id: context.userId,
      p_user_role: context.userRole
    })

    if (ticketError) {
      console.error('Error fetching ticket:', ticketError)
      return NextResponse.json(
        { error: 'Failed to fetch ticket' },
        { status: 500 }
      )
    }

    if (!ticket) {
      return NextResponse.json(
        { error: 'Ticket not found' },
        { status: 404 }
      )
    }

    // Get messages (including internal notes for agents)
    const { data: messages, error: msgError } = await supabase.rpc('list_ticket_messages', {
      p_tenant_id: context.tenantId,
      p_ticket_id: ticketId,
      p_user_id: context.userId,
      p_user_role: context.userRole, // Agents see internal notes
      p_pagination: { page: 1, limit: 200 }
    })

    // Add computed fields to ticket
    const ticketData = {
      ...ticket,
      is_breached: ticket.sla_deadline ? new Date(ticket.sla_deadline) < new Date() : false,
    }

    return NextResponse.json({
      data: {
        ticket: ticketData,
        messages: messages || []
      }
    })

  } catch (error) {
    console.error('Agent ticket detail API error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
})
