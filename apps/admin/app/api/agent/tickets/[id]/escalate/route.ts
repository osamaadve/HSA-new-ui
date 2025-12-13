import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase'
import { withAgentContext } from '@/lib/api/with-schema-context'
import { createNotification, NotificationTemplates } from '@/lib/notifications'

// =====================================================
// Agent Escalate Ticket API
// =====================================================
// POST /api/agent/tickets/[id]/escalate - Escalate ticket to manager
// =====================================================

export const POST = withAgentContext(async (
  request: NextRequest,
  context: any
) => {
  try {
    const supabase = await createSupabaseServerClient()

    // Extract ticket ID from URL
    const url = new URL(request.url)
    const pathParts = url.pathname.split('/')
    // URL is /api/agent/tickets/[id]/escalate
    const ticketId = pathParts[pathParts.length - 2]

    if (!context.tenantId || !ticketId) {
      return NextResponse.json(
        { error: 'Tenant context and ticket ID required' },
        { status: 400 }
      )
    }

    // Parse request body
    const body = await request.json().catch(() => ({}))
    const reason = body.reason || 'تصعيد يدوي من الوكيل'
    const escalationType = body.type || 'manual'

    // Call escalate_ticket function
    const { data, error } = await supabase.rpc('escalate_ticket', {
      p_tenant_id: context.tenantId,
      p_ticket_id: ticketId,
      p_reason: reason,
      p_escalation_type: escalationType
    })

    if (error) {
      console.error('Error escalating ticket:', error)
      return NextResponse.json(
        { error: 'Failed to escalate ticket' },
        { status: 500 }
      )
    }

    // Check if escalation was successful
    if (data && !data.success) {
      return NextResponse.json(
        { error: data.error || 'Failed to escalate ticket' },
        { status: 400 }
      )
    }

    console.log('🚨 Ticket escalated:', {
      ticketId,
      agentId: context.userId,
      reason
    })

    // Send notification to managers about escalation
    if (data?.ticket) {
      try {
        // Get managers for notification (using RPC to get team managers)
        const { data: managers } = await supabase.rpc(
          'get_managers_for_notification',
          { p_tenant_id: context.tenantId }
        )

        // Notify each manager about the escalation
        if (managers && managers.length > 0) {
          for (const manager of managers) {
            await createNotification({
              tenantId: context.tenantId,
              userId: manager.id,
              type: 'escalated' as any,
              title: `تصعيد تذكرة: ${data.ticket.ticket_number || ticketId}`,
              content: `تم تصعيد تذكرة: ${reason}`,
              priority: 'high',
              data: {
                ticket_id: ticketId,
                ticket_number: data.ticket.ticket_number,
                escalation_reason: reason,
                escalation_type: escalationType
              }
            })
          }
        }

        // Notify customer about escalation (so they know their issue is being prioritized)
        if (data.ticket.requester?.id) {
          await createNotification({
            tenantId: context.tenantId,
            userId: data.ticket.requester.id,
            ...NotificationTemplates.escalationNotice(
              data.ticket.ticket_number || 'N/A'
            ),
            data: {
              ticket_id: ticketId,
              ticket_number: data.ticket.ticket_number
            }
          })
        }
      } catch (notificationError) {
        console.warn('Failed to send escalation notification:', notificationError)
        // Don't fail the request if notification fails
      }
    }

    return NextResponse.json({
      success: true,
      message: 'تم تصعيد التذكرة بنجاح',
      data: data?.ticket
    })

  } catch (error) {
    console.error('Agent escalate API error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
})
