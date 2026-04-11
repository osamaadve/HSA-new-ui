import { NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase'
import {
  withAuthenticatedContext,
  withSystemAdminContext,
  getRouteId
} from '@/lib/api/with-schema-context'
import { createNotification, createBatchNotifications, getTeamMemberIds, NotificationTemplates } from '@/lib/notifications'
import { logAuditEvent, AuditAction } from '@/lib/audit/audit-logger'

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
    const ticketId = getRouteId(params)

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
        { status: 500 })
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
    const ticketId = getRouteId(params)
    const updates = await request.json()

    // Validate updates based on user role
    const allowedUpdates: Record<string, unknown> = {}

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
        'tags', 'metadata', 'assignee_id', 'team_id',
        'district_id', 'service_catalog_id'  // NEW: Services fields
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

    // If priority, team, or category is being changed, get current ticket for comparison
    let oldTicket = null
    if (allowedUpdates.priority_id || allowedUpdates.team_id || allowedUpdates.category_id) {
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
        // Notify assignee (if exists and not the one making the change)
        if (oldTicket.assignee?.id && oldTicket.assignee.id !== context.userId) {
          await createNotification({
            tenantId: context.tenantId,
            userId: oldTicket.assignee.id,
            ...NotificationTemplates.priorityChanged(
              oldTicket.ticket_number || 'N/A',
              'تم التحديث'
            ),
            data: {
              ticket_id: ticketId,
              old_priority: oldTicket.priority?.name
            }
          })
        }
      } catch (notificationError) {
        console.warn('Failed to send priority change notification:', notificationError)
      }
    }

    // Send notification if team was changed
    if (allowedUpdates.team_id && oldTicket && oldTicket.team?.id !== allowedUpdates.team_id) {
      try {
        // Notify all members of the new team
        const newTeamMemberIds = await getTeamMemberIds(context.tenantId, allowedUpdates.team_id as string)
        if (newTeamMemberIds.length > 0) {
          await createBatchNotifications({
            tenantId: context.tenantId,
            userIds: newTeamMemberIds,
            ...NotificationTemplates.teamChanged(
              oldTicket.ticket_number || 'N/A',
              oldTicket.subject || 'Ticket'
            ),
            data: {
              ticket_id: ticketId,
              old_team_id: oldTicket.team?.id
            }
          })
        }
      } catch (notificationError) {
        console.warn('Failed to send team change notification:', notificationError)
      }
    }

    // Send notification if category was changed
    if (allowedUpdates.category_id && oldTicket && oldTicket.category?.id !== allowedUpdates.category_id) {
      try {
        // Notify assignee about category change (if exists and not the one making the change)
        if (oldTicket.assignee?.id && oldTicket.assignee.id !== context.userId) {
          // Get the new category name
          let categoryName = 'جديد'
          try {
            const { data: categoryData } = await supabase.rpc('get_category_by_id', {
              p_tenant_id: context.tenantId,
              p_category_id: allowedUpdates.category_id
            })
            if (categoryData?.name) {
              categoryName = categoryData.name
            }
          } catch {
            // Use default category name if fetch fails
          }

          await createNotification({
            tenantId: context.tenantId,
            userId: oldTicket.assignee.id,
            ...NotificationTemplates.categoryChanged(
              oldTicket.ticket_number || 'N/A',
              categoryName
            ),
            data: {
              ticket_id: ticketId,
              old_category_id: oldTicket.category?.id,
              new_category_id: allowedUpdates.category_id
            }
          })
        }
      } catch (notificationError) {
        console.warn('Failed to send category change notification:', notificationError)
      }
    }

    void logAuditEvent({
      supabase,
      tenantId: context.tenantId,
      userId: context.userId,
      action: AuditAction.ADMIN_TICKET_UPDATE,
      tableName: 'tickets',
      recordId: ticketId,
      changes: { role: context.userRole, status: 'success', updated_fields: Object.keys(allowedUpdates) },
      request,
    })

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
    const ticketId = getRouteId(params)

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

    void logAuditEvent({
      supabase,
      tenantId: context.tenantId,
      userId: context.userId,
      action: AuditAction.ADMIN_TICKET_DELETE,
      tableName: 'tickets',
      recordId: ticketId,
      changes: { role: 'system_admin', status: 'success' },
      request,
    })

    return NextResponse.json({ data })

  } catch (error) {
    console.error('API Error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
})
