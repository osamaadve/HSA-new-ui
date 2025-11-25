import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase'
import { getAuthService } from '@/lib/auth'

// GET /api/tickets - List tickets with filtering and pagination
export async function GET(request: NextRequest) {
  try {
    const supabase = createSupabaseServerClient()
    const authService = getAuthService()
    
    // Check authentication
    const { user } = await authService.getSession()
    if (!user) {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401 }
      )
    }

    // Parse query parameters
    const { searchParams } = new URL(request.url)
    const page = parseInt(searchParams.get('page') || '1')
    const limit = Math.min(parseInt(searchParams.get('limit') || '50'), 100)
    const offset = (page - 1) * limit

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

    // Build query
    let query = supabase
      .from('tickets')
      .select(`
        id, ticket_number, title, description, status, source, tags, metadata,
        created_at, updated_at, assigned_at, first_response_at, resolved_at, 
        closed_at, sla_deadline,
        priority:ticket_priorities!inner(id, name, level, color, sla_hours),
        category:ticket_categories!inner(id, name, description, color),
        assignee:users!tickets_assignee_id_fkey(id, name, email, avatar_url, role),
        customer:users!tickets_customer_id_fkey(id, name, email, avatar_url),
        team:teams(id, name)
      `, { count: 'exact' })

    // Apply role-based filtering
    if (user.role === 'support_agent') {
      // Agents can see their own tickets or unassigned tickets in their team
      query = query.or(`assignee_id.eq.${user.id},and(assignee_id.is.null,team_id.eq.${user.team_id})`)
    } else if (user.role === 'customer') {
      // Customers can only see their own tickets
      query = query.eq('customer_id', user.id)
    }
    // Managers and admins can see all tickets (no additional filter)

    // Apply filters
    if (search) {
      query = query.or(`title.ilike.%${search}%,description.ilike.%${search}%,ticket_number.ilike.%${search}%`)
    }

    if (status) {
      const statuses = status.split(',')
      query = query.in('status', statuses)
    }

    if (priority) {
      query = query.eq('priority.name', priority)
    }

    if (category) {
      query = query.eq('category.name', category)
    }

    if (assignee) {
      if (assignee === 'unassigned') {
        query = query.is('assignee_id', null)
      } else {
        query = query.eq('assignee_id', assignee)
      }
    }

    if (team) {
      query = query.eq('team_id', team)
    }

    if (dateFrom) {
      query = query.gte('created_at', dateFrom)
    }

    if (dateTo) {
      query = query.lte('created_at', dateTo)
    }

    // Apply sorting
    const ascending = sortOrder === 'asc'
    if (sortBy === 'priority') {
      query = query.order('level', { foreignTable: 'priority', ascending })
    } else {
      query = query.order(sortBy, { ascending })
    }

    // Apply pagination
    query = query.range(offset, offset + limit - 1)

    const { data: tickets, error, count } = await query

    if (error) {
      console.error('Database error:', error)
      return NextResponse.json(
        { error: 'Failed to fetch tickets' },
        { status: 500 }
      )
    }

    // Calculate additional metadata
    const hasMore = count ? (offset + limit) < count : false

    return NextResponse.json({
      data: tickets,
      meta: {
        total: count || 0,
        page,
        limit,
        hasMore,
        totalPages: count ? Math.ceil(count / limit) : 0
      }
    })

  } catch (error) {
    console.error('API Error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}

// POST /api/tickets - Create new ticket
export async function POST(request: NextRequest) {
  try {
    const supabase = createSupabaseServerClient()
    const authService = getAuthService()
    
    const { user } = await authService.getSession()
    if (!user) {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401 }
      )
    }

    const body = await request.json()
    const {
      title,
      description,
      priority_id,
      category_id,
      customer_id,
      assignee_id,
      team_id,
      source = 'web',
      tags = [],
      metadata = {}
    } = body

    // Validation
    if (!title || !priority_id || !category_id) {
      return NextResponse.json(
        { error: 'Title, priority_id, and category_id are required' },
        { status: 400 }
      )
    }

    // Check permissions
    if (user.role === 'customer' && customer_id !== user.id) {
      return NextResponse.json(
        { error: 'Customers can only create tickets for themselves' },
        { status: 403 }
      )
    }

    // Set customer_id if not provided (for agents/managers creating on behalf)
    const finalCustomerId = customer_id || (user.role === 'customer' ? user.id : null)
    
    if (!finalCustomerId) {
      return NextResponse.json(
        { error: 'customer_id is required when creating tickets' },
        { status: 400 }
      )
    }

    // Create ticket
    const ticketData = {
      title: title.trim(),
      description: description?.trim(),
      priority_id,
      category_id,
      customer_id: finalCustomerId,
      assignee_id: assignee_id || null,
      team_id: team_id || user.team_id,
      source,
      tags,
      metadata: {
        ...metadata,
        created_by: user.id,
        created_by_role: user.role
      }
    }

    const { data: ticket, error } = await supabase
      .from('tickets')
      .insert(ticketData)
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
        { error: 'Failed to create ticket' },
        { status: 500 }
      )
    }

    // Auto-assign if enabled and no assignee specified
    if (!assignee_id && team_id) {
      try {
        await supabase.functions.invoke('auto-assignment', {
          body: {
            ticket_id: ticket.id,
            assignment_method: 'round_robin',
            team_id
          }
        })
      } catch (assignmentError) {
        console.warn('Auto-assignment failed:', assignmentError)
        // Don't fail the ticket creation for this
      }
    }

    // Send notifications
    try {
      await supabase.functions.invoke('notifications', {
        body: {
          type: 'ticket_created',
          ticket_id: ticket.id,
          channels: ['email', 'in_app'],
          priority: 'medium'
        }
      })
    } catch (notificationError) {
      console.warn('Notification failed:', notificationError)
    }

    return NextResponse.json({ data: ticket }, { status: 201 })

  } catch (error) {
    console.error('API Error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}

// PATCH /api/tickets - Bulk update tickets
export async function PATCH(request: NextRequest) {
  try {
    const supabase = createSupabaseServerClient()
    const authService = getAuthService()
    
    const { user } = await authService.getSession()
    if (!user) {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401 }
      )
    }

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

    // Check permissions for bulk operations
    if (user.role === 'customer') {
      return NextResponse.json(
        { error: 'Customers cannot perform bulk updates' },
        { status: 403 }
      )
    }

    // For agents, verify they can access all tickets
    if (user.role === 'support_agent') {
      const { data: accessibleTickets } = await supabase
        .from('tickets')
        .select('id')
        .in('id', ticket_ids)
        .or(`assignee_id.eq.${user.id},and(assignee_id.is.null,team_id.eq.${user.team_id})`)

      if (!accessibleTickets || accessibleTickets.length !== ticket_ids.length) {
        return NextResponse.json(
          { error: 'Access denied to some tickets' },
          { status: 403 }
        )
      }
    }

    // Perform bulk update
    const { data: updatedTickets, error } = await supabase
      .from('tickets')
      .update({
        ...updates,
        updated_at: new Date().toISOString()
      })
      .in('id', ticket_ids)
      .select('id, ticket_number, status, assignee_id')

    if (error) {
      console.error('Database error:', error)
      return NextResponse.json(
        { error: 'Failed to update tickets' },
        { status: 500 }
      )
    }

    return NextResponse.json({
      data: updatedTickets,
      message: `Updated ${updatedTickets?.length || 0} tickets`
    })

  } catch (error) {
    console.error('API Error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}

// DELETE /api/tickets - Bulk delete tickets (admin only)
export async function DELETE(request: NextRequest) {
  try {
    const supabase = createSupabaseServerClient()
    const authService = getAuthService()
    
    const { user } = await authService.getSession()
    if (!user || user.role !== 'system_admin') {
      return NextResponse.json(
        { error: 'Admin access required' },
        { status: 403 }
      )
    }

    const body = await request.json()
    const { ticket_ids } = body

    if (!ticket_ids || !Array.isArray(ticket_ids) || ticket_ids.length === 0) {
      return NextResponse.json(
        { error: 'ticket_ids array is required' },
        { status: 400 }
      )
    }

    const { error } = await supabase
      .from('tickets')
      .delete()
      .in('id', ticket_ids)

    if (error) {
      console.error('Database error:', error)
      return NextResponse.json(
        { error: 'Failed to delete tickets' },
        { status: 500 }
      )
    }

    return NextResponse.json({
      message: `Deleted ${ticket_ids.length} tickets`
    })

  } catch (error) {
    console.error('API Error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}
