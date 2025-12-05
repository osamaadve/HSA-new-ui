import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase'
import { withManagerContext } from '@/lib/api/with-schema-context'

// =====================================================
// Manager Escalations API
// =====================================================
// GET /api/manager/escalations - Get escalated tickets
// =====================================================

export const GET = withManagerContext(async (request, context) => {
  try {
    const supabase = await createSupabaseServerClient()

    if (!context.tenantId) {
      return NextResponse.json(
        { error: 'Tenant context required' },
        { status: 400 }
      )
    }

    // Get escalated tickets using existing list_tickets function
    const { data, error } = await supabase.rpc('list_tickets', {
      p_tenant_id: context.tenantId,
      p_user_id: context.userId,
      p_user_role: 'support_manager',
      p_filters: {
        // Filter for escalated tickets
        sortBy: 'updated_at',
        sortOrder: 'desc'
      },
      p_pagination: { page: 1, limit: 100 }
    })

    if (error) {
      console.error('Error fetching escalations:', error)
      return NextResponse.json(
        { error: 'Failed to fetch escalations' },
        { status: 500 }
      )
    }

    // Filter for escalated tickets (is_escalated = true) and transform
    const tickets = Array.isArray(data) ? data : []
    const escalations = tickets
      .filter((t: any) => t.is_escalated === true)
      .map((t: any) => ({
        id: t.id,
        ticket_id: t.id,
        ticket_number: t.ticket_number,
        subject: t.subject,
        reason: t.escalation_reason || 'SLA breach',
        escalated_at: t.escalated_at || t.updated_at,
        escalated_by: {
          name: t.assignee?.name || 'System'
        },
        priority: t.priority,
        status: t.status
      }))

    return NextResponse.json({
      data: escalations
    })

  } catch (error) {
    console.error('Manager escalations API error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
})
