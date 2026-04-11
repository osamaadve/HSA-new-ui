import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase'
import { withAuthenticatedContext, getRouteId } from '@/lib/api/with-schema-context'

// =====================================================
// Customer Ticket Detail API
// =====================================================
// GET /api/customer/tickets/[id] - Get ticket detail
// =====================================================

export const GET = withAuthenticatedContext(async (request, context, routeParams) => {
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

    // Customers can only see their own tickets
    if (context.userRole !== 'customer') {
      return NextResponse.json(
        { error: 'This endpoint is for customers only' },
        { status: 403 }
      )
    }

    // Get ticket detail using existing function
    const { data: ticket, error } = await supabase.rpc('get_ticket', {
      p_tenant_id: context.tenantId,
      p_ticket_id: ticketId,
      p_user_id: context.userId,
      p_user_role: 'customer'
    })

    if (error) {
      console.error('Error fetching ticket:', error)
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

    // Verify customer owns this ticket
    if (ticket.requester?.id !== context.userId) {
      return NextResponse.json(
        { error: 'Access denied' },
        { status: 403 }
      )
    }

    // Get messages (customers only see non-internal messages)
    const { data: messages, error: msgError } = await supabase.rpc('list_ticket_messages', {
      p_tenant_id: context.tenantId,
      p_ticket_id: ticketId,
      p_user_id: context.userId,
      p_user_role: 'customer',
      p_pagination: { page: 1, limit: 200 }
    })

    if (msgError) {
      console.error('Error fetching messages:', msgError)
      // Don't fail the whole request, just return empty messages
    }

    return NextResponse.json({ 
      data: {
        ...ticket,
        messages: messages || []
      }
    })

  } catch (error) {
    console.error('Customer ticket detail API error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
})
