import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase'
import { 
  withAuthenticatedContext,
  withAgentContext,
  withSystemAdminContext 
} from '@/lib/api/with-schema-context'

// =====================================================
// Tickets API using Database Functions
// =====================================================
// Uses: list_tickets(), create_ticket(), update_ticket(), delete_ticket()
// Benefits: Audit logging, validation, role-based filtering
// =====================================================

// GET /api/tickets - List tickets with filtering and pagination
export const GET = withAuthenticatedContext(async (request, context) => {
  try {
    const supabase = await createSupabaseServerClient()
    // Parse query parameters
    const { searchParams } = new URL(request.url)
    const page = parseInt(searchParams.get('page') || '1')
    const limit = Math.min(parseInt(searchParams.get('limit') || '50'), 100)

    const search = searchParams.get('search')
    const status = searchParams.get('status')
    const priority = searchParams.get('priority')
    const category = searchParams.get('category')
    const assignee = searchParams.get('assignee')
    const team = searchParams.get('team')
    const dateFrom = searchParams.get('dateFrom')
    const dateTo = searchParams.get('dateTo')
    const sortBy = searchParams.get('sortBy') || 'created_at'
    const sortOrder = searchParams.get('sortOrder') || 'desc'

    // For system admins, we need to handle cross-tenant queries differently
    if (context.userRole === 'system_admin' && !context.tenantId) {
      return NextResponse.json(
        {
          data: [],
          totalCount: 0,
          page,
          totalPages: 0,
          message: 'System admin cross-tenant ticket listing not yet implemented'
        },
        { status: 200 }
      )
    }

    // Call RPC function with role-based filtering  
    const { data, error } = await supabase.rpc('list_tickets', {
      p_tenant_id: context.tenantId,
      p_user_id: context.userId,
      p_user_role: context.userRole,
      p_filters: {
        search: search || null,
        status: status || null,
        priority: priority || null,
        category: category || null,
        assignee: assignee === 'unassigned' ? null : (assignee || null),
        team: team || null,
        dateFrom: dateFrom || null,
        dateTo: dateTo || null,
        sortBy,
        sortOrder
      },
      p_pagination: {
        page,
        limit
      }
    })

    if (error) {
      console.error('Database error:', error)
      return NextResponse.json(
        { error: 'Failed to fetch tickets' },
        { status: 500 }
      )
    }

    const tickets = data || []
    const total = tickets.length > 0 ? tickets[0].total_count : 0
    const hasMore = (page * limit) < total

    return NextResponse.json({
      data: tickets.map(({ total_count, ticket_id, ticket_status, ...ticket }: any) => ({
        id: ticket_id,
        status: ticket_status,
        ...ticket
      })),
      meta: {
        total,
        page,
        limit,
        hasMore,
        totalPages: Math.ceil(total / limit)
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

// POST /api/tickets - Create new ticket
export const POST = withAuthenticatedContext(async (request, context) => {
  try {
    const supabase = await createSupabaseServerClient()

    const body = await request.json()
    const {
      subject,
      description,
      priority_id,
      category_id,
      requester_id,
      assignee_id,
      team_id,
      source = 'web',
      tags = [],
      metadata = {}
    } = body

    // Validation
    if (!subject || !priority_id || !category_id) {
      return NextResponse.json(
        { error: 'Subject, priority_id, and category_id are required' },
        { status: 400 }
      )
    }

    // Check permissions
    if (context.userRole === 'customer' && requester_id && requester_id !== context.userId) {
      return NextResponse.json(
        { error: 'Customers can only create tickets for themselves' },
        { status: 403 }
      )
    }

    // Set requester_id if not provided
    const finalRequesterId = requester_id || (context.userRole === 'customer' ? context.userId : null)
    
    if (!finalRequesterId) {
      return NextResponse.json(
        { error: 'requester_id is required when creating tickets' },
        { status: 400 }
      )
    }

    // Call RPC function
    const { data, error } = await supabase.rpc('create_ticket', {
      p_tenant_id: context.tenantId,
      p_ticket_data: {
        subject: subject.trim(),
        description: description?.trim(),
        priority_id,
        category_id,
        requester_id: finalRequesterId,
        assignee_id: assignee_id || null,
        team_id: team_id || null,
        source,
        tags,
        metadata: {
          ...metadata,
          created_by: context.userId,
          created_by_role: context.userRole
        }
      },
      p_user_id: context.userId
    })

    if (error) {
      console.error('Database error:', error)
      if (error.message?.includes('Invalid priority')) {
        return NextResponse.json(
          { error: 'Invalid priority_id' },
          { status: 400 }
        )
      }
      if (error.message?.includes('Invalid or inactive category')) {
        return NextResponse.json(
          { error: 'Invalid category_id' },
          { status: 400 }
        )
      }
      if (error.message?.includes('at least 5 characters')) {
        return NextResponse.json(
          { error: 'Subject must be at least 5 characters long' },
          { status: 400 }
        )
      }
      return NextResponse.json(
        { error: 'Failed to create ticket' },
        { status: 500 }
      )
    }

    return NextResponse.json({ data }, { status: 201 })
  } catch (error) {
    console.error('API Error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
})

// PATCH /api/tickets - Bulk update tickets
export const PATCH = withAgentContext(async (request, context) => {
  try {
    const supabase = await createSupabaseServerClient()

    const body = await request.json()
    const { ticket_ids, updates } = body

    if (!ticket_ids || !Array.isArray(ticket_ids) || ticket_ids.length === 0) {
      return NextResponse.json(
        { error: 'ticket_ids array is required' },
        { status: 400 }
      )
    }

    if (!updates || Object.keys(updates).length === 0) {
      return NextResponse.json(
        { error: 'updates object is required' },
        { status: 400 }
      )
    }

    // Update each ticket using RPC
    const results = await Promise.all(
      ticket_ids.map(async (ticketId) => {
        const { data, error } = await supabase.rpc('update_ticket', {
          p_tenant_id: context.tenantId,
          p_ticket_id: ticketId,
          p_updates: updates,
          p_user_id: context.userId
        })
        return { ticketId, data, error }
      })
    )

    // Check for errors
    const errors = results.filter(r => r.error)
    if (errors.length > 0) {
      console.error('Some updates failed:', errors)
      return NextResponse.json(
        { 
          error: 'Some tickets failed to update',
          details: errors.map(e => ({ ticketId: e.ticketId, error: e.error?.message || 'Unknown error' }))
        },
        { status: 500 }
      )
    }

    return NextResponse.json({
      data: results.map(r => r.data),
      message: `Updated ${results.length} tickets`
    })

  } catch (error) {
    console.error('API Error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
})

// DELETE /api/tickets - Bulk delete (close) tickets
export const DELETE = withSystemAdminContext(async (request, context) => {
  try {
    const supabase = await createSupabaseServerClient()

    const body = await request.json()
    const { ticket_ids } = body

    if (!ticket_ids || !Array.isArray(ticket_ids) || ticket_ids.length === 0) {
      return NextResponse.json(
        { error: 'ticket_ids array is required' },
        { status: 400 }
      )
    }

    // Delete each ticket using RPC
    const results = await Promise.all(
      ticket_ids.map(async (ticketId) => {
        const { data, error } = await supabase.rpc('delete_ticket', {
          p_tenant_id: context.tenantId,
          p_ticket_id: ticketId,
          p_user_id: context.userId
        })
        return { ticketId, data, error }
      })
    )

    // Check for errors
    const errors = results.filter(r => r.error)
    if (errors.length > 0) {
      console.error('Some deletions failed:', errors)
      return NextResponse.json(
        { 
          error: 'Some tickets failed to delete',
          details: errors.map(e => ({ ticketId: e.ticketId, error: e.error?.message || 'Unknown error' }))
        },
        { status: 500 }
      )
    }

    return NextResponse.json({
      data: results.map(r => r.data),
      message: `Deleted ${results.length} tickets`
    })

  } catch (error) {
    console.error('API Error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
})
