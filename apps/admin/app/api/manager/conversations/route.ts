import { NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase'
import { withManagerContext } from '@/lib/api/with-schema-context'

// =====================================================
// Manager Conversations API
// =====================================================
// GET /api/manager/conversations - List all active conversations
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
    const status = searchParams.get('status') // 'active', 'pending', 'resolved'
    const search = searchParams.get('search')
    const limit = Math.min(parseInt(searchParams.get('limit') || '50'), 100)

    // Get tickets as conversations (tickets with recent activity)
    const { data: tickets, error: ticketsError } = await supabase.rpc(
      'list_tickets',
      {
        p_tenant_id: context.tenantId,
        p_user_id: context.userId,
        p_user_role: 'support_manager',
        p_filters: {
          sortBy: 'updated_at',
          sortOrder: 'desc',
          ...(status && status !== 'all' && { status: mapConversationStatus(status) }),
          ...(search && { search })
        },
        p_pagination: { page: 1, limit }
      }
    )

    if (ticketsError) {
      console.error('Error fetching conversations:', ticketsError)
      return NextResponse.json(
        { error: 'Failed to fetch conversations' },
        { status: 500 }
      )
    }

    // Transform tickets to conversation format
    // Note: list_tickets returns flat fields (requester_name, requester_email) not nested objects
    const conversations = (tickets || []).map((ticket: { ticket_id?: string; id?: string; ticket_number?: string; subject?: string; title?: string; status: string; requester_id?: string; requester_name?: string; requester_email?: string; assignee_id?: string; assignee_name?: string; team_name?: string; description?: string; updated_at?: string; message_count?: number; priority_level?: number }) => ({
      id: ticket.ticket_id || ticket.id,
      ticket_id: ticket.ticket_id || ticket.id,
      ticket_number: ticket.ticket_number,
      subject: ticket.subject || ticket.title,
      status: mapTicketToConversationStatus(ticket.status),
      customer: {
        id: ticket.requester_id || '',
        name: ticket.requester_name || 'عميل',
        email: ticket.requester_email || '',
        avatar_url: null
      },
      assignee: ticket.assignee_id ? {
        id: ticket.assignee_id,
        name: ticket.assignee_name || 'غير معروف',
        team_name: ticket.team_name,
        avatar_url: null
      } : undefined,
      team_name: ticket.team_name || 'غير محدد',
      last_message: ticket.description?.substring(0, 100) || '',
      last_message_at: ticket.updated_at,
      message_count: ticket.message_count || 0,
      has_unread: false, // Would need notification system
      priority: mapPriorityLevel(ticket.priority_level)
    }))

    return NextResponse.json({
      data: conversations
    })

  } catch (error) {
    console.error('Manager conversations API error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
})

/**
 * Map conversation status to ticket status
 */
function mapConversationStatus(status: string): string {
  switch (status) {
    case 'active': return 'in_progress'
    case 'pending': return 'pending'
    case 'resolved': return 'resolved'
    default: return status
  }
}

/**
 * Map ticket status to conversation status
 */
function mapTicketToConversationStatus(status: string): 'active' | 'pending' | 'resolved' {
  switch (status) {
    case 'open':
    case 'in_progress':
      return 'active'
    case 'pending':
      return 'pending'
    case 'resolved':
    case 'closed':
      return 'resolved'
    default:
      return 'active'
  }
}

/**
 * Map priority level to priority name
 */
function mapPriorityLevel(level: number | undefined): 'low' | 'medium' | 'high' | 'critical' {
  if (!level) return 'medium'
  if (level >= 4) return 'critical'
  if (level >= 3) return 'high'
  if (level >= 2) return 'medium'
  return 'low'
}
