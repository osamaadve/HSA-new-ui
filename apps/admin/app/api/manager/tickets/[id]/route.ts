import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase'
import { withManagerContext, getRouteId } from '@/lib/api/with-schema-context'

// =====================================================
// Get Single Ticket API for Manager
// =====================================================
// GET /api/manager/tickets/[id] - Get ticket details with SLA data
// =====================================================

export const GET = withManagerContext(async (
  request: NextRequest,
  context,
  routeParams
) => {
  try {
    const supabase = await createSupabaseServerClient()

    // Get ticket ID from params (like agent route does)
    const ticketId = getRouteId(routeParams)

    // Fallback: extract from URL if not in params
    const finalTicketId = ticketId || (() => {
      const url = new URL(request.url)
      const pathParts = url.pathname.split('/')
      return pathParts[pathParts.length - 1]
    })()

    if (!context.tenantId || !finalTicketId) {
      return NextResponse.json(
        { error: 'Tenant context and ticket ID required' },
        { status: 400 }
      )
    }

    // Use the get_ticket RPC which has tenant schema context
    const { data: ticket, error } = await supabase.rpc('get_ticket', {
      p_tenant_id: context.tenantId,
      p_ticket_id: finalTicketId,
      p_user_id: context.userId,
      p_user_role: context.userRole
    })

    if (error) {
      console.error('Error getting ticket:', error)
      return NextResponse.json(
        { error: 'Failed to get ticket', details: error.message },
        { status: 500 }
      )
    }

    if (!ticket) {
      return NextResponse.json(
        { error: 'Ticket not found' },
        { status: 404 }
      )
    }

    // Fetch additional SLA fields directly from tickets table if not in RPC response
    // Since get_ticket RPC might not return all SLA fields
    let slaData = {
      response_due_at: ticket.response_due_at || null,
      resolution_due_at: ticket.resolution_due_at || null,
      first_response_at: ticket.first_response_at || null,
      sla_deadline: ticket.sla_deadline || null
    }

    // If SLA fields are missing, try to get them via list_tickets for this specific ticket
    if (!slaData.response_due_at && !slaData.resolution_due_at) {
      const { data: ticketsList } = await supabase.rpc('list_tickets', {
        p_tenant_id: context.tenantId,
        p_user_id: context.userId,
        p_user_role: context.userRole,
        p_filters: { ticket_id: finalTicketId },
        p_pagination: { page: 1, limit: 1, sort_by: 'created_at', sort_order: 'desc' }
      })

      if (ticketsList && ticketsList.length > 0) {
        const listTicket = ticketsList[0]
        slaData = {
          response_due_at: listTicket.response_due_at || slaData.response_due_at,
          resolution_due_at: listTicket.resolution_due_at || slaData.resolution_due_at,
          first_response_at: listTicket.first_response_at || slaData.first_response_at,
          sla_deadline: listTicket.sla_deadline || slaData.sla_deadline
        }
      }
    }

    // Normalize ticket data for frontend - handle both flat and nested structures
    const normalizedTicket = {
      id: ticket.id || ticket.ticket_id,
      ticket_number: ticket.ticket_number,
      subject: ticket.subject || ticket.title,
      description: ticket.description || '',
      status: ticket.status || ticket.ticket_status,
      source: ticket.source || 'web',
      tags: ticket.tags || [],

      // Priority - handle both nested and flat
      priority_id: ticket.priority?.id || ticket.priority_id,
      priority_name: ticket.priority?.name || ticket.priority_name,
      priority_level: ticket.priority?.level || ticket.priority_level,
      priority_color: ticket.priority?.color || ticket.priority_color,

      // Requester - ensure name is populated
      requester_id: ticket.requester?.id || ticket.requester_id,
      requester_name: ticket.requester?.full_name || ticket.requester?.name || ticket.requester_name || ticket.requester?.email || ticket.requester_email || 'عميل',
      requester_email: ticket.requester?.email || ticket.requester_email,

      // Assignee - ensure name is populated  
      assignee_id: ticket.assignee?.id || ticket.assignee_id || null,
      assignee_name: ticket.assignee?.full_name || ticket.assignee?.name || ticket.assignee_name || ticket.assignee?.email || ticket.assignee_email || null,
      assignee_email: ticket.assignee?.email || ticket.assignee_email || null,

      // Team
      team_id: ticket.team?.id || ticket.team_id || null,
      team_name: ticket.team?.name || ticket.team_name || null,

      // Category
      category_id: ticket.category?.id || ticket.category_id || null,
      category_name: ticket.category?.name || ticket.category_name || null,

      // SLA - use combined data from both sources
      sla_deadline: slaData.sla_deadline,
      response_due_at: slaData.response_due_at,
      resolution_due_at: slaData.resolution_due_at,
      first_response_at: slaData.first_response_at,

      // Escalation
      is_escalated: ticket.is_escalated || false,
      escalation_reason: ticket.escalation_reason || null,
      escalation_count: ticket.escalation_count || 0,

      // Manager Review
      needs_manager_review: ticket.needs_manager_review || false,
      manager_review_reason: ticket.manager_review_reason || null,

      // NEW: Civil Services fields
      district_id: ticket.district_id || null,
      district_name: ticket.district?.name_ar || ticket.district_name || null,
      service_catalog_id: ticket.service_catalog_id || null,
      service_name: ticket.service?.service_name_ar || ticket.service_name || null,

      // NEW: AI/Social platform linkage
      chat_session_id: ticket.chat_session_id || null,
      whatsapp_contact_id: ticket.whatsapp_contact_id || null,
      messenger_contact_id: ticket.messenger_contact_id || null,
      instagram_contact_id: ticket.instagram_contact_id || null,
      telegram_contact_id: ticket.telegram_contact_id || null,
      tiktok_contact_id: ticket.tiktok_contact_id || null,
      metadata: ticket.metadata || null,

      // Lifecycle dates
      created_at: ticket.created_at,
      updated_at: ticket.updated_at,
      resolved_at: ticket.resolved_at || null,
      closed_at: ticket.closed_at || null,
    }

    return NextResponse.json({
      success: true,
      data: normalizedTicket
    })

  } catch (error) {
    console.error('Get ticket API error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
})
