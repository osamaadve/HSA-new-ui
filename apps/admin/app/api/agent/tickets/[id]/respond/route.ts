import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase'
import { withAgentContext, getRouteId } from '@/lib/api/with-schema-context'
import { createNotification, NotificationTemplates } from '@/lib/notifications'
import { logAuditEvent, AuditAction } from '@/lib/audit/audit-logger'

// =====================================================
// Agent Respond to Ticket API
// =====================================================
// POST /api/agent/tickets/[id]/respond - Add response/note
// =====================================================

export const POST = withAgentContext(async (request, context, routeParams) => {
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

    const body = await request.json()
    const {
      content,
      is_internal = false,
      update_status,
      attachments = []
    } = body

    if (!content || content.trim().length === 0) {
      return NextResponse.json(
        { error: 'Message content is required' },
        { status: 400 }
      )
    }

    // Verify agent has access to this ticket (assigned or manager)
    const { data: ticket, error: ticketError } = await supabase.rpc('get_ticket', {
      p_tenant_id: context.tenantId,
      p_ticket_id: ticketId,
      p_user_id: context.userId,
      p_user_role: context.userRole
    })

    if (ticketError || !ticket) {
      return NextResponse.json(
        { error: 'Ticket not found or access denied' },
        { status: 404 }
      )
    }

    // Check if ticket is closed
    if (ticket.status === 'closed') {
      return NextResponse.json(
        { error: 'Cannot respond to a closed ticket' },
        { status: 400 }
      )
    }

    // Add the message
    const { data: message, error: msgError } = await supabase.rpc('create_ticket_message', {
      p_tenant_id: context.tenantId,
      p_ticket_id: ticketId,
      p_message_data: {
        content: content.trim(),
        message_type: is_internal ? 'note' : 'reply',
        is_internal: is_internal,
        sender_id: context.userId
      },
      p_user_id: context.userId
    })

    if (msgError) {
      console.error('Error creating message:', msgError)
      return NextResponse.json(
        { error: 'Failed to send response' },
        { status: 500 }
      )
    }

    // Update ticket status if requested
    if (update_status && ['in_progress', 'pending', 'resolved'].includes(update_status)) {
      const { error: updateError } = await supabase.rpc('update_ticket', {
        p_tenant_id: context.tenantId,
        p_ticket_id: ticketId,
        p_updates: { status: update_status },
        p_user_id: context.userId
      })

      if (updateError) {
        console.error('Error updating ticket status:', updateError)
        // Don't fail the whole request, message was sent
      }
    }

    // If this is a public reply and ticket has no first_response_at, set it
    if (!is_internal && !ticket.first_response_at) {
      await supabase.rpc('update_ticket', {
        p_tenant_id: context.tenantId,
        p_ticket_id: ticketId,
        p_updates: { first_response_at: new Date().toISOString() },
        p_user_id: context.userId
      })
    }

    // Send notification to customer for public replies (not internal notes)
    if (!is_internal && ticket.requester?.id && ticket.requester.id !== context.userId) {
      try {
        await createNotification({
          tenantId: context.tenantId,
          userId: ticket.requester.id,
          ...NotificationTemplates.messageReceived(
            ticket.ticket_number || 'N/A',
            'الدعم الفني'
          ),
          data: {
            ticket_id: ticketId,
            message_id: message?.id
          }
        })
      } catch (notificationError) {
        console.warn('Failed to send message notification:', notificationError)
      }
    }

    void logAuditEvent({
      supabase,
      tenantId: context.tenantId,
      userId: context.userId,
      action: AuditAction.AGENT_TICKET_RESPOND,
      tableName: 'ticket_messages',
      recordId: message?.id,
      changes: { role: context.userRole, status: 'success', ticket_id: ticketId, is_internal, update_status: update_status || null },
      request,
    })

    return NextResponse.json({
      data: message,
      message: is_internal ? 'تم إضافة الملاحظة الداخلية' : 'تم إرسال الرد بنجاح'
    }, { status: 201 })

  } catch (error) {
    console.error('Agent respond API error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
})
