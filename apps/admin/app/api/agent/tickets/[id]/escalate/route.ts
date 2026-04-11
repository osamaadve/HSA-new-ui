import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase'
import { withAgentContext } from '@/lib/api/with-schema-context'
import { z } from 'zod'
import { logAuditEvent, AuditAction } from '@/lib/audit/audit-logger'

// =====================================================
// Agent Escalate Ticket API
// =====================================================
// POST /api/agent/tickets/[id]/escalate - Escalate ticket to another team
// Uses PUBLIC wrapper RPC with tenant_id parameter
// =====================================================

const escalateSchema = z.object({
  target_team_id: z.string().uuid('Invalid target team ID'),
  reason: z.string().min(10, 'Reason must be at least 10 characters')
})

export const POST = withAgentContext(async (
  request: NextRequest,
  context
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

    // Parse and validate request body
    const body = await request.json().catch(() => ({}))
    const validation = escalateSchema.safeParse(body)

    if (!validation.success) {
      return NextResponse.json(
        { error: 'Validation failed', details: validation.error.flatten() },
        { status: 400 }
      )
    }

    const { target_team_id, reason } = validation.data

    // Try request_escalation first (handles manager approval flow)
    // Falls back to escalate_ticket if request_escalation doesn't exist
    let data, error

    try {
      // Try request_escalation with public wrapper (for manager approval flow)
      const result = await supabase.rpc('request_escalation', {
        tenant_id_param: context.tenantId,
        p_ticket_id: ticketId,
        p_target_team_id: target_team_id,
        p_reason: reason
      })
      data = result.data
      error = result.error
    } catch (rpcError) {
      // Ignore - will fallback below
    }

    // If request_escalation doesn't exist or failed, use escalate_ticket directly
    if (error || !data) {
      const fallbackResult = await supabase.rpc('escalate_ticket', {
        tenant_id_param: context.tenantId,
        p_ticket_id: ticketId,
        p_target_team_id: target_team_id,
        p_reason: reason
      })
      data = fallbackResult.data
      error = fallbackResult.error
    }

    if (error) {
      console.error('Error escalating ticket:', error)
      return NextResponse.json(
        { error: 'Failed to escalate ticket', details: error.message },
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

    // Check if this requires manager approval
    const requiresApproval = data?.requires_approval === true

    console.log('🚨 Ticket escalation:', {
      ticketId,
      agentId: context.userId,
      targetTeam: data?.to_team,
      reason,
      requiresApproval,
      requestId: data?.request_id
    })

    void logAuditEvent({
      supabase,
      tenantId: context.tenantId,
      userId: context.userId,
      action: AuditAction.AGENT_TICKET_ESCALATE,
      tableName: 'tickets',
      recordId: ticketId,
      changes: { role: context.userRole, status: 'success', target_team_id, reason, requires_approval: requiresApproval, to_team: data?.to_team },
      request,
    })

    return NextResponse.json({
      success: true,
      requires_approval: requiresApproval,
      message: data?.message || (requiresApproval
        ? 'تم إرسال طلب التصعيد للمدير للموافقة'
        : 'Ticket escalated successfully'),
      data: requiresApproval ? {
        request_id: data?.request_id
      } : {
        ticket_id: data?.ticket_id,
        escalation_number: data?.escalation_number,
        from_team: data?.from_team,
        to_team: data?.to_team,
        pending_extensions_cancelled: data?.pending_extensions_cancelled
      }
    })

  } catch (error) {
    console.error('Agent escalate API error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
})
