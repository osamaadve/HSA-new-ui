import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase'
import { 
  withAuthenticatedContext,
  withSystemAdminContext 
} from '@/lib/api/with-schema-context'

// =====================================================
// TODO: FUTURE DATABASE FUNCTION MIGRATION
// =====================================================
// These routes currently use direct .from() queries.
// When tickets table is implemented, migrate to database functions:
//
// - GET    -> get_ticket_by_id(tenant_id, ticket_id, user_id, user_role)
// - PATCH  -> update_ticket(tenant_id, ticket_id, updates, user_id)
// - DELETE -> delete_ticket(tenant_id, ticket_id, user_id)
//
// Benefits: Audit logging, SLA tracking, validation
// Reference: /api/admin/tenants/[id] for implementation pattern
// =====================================================

// GET /api/tickets/[id] - Get ticket by ID
export const GET = withAuthenticatedContext(async (request, context, params) => {
  try {
    const supabase = createSupabaseServerClient()
    const ticketId = params.params.id

    // Get ticket with related data
    let query = supabase
      .from('tickets')
      .select(`
        id, ticket_number, title, description, status, source, tags, metadata,
        created_at, updated_at, assigned_at, first_response_at, resolved_at, 
        closed_at, sla_deadline,
        priority:ticket_priorities(id, name, level, color, sla_hours),
        category:ticket_categories(id, name, description, color, parent_id),
        assignee:users!tickets_assignee_id_fkey(id, name, email, avatar_url, role, team_id),
        customer:users!tickets_customer_id_fkey(id, name, email, avatar_url, phone, settings),
        team:teams(id, name, description, settings)
      `)
      .eq('id', ticketId)

    // Apply role-based access control
    if (context.userRole === 'customer') {
      query = query.eq('customer_id', context.userId)
    } else if (context.userRole === 'support_agent') {
      query = query.or(`assignee_id.eq.${context.userId},team_id.in.(SELECT id FROM teams WHERE tenant_id='${context.tenantId})')`)
    }

    const { data: ticket, error } = await query.single()

    if (error) {
      if (error.code === 'PGRST116') {
        return NextResponse.json(
          { error: 'Ticket not found' },
          { status: 404 }
        )
      }
      console.error('Database error:', error)
      return NextResponse.json(
        { error: 'Failed to fetch ticket' },
        { status: 500 }
      )
    }

    // Get SLA status
    let slaStatus = null
    if (ticket.sla_deadline) {
      try {
        const { data: slaData } = await supabase.functions.invoke('sla-management', {
          body: {
            action: 'get_status',
            ticket_id: ticketId
          }
        })
        slaStatus = slaData
      } catch (slaError) {
        console.warn('Failed to get SLA status:', slaError)
      }
    }

    return NextResponse.json({
      data: {
        ...ticket,
        sla_status: slaStatus
      }
    })

  } catch (error) {
    console.error('API Error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
})

// PATCH /api/tickets/[id] - Update ticket
export const PATCH = withAuthenticatedContext(async (request, context, params) => {
  try {
    const supabase = createSupabaseServerClient()
    const ticketId = params.params.id
    const updates = await request.json()

    // Get current ticket to verify access
    let accessQuery = supabase
      .from('tickets')
      .select('id, customer_id, assignee_id, team_id, status, resolved_at')
      .eq('id', ticketId)

    if (context.userRole === 'customer') {
      accessQuery = accessQuery.eq('customer_id', context.userId)
    } else if (context.userRole === 'support_agent') {
      accessQuery = accessQuery.or(`assignee_id.eq.${context.userId},team_id.in.(SELECT id FROM teams WHERE tenant_id='${context.tenantId})')`)
    }

    const { data: currentTicket, error: accessError } = await accessQuery.single()

    if (accessError || !currentTicket) {
      return NextResponse.json(
        { error: 'Ticket not found or access denied' },
        { status: 404 }
      )
    }

    // Validate updates based on user role
    const allowedUpdates: any = {}

    if (context.userRole === 'customer') {
      // Customers can only update limited fields
      const customerFields = ['description', 'tags']
      Object.keys(updates).forEach(key => {
        if (customerFields.includes(key)) {
          allowedUpdates[key] = updates[key]
        }
      })
    } else if (context.userRole === 'support_agent') {
      // Agents can update most fields but not reassign outside their team
      const agentFields = [
        'title', 'description', 'status', 'priority_id', 'category_id', 
        'tags', 'metadata', 'assignee_id'
      ]
      Object.keys(updates).forEach(key => {
        if (agentFields.includes(key)) {
          allowedUpdates[key] = updates[key]
        }
      })

      // Validate assignee is in same team
      if (allowedUpdates.assignee_id) {
        const { data: assignee } = await supabase
          .from('users')
          .select('id, team_id')
          .eq('id', allowedUpdates.assignee_id)
          .single()

        if (!assignee || assignee.team_id !== context.userId) {
          return NextResponse.json(
            { error: 'Can only assign to team members' },
            { status: 403 }
          )
        }
      }
    } else {
      // Managers and admins can update all fields
      Object.assign(allowedUpdates, updates)
    }

    if (Object.keys(allowedUpdates).length === 0) {
      return NextResponse.json(
        { error: 'No valid updates provided' },
        { status: 400 }
      )
    }

    // Add audit fields
    allowedUpdates.updated_at = new Date().toISOString()

    // Handle status changes
    if (allowedUpdates.status && allowedUpdates.status !== currentTicket.status) {
      const now = new Date().toISOString()
      
      switch (allowedUpdates.status) {
        case 'in_progress':
          if (!currentTicket.assignee_id && allowedUpdates.assignee_id) {
            allowedUpdates.assigned_at = now
          }
          break
        case 'resolved':
          allowedUpdates.resolved_at = now
          break
        case 'closed':
          allowedUpdates.closed_at = now
          if (!currentTicket.resolved_at) {
            allowedUpdates.resolved_at = now
          }
          break
      }
    }

    // Update the ticket
    const { data: updatedTicket, error } = await supabase
      .from('tickets')
      .update(allowedUpdates)
      .eq('id', ticketId)
      .select(`
        *,
        priority:ticket_priorities(*),
        category:ticket_categories(*),
        assignee:users!tickets_assignee_id_fkey(*),
        customer:users!tickets_customer_id_fkey(*),
        team:teams(*)
      `)
      .single()

    if (error) {
      console.error('Database error:', error)
      return NextResponse.json(
        { error: 'Failed to update ticket' },
        { status: 500 }
      )
    }

    // Send notifications for significant changes
    if (allowedUpdates.status || allowedUpdates.assignee_id) {
      try {
        await supabase.functions.invoke('notifications', {
          body: {
            type: allowedUpdates.assignee_id ? 'ticket_assigned' : 'ticket_updated',
            ticket_id: ticketId,
            channels: ['email', 'in_app'],
            priority: 'medium'
          }
        })
      } catch (notificationError) {
        console.warn('Notification failed:', notificationError)
      }
    }

    return NextResponse.json({ data: updatedTicket })

  } catch (error) {
    console.error('API Error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
})

// DELETE /api/tickets/[id] - Delete ticket (admin only)
export const DELETE = withSystemAdminContext(async (request, context, params) => {
  try {
    const supabase = createSupabaseServerClient()
    const ticketId = params.params.id

    // Check if ticket exists
    const { data: ticket, error: checkError } = await supabase
      .from('tickets')
      .select('id, ticket_number')
      .eq('id', ticketId)
      .single()

    if (checkError || !ticket) {
      return NextResponse.json(
        { error: 'Ticket not found' },
        { status: 404 }
      )
    }

    // Delete the ticket (CASCADE will handle related data)
    const { error } = await supabase
      .from('tickets')
      .delete()
      .eq('id', ticketId)

    if (error) {
      console.error('Database error:', error)
      return NextResponse.json(
        { error: 'Failed to delete ticket' },
        { status: 500 }
      )
    }

    return NextResponse.json({
      message: `Ticket ${ticket.ticket_number} deleted successfully`
    })

  } catch (error) {
    console.error('API Error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
})
