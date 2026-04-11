import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase'
import { withAgentContext, getRouteId } from '@/lib/api/with-schema-context'
import { createNotification, NotificationTemplates } from '@/lib/notifications'
import { logAuditEvent, AuditAction } from '@/lib/audit/audit-logger'

// =====================================================
// Agent Ticket Status API
// =====================================================
// PATCH /api/agent/tickets/[id]/status - Update ticket status
// =====================================================

export const PATCH = withAgentContext(async (request, context, routeParams) => {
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
    const { status } = body

    // Validate status
    const validStatuses = ['open', 'in_progress', 'pending', 'resolved', 'closed']
    if (!status || !validStatuses.includes(status)) {
      return NextResponse.json(
        { error: 'Invalid status. Must be one of: ' + validStatuses.join(', ') },
        { status: 400 }
      )
    }

    // Get ticket before update to compare status and get requester
    const { data: ticket, error: ticketError } = await supabase.rpc('get_ticket', {
      p_tenant_id: context.tenantId,
      p_ticket_id: ticketId,
      p_user_id: context.userId,
      p_user_role: context.userRole
    })

    if (ticketError || !ticket) {
      return NextResponse.json(
        { error: 'Ticket not found' },
        { status: 404 }
      )
    }

    const oldStatus = ticket.status

    // Update ticket status
    const { data, error } = await supabase.rpc('update_ticket', {
      p_tenant_id: context.tenantId,
      p_ticket_id: ticketId,
      p_updates: {
        status,
        ...(status === 'resolved' ? { resolved_at: new Date().toISOString() } : {})
      },
      p_user_id: context.userId
    })

    if (error) {
      console.error('Error updating ticket status:', error)
      return NextResponse.json(
        { error: 'Failed to update ticket status' },
        { status: 500 }
      )
    }

    // Send notifications about status change
    if (oldStatus !== status) {
      try {
        // Notify assignee (if not the one making the change)
        if (ticket.assignee?.id && ticket.assignee.id !== context.userId) {
          await createNotification({
            tenantId: context.tenantId,
            userId: ticket.assignee.id,
            ...NotificationTemplates.ticketStatusChanged(
              ticket.ticket_number || 'N/A',
              oldStatus,
              status
            ),
            data: {
              ticket_id: ticketId,
              old_status: oldStatus,
              new_status: status
            }
          })
        }

        // Notify customer if ticket is resolved or closed
        if ((status === 'resolved' || status === 'closed') && ticket.requester?.id) {
          await createNotification({
            tenantId: context.tenantId,
            userId: ticket.requester.id,
            type: 'ticket_updated',
            title: `تذكرة ${ticket.ticket_number} ${status === 'resolved' ? 'تم حلها' : 'مغلقة'}`,
            content: `تم ${status === 'resolved' ? 'حل' : 'إغلاق'} تذكرتك "${ticket.subject || 'Ticket'}"`,
            priority: 'medium',
            data: {
              ticket_id: ticketId,
              new_status: status
            }
          })
        }
      } catch (notificationError) {
        console.warn('Failed to send status change notifications:', notificationError)
      }
    }

    void logAuditEvent({
      supabase,
      tenantId: context.tenantId,
      userId: context.userId,
      action: AuditAction.AGENT_TICKET_STATUS_CHANGE,
      tableName: 'tickets',
      recordId: ticketId,
      changes: { role: context.userRole, status: 'success', before_status: oldStatus, after_status: status },
      request,
    })

    return NextResponse.json({
      data,
      message: 'تم تحديث حالة التذكرة بنجاح'
    })

  } catch (error) {
    console.error('Agent ticket status API error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
})
