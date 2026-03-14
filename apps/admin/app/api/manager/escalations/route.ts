import { NextResponse } from 'next/server'
import { SupabaseClient } from '@supabase/supabase-js'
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

    // Parse query parameters
    const { searchParams } = new URL(request.url)
    const status = searchParams.get('status')
    const type = searchParams.get('type')

    // Try enhanced function first, fallback to list_tickets
    let escalations: Record<string, unknown>[] = []

    try {
      const { data, error } = await supabase.rpc('list_escalated_tickets', {
        p_tenant_id: context.tenantId,
        p_filters: {
          ...(status && status !== 'all' && { status }),
          ...(type && type !== 'all' && { type })
        }
      })

      if (!error && data) {
        escalations = data
      } else {
        // Fallback to list_tickets with manual filter
        escalations = await fallbackToListTickets(supabase, context)
      }
    } catch {
      // Fallback if function doesn't exist yet
      escalations = await fallbackToListTickets(supabase, context)
    }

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

/**
 * Fallback to list_tickets if list_escalated_tickets doesn't exist
 */
interface FallbackContext {
  tenantId: string
  userId?: string
}

interface EscalationTicket {
  id?: string
  ticket_id?: string
  ticket_number?: string
  subject?: string
  description?: string
  status?: string
  source?: string
  is_escalated?: boolean
  escalation_count?: number
  sla_deadline?: string
  response_due_at?: string
  resolution_due_at?: string
  chat_session_id?: string
  priority_name?: string
  priority_level?: number
  priority_color?: string
  category_name?: string
  assignee_id?: string
  assignee_name?: string
  requester_id?: string
  requester_name?: string
  requester_email?: string
  created_at?: string
  updated_at?: string
  escalated_at?: string
}

async function fallbackToListTickets(supabase: SupabaseClient, context: FallbackContext) {
  const { data, error } = await supabase.rpc('list_tickets', {
    p_tenant_id: context.tenantId,
    p_user_id: context.userId,
    p_user_role: 'support_manager',
    p_filters: {
      sortBy: 'updated_at',
      sortOrder: 'desc'
    },
    p_pagination: { page: 1, limit: 100 }
  })

  if (error) {
    console.error('Error in fallback list_tickets:', error)
    return []
  }

  // Transform list_tickets flat fields to expected format
  const tickets = Array.isArray(data) ? data : []

  return tickets
    .filter((t: EscalationTicket) => t.is_escalated === true ||
      (t.sla_deadline && new Date(t.sla_deadline) < new Date()))
    .map((t: EscalationTicket) => {
      const slaDeadline = t.sla_deadline ? new Date(t.sla_deadline) : null
      const now = new Date()
      const hoursRemaining = slaDeadline
        ? (slaDeadline.getTime() - now.getTime()) / (1000 * 60 * 60)
        : null

      return {
        id: t.ticket_id || t.id,
        ticket_id: t.ticket_id || t.id,
        ticket_number: t.ticket_number,
        subject: t.subject,
        description: t.description,
        status: t.status,
        source: t.source,
        type: slaDeadline && slaDeadline < now ? 'sla_breach' : 'auto',
        reason: slaDeadline && slaDeadline < now
          ? 'خرق SLA - تجاوز الموعد النهائي'
          : 'تصعيد تلقائي',
        is_escalated: t.is_escalated,
        escalation_count: t.escalation_count || 0,
        sla_deadline: t.sla_deadline,
        sla_hours_remaining: hoursRemaining ? Math.round(hoursRemaining * 10) / 10 : null,
        response_due_at: t.response_due_at,
        resolution_due_at: t.resolution_due_at,
        chat_session_id: t.chat_session_id,
        priority_name: t.priority_name,
        priority_level: t.priority_level,
        priority_color: t.priority_color,
        category_name: t.category_name,
        assignee_id: t.assignee_id,
        assignee_name: t.assignee_name,
        requester_id: t.requester_id,
        requester_name: t.requester_name,
        requester_email: t.requester_email,
        created_at: t.created_at,
        updated_at: t.updated_at,
        escalated_at: t.escalated_at || t.updated_at
      }
    })
}
