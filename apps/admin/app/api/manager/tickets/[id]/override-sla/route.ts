import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase'
import { withManagerContext, getRouteId } from '@/lib/api/with-schema-context'
import { logAuditEvent, AuditAction } from '@/lib/audit/audit-logger'

// =====================================================
// Manager Ticket SLA Override API
// =====================================================
// POST /api/manager/tickets/[id]/override-sla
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
    const { new_deadline, reason } = body

    if (!new_deadline) {
      return NextResponse.json(
        { error: 'new_deadline is required' },
        { status: 400 }
      )
    }

    // Call the override_sla function
    const { data, error } = await supabase.rpc('override_sla', {
      p_tenant_id: context.tenantId,
      p_ticket_id: ticketId,
      p_new_deadline: new_deadline,
      p_reason: reason || 'تجاوز SLA من قبل المدير',
      p_user_id: context.userId
    })

    if (error) {
      console.error('Error overriding SLA:', error)
      return NextResponse.json(
        { error: 'Failed to override SLA' },
        { status: 500 }
      )
    }

    if (data && !data.success) {
      return NextResponse.json(
        { error: data.error || 'Failed to override SLA' },
        { status: 400 }
      )
    }

    void logAuditEvent({
      supabase,
      tenantId: context.tenantId,
      userId: context.userId,
      action: AuditAction.MANAGER_SLA_OVERRIDE,
      tableName: 'tickets',
      recordId: ticketId,
      changes: { role: context.userRole, status: 'success', new_deadline, reason },
      request,
    })

    return NextResponse.json({
      success: true,
      message: data?.message || 'تم تعديل الموعد النهائي لـ SLA بنجاح',
      data: data?.ticket
    })

  } catch (error) {
    console.error('Override SLA API error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
})
