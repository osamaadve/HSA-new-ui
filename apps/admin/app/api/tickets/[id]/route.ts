import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase'
import { 
  withAuthenticatedContext,
  withSystemAdminContext 
} from '@/lib/api/with-schema-context'
import { createNotification, NotificationTemplates } from '@/lib/notifications'

// =====================================================
// Tickets Individual API using Database Functions
// =====================================================
// Uses: get_ticket(), update_ticket(), delete_ticket(), assign_ticket()
// Benefits: Audit logging, validation, role-based filtering
// =====================================================

// GET /api/tickets/[id] - Get ticket by ID
export const GET = withAuthenticatedContext(async (request, context, params) => {
  try {
    const supabase = await createSupabaseServerClient()
    const ticketId = params.params.id

    // Call RPC function with role-based access
    const { data, error } = await supabase.rpc('get_ticket', {
      p_tenant_id: context.tenantId,
      p_ticket_id: ticketId,
      p_user_id: context.userId,
      p_user_role: context.userRole
    })

    if (error) {
      console.error('Database error:', error)
      if (error.message?.includes('not found')) {
        return NextResponse.json(
          { error: 'Ticket not found' },
          { status: 404 }
        )
      }
      if (error.message?.includes('Access denied')) {
        return NextResponse.json(
          { error: 'Access denied' },
          { status: 403 }
        )
      }
      return NextResponse.json(
        { error: 'Failed to fetch ticket' },
        { status: 500 }  )
    }

    return NextResponse.json({ data })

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
    const supabase = await createSupabaseServerClient()
    const ticketId = params.params.id
    const updates = await request.json()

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
      // Agents can update most fields
      const agentFields = [
        'title', 'description', 'status', 'priority_id', 'category_id', 
        'tags', 'metadata', 'assignee_id', 'team_id'
      ]
      Object.keys(updates).forEach(key => {
        if (agentFields.includes(key)) {
          allowedUpdates[key] = updates[key]
        }
      })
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

    // If priority is being changed, get current ticket for comparison
    let oldTicket = null
    if (allowedUpdates.priority_id) {
      const { data: ticketData } = await supabase.rpc('get_ticket', {
        p_tenant_id: context.tenantId,
        p_ticket_id: ticketId,
        p_user_id: context.userId,
        p_user_role: context.userRole
      })
      oldTicket = ticketData
    }

    // Call RPC function
    const { data, error } = await supabase.rpc('update_ticket', {
      p_tenant_id: context.tenantId,
      p_ticket_id: ticketId,
      p_updates: allowedUpdates,
      p_user_id: context.userId
    })

    if (error) {
      console.error('Database error:', error)
      if (error.message?.includes('not found')) {
        return NextResponse.json(
          { error: 'Ticket not found' },
          { status: 404 }
        )
      }
      return NextResponse.json(
        { error: 'Failed to update ticket' },
        { status: 500 }
      )
    }

    // Send notification if priority was changed
    if (allowedUpdates.priority_id && oldTicket && oldTicket.priority?.id !== allowedUpdates.priority_id) {
      try {
        // Get new priority name
        const { data: priority } = await supabase
          .schema('template')
          .from('ticket_priorities')
          .select('name')
          .eq('id', allowedUpdates.priority_id)
          .single()

        // Notify assignee (if exists and not the one making the change)
        if (oldTicket.assignee?.id && oldTicket.assignee.id !== context.userId) {
          await createNotification({
            userId: oldTicket.assignee.id,
            ...NotificationTemplates.priorityChanged(
              oldTicket.ticket_number || 'N/A',
              priority?.name || 'Unknown'
            ),
            data: {
              ticket_id: ticketId,
              old_priority: oldTicket.priority?.name,
              new_priority: priority?.name
            }
          })
        }
      } catch (notificationError) {
        console.warn('Failed to send priority change notification:', notificationError)
      }
    }

    return NextResponse.json({ data })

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
    const supabase = await createSupabaseServerClient()
    const ticketId = params.params.id

    // Call RPC function (soft delete)
    const { data, error } = await supabase.rpc('delete_ticket', {
      p_tenant_id: context.tenantId,
      p_ticket_id: ticketId,
      p_user_id: context.userId
    })

    if (error) {
      console.error('Database error:', error)
      if (error.message?.includes('not found')) {
        return NextResponse.json(
          { error: 'Ticket not found' },
          { status: 404 }
        )
      }
      return NextResponse.json(
        { error: 'Failed to delete ticket' },
        { status: 500 }
      )
    }

    return NextResponse.json({ data })

  } catch (error) {
    console.error('API Error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
})
