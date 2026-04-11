import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase'
import { withAuthenticatedContext, getRouteId } from '@/lib/api/with-schema-context'
import { logAuditEvent, AuditAction } from '@/lib/audit/audit-logger'

// =====================================================
// Customer Reopen Ticket API
// =====================================================
// POST /api/customer/tickets/[id]/reopen
// Allows customers to reopen a resolved (not closed) ticket
// =====================================================

export const POST = withAuthenticatedContext(async (request, context, routeParams) => {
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

    // Must be a customer
    if (context.userRole !== 'customer') {
      return NextResponse.json(
        { error: 'This endpoint is for customers only' },
        { status: 403 }
      )
    }

    // Get the ticket to verify ownership and status
    const { data: ticket, error: ticketError } = await supabase.rpc('get_ticket', {
      p_tenant_id: context.tenantId,
      p_ticket_id: ticketId,
      p_user_id: context.userId,
      p_user_role: 'customer'
    })

    if (ticketError || !ticket) {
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

    // Only allow reopening resolved tickets (not closed)
    if (ticket.status !== 'resolved') {
      return NextResponse.json(
        {
          error: ticket.status === 'closed'
            ? 'لا يمكن إعادة فتح تذكرة مغلقة. يرجى إنشاء تذكرة جديدة.'
            : 'يمكن إعادة فتح التذاكر المحلولة فقط'
        },
        { status: 400 }
      )
    }

    // Parse optional reason from body
    const body = await request.json().catch(() => ({}))
    const reason = body.reason || 'العميل يشير إلى أن المشكلة لم تُحل'

    // Update ticket status to in_progress (or back to open if no assignee)
    const { data, error } = await supabase.rpc('update_ticket', {
      p_tenant_id: context.tenantId,
      p_ticket_id: ticketId,
      p_updates: {
        status: ticket.assignee?.id ? 'in_progress' : 'open',
        resolved_at: null  // Clear resolved timestamp
      },
      p_user_id: context.userId
    })

    if (error) {
      console.error('Error reopening ticket:', error)
      return NextResponse.json(
        { error: 'Failed to reopen ticket' },
        { status: 500 }
      )
    }

    // Add a system message about the reopen
    await supabase.rpc('create_ticket_message', {
      p_tenant_id: context.tenantId,
      p_ticket_id: ticketId,
      p_message_data: {
        content: `📌 تم إعادة فتح التذكرة من قبل العميل: ${reason}`,
        message_type: 'system',
        is_internal: false,
        sender_id: context.userId
      },
      p_user_id: context.userId
    })

    void logAuditEvent({
      supabase,
      tenantId: context.tenantId,
      userId: context.userId,
      action: AuditAction.CUSTOMER_TICKET_REOPEN,
      tableName: 'tickets',
      recordId: ticketId,
      changes: { role: 'customer', status: 'success', reason, previous_status: ticket.status },
      request,
    })

    return NextResponse.json({
      success: true,
      message: 'تم إعادة فتح التذكرة بنجاح',
      data
    })

  } catch (error) {
    console.error('Customer reopen API error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
})
