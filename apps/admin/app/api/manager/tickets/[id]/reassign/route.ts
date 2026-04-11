import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase'
import { withManagerContext, getRouteId } from '@/lib/api/with-schema-context'
import { createNotification, NotificationTemplates } from '@/lib/notifications'
import { logAuditEvent, AuditAction } from '@/lib/audit/audit-logger'

// =====================================================
// Manager Ticket Force Reassign API
// =====================================================
// POST /api/manager/tickets/[id]/reassign
// =====================================================

export const POST = withManagerContext(async (request, context, routeParams) => {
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
    const { assignee_id, reason } = body

    if (!assignee_id) {
      return NextResponse.json(
        { error: 'assignee_id is required' },
        { status: 400 }
      )
    }

    // Get current ticket to capture old assignee for notification
    const { data: oldTicket } = await supabase.rpc('get_ticket', {
      p_tenant_id: context.tenantId,
      p_ticket_id: ticketId,
      p_user_id: context.userId,
      p_user_role: 'support_manager'
    })

    // Call the force_reassign function
    const { data, error } = await supabase.rpc('force_reassign', {
      p_tenant_id: context.tenantId,
      p_ticket_id: ticketId,
      p_new_assignee_id: assignee_id,
      p_reason: reason || 'إعادة إسناد فوري من قبل المدير',
      p_user_id: context.userId
    })

    if (error) {
      console.error('Error force reassigning:', error)
      return NextResponse.json(
        { error: 'Failed to reassign ticket' },
        { status: 500 }
      )
    }

    if (data && !data.success) {
      return NextResponse.json(
        { error: data.error || 'Failed to reassign ticket' },
        { status: 400 }
      )
    }

    // Send notification to the new assignee
    if (data?.ticket) {
      try {
        await createNotification({
          tenantId: context.tenantId,
          userId: assignee_id,
          ...NotificationTemplates.ticketAssigned(
            data.ticket.ticket_number || 'N/A',
            data.ticket.subject || 'Ticket'
          ),
          data: {
            ticket_id: ticketId,
            ticket_number: data.ticket.ticket_number
          }
        })

        // Notify old assignee that they've been unassigned (if different from new assignee)
        if (oldTicket?.assignee?.id && oldTicket.assignee.id !== assignee_id) {
          await createNotification({
            tenantId: context.tenantId,
            userId: oldTicket.assignee.id,
            ...NotificationTemplates.ticketUnassigned(
              data.ticket.ticket_number || 'N/A',
              data.ticket.subject || 'Ticket'
            ),
            data: {
              ticket_id: ticketId,
              new_assignee_id: assignee_id
            }
          })
        }
      } catch (notificationError) {
        console.warn('Failed to send reassignment notification:', notificationError)
      }
    }

    void logAuditEvent({
      supabase,
      tenantId: context.tenantId,
      userId: context.userId,
      action: AuditAction.MANAGER_TICKET_REASSIGN,
      tableName: 'tickets',
      recordId: ticketId,
      changes: { role: context.userRole, status: 'success', new_assignee_id: assignee_id, previous_assignee_id: oldTicket?.assignee?.id || null, reason },
      request,
    })

    return NextResponse.json({
      success: true,
      message: data?.message || 'تم إعادة إسناد التذكرة بنجاح',
      data: data?.ticket
    })

  } catch (error) {
    console.error('Force reassign API error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
})
