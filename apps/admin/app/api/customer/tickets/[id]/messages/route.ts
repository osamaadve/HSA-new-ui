import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase'
import { withAuthenticatedContext } from '@/lib/api/with-schema-context'
import { createNotification, NotificationTemplates } from '@/lib/notifications'

// =====================================================
// Customer Ticket Messages API
// =====================================================
// GET /api/customer/tickets/[id]/messages - Get messages
// POST /api/customer/tickets/[id]/messages - Add message
// =====================================================

// GET - List messages for a ticket
export const GET = withAuthenticatedContext(async (request, context, params) => {
  try {
    const supabase = await createSupabaseServerClient()
    const ticketId = params?.params?.id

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

    // First verify customer owns this ticket
    const { data: ticket, error: ticketError } = await supabase.rpc('get_ticket', {
      p_tenant_id: context.tenantId,
      p_ticket_id: ticketId,
      p_user_id: context.userId,
      p_user_role: 'customer'
    })

    if (ticketError || !ticket || ticket.requester?.id !== context.userId) {
      return NextResponse.json(
        { error: 'Ticket not found or access denied' },
        { status: 404 }
      )
    }

    // Get messages (only public ones for customers)
    const { data: messages, error } = await supabase.rpc('list_ticket_messages', {
      p_tenant_id: context.tenantId,
      p_ticket_id: ticketId,
      p_user_id: context.userId,
      p_user_role: 'customer', // This should filter out internal notes
      p_pagination: { page: 1, limit: 100 }
    })

    if (error) {
      console.error('Error fetching messages:', error)
      return NextResponse.json(
        { error: 'Failed to fetch messages' },
        { status: 500 }
      )
    }

    return NextResponse.json({ 
      data: messages || [],
      ticket: {
        id: ticket.id,
        ticket_number: ticket.ticket_number,
        subject: ticket.subject,
        status: ticket.status
      }
    })

  } catch (error) {
    console.error('Customer messages API error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
})

// POST - Add a reply to the ticket
export const POST = withAuthenticatedContext(async (request, context, params) => {
  try {
    const supabase = await createSupabaseServerClient()
    const ticketId = params?.params?.id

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

    // Customers can only reply to their own tickets
    if (context.userRole !== 'customer') {
      return NextResponse.json(
        { error: 'This endpoint is for customers only' },
        { status: 403 }
      )
    }

    const body = await request.json()
    const { content } = body

    if (!content || content.trim().length === 0) {
      return NextResponse.json(
        { error: 'Message content is required' },
        { status: 400 }
      )
    }

    // First verify customer owns this ticket
    const { data: ticket, error: ticketError } = await supabase.rpc('get_ticket', {
      p_tenant_id: context.tenantId,
      p_ticket_id: ticketId,
      p_user_id: context.userId,
      p_user_role: 'customer'
    })

    if (ticketError || !ticket || ticket.requester?.id !== context.userId) {
      return NextResponse.json(
        { error: 'Ticket not found or access denied' },
        { status: 404 }
      )
    }

    // Check if ticket is closed
    if (ticket.status === 'closed') {
      return NextResponse.json(
        { error: 'Cannot reply to a closed ticket' },
        { status: 400 }
      )
    }

    // Add the message
    const { data, error } = await supabase.rpc('create_ticket_message', {
      p_tenant_id: context.tenantId,
      p_ticket_id: ticketId,
      p_message_data: {
        content: content.trim(),
        message_type: 'reply',
        is_internal: false, // Customer messages are never internal
        sender_id: context.userId
      },
      p_user_id: context.userId
    })

    if (error) {
      console.error('Error creating message:', error)
      return NextResponse.json(
        { error: 'Failed to send message' },
        { status: 500 }
      )
    }

    // Send notification to assigned agent about customer reply
    if (ticket.assignee?.id) {
      try {
        // Get customer name for notification
        const { data: customer } = await supabase
          .schema('template')
          .from('users')
          .select('full_name')
          .eq('id', context.userId)
          .single()

        await createNotification({
          userId: ticket.assignee.id,
          ...NotificationTemplates.messageReceived(
            ticket.ticket_number || 'N/A',
            customer?.full_name || 'العميل'
          ),
          data: {
            ticket_id: ticketId,
            message_id: data?.id
          }
        })
      } catch (notificationError) {
        console.warn('Failed to send customer reply notification:', notificationError)
      }
    }

    return NextResponse.json(
      { 
        data, 
        message: 'تم إرسال الرد بنجاح' 
      },
      { status: 201 }
    )

  } catch (error) {
    console.error('Create message API error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
})
