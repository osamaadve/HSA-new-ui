import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase'
import { withAgentContext } from '@/lib/api/with-schema-context'
import { createNotification, NotificationTemplates } from '@/lib/notifications'
import { logAuditEvent, AuditAction } from '@/lib/audit/audit-logger'

// =====================================================
// Agent Claim Ticket API
// =====================================================
// POST /api/agent/tickets/claim - Claim an unassigned ticket
// =====================================================

export const POST = withAgentContext(async (request, context) => {
  try {
    const supabase = await createSupabaseServerClient()

    if (!context.tenantId || !context.userId) {
      return NextResponse.json(
        { error: 'Tenant and user context required' },
        { status: 400 }
      )
    }

    const body = await request.json()
    const { ticket_id } = body

    if (!ticket_id) {
      return NextResponse.json(
        { error: 'ticket_id is required' },
        { status: 400 }
      )
    }

    // Claim the ticket using atomic database function
    const { data, error } = await supabase.rpc('claim_ticket', {
      p_tenant_id: context.tenantId,
      p_ticket_id: ticket_id,
      p_agent_id: context.userId
    })

    if (error) {
      console.error('Error claiming ticket:', error)
      return NextResponse.json(
        { error: 'Failed to claim ticket' },
        { status: 500 }
      )
    }

    // Check if claim was successful
    if (!data?.success) {
      return NextResponse.json(
        { error: data?.error || 'Failed to claim ticket' },
        { status: 409 } // Conflict - ticket already claimed
      )
    }

    // Send notification to the agent about the assignment
    if (data?.data) {
      try {
        await createNotification({
          tenantId: context.tenantId,
          userId: context.userId,
          ...NotificationTemplates.ticketAssigned(
            data.data.ticket_number || 'N/A',
            data.data.subject || 'Ticket'
          ),
          data: {
            ticket_id: ticket_id,
            ticket_number: data.data.ticket_number
          }
        })
      } catch (notificationError) {
        console.warn('Failed to send claim notification:', notificationError)
      }
    }

    void logAuditEvent({
      supabase,
      tenantId: context.tenantId,
      userId: context.userId,
      action: AuditAction.AGENT_TICKET_CLAIM,
      tableName: 'tickets',
      recordId: ticket_id,
      changes: { role: context.userRole, status: 'success', ticket_number: data.data?.ticket_number },
      request,
    })

    return NextResponse.json({
      data: data.data,
      message: data.message
    })

  } catch (error) {
    console.error('Claim ticket API error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
})
