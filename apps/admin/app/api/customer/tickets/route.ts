import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseAdminClient } from '@/lib/supabase'
import { withSchemaContext } from '@/lib/api/with-schema-context'
import { createBatchNotifications, getTeamMemberIds, NotificationTemplates } from '@/lib/notifications'

// =====================================================
// Customer Tickets API
// =====================================================
// GET /api/customer/tickets - List customer's tickets
// POST /api/customer/tickets - Create new ticket
// =====================================================

// GET - List customer's own tickets
// Note: validate=false because list_tickets function manages its own schema context
export const GET = withSchemaContext(async (request, context) => {
  try {
    // Use admin client for RPC calls - the function handles schema context internally
    const supabase = createSupabaseAdminClient()

    if (!context.tenantId || !context.userId) {
      return NextResponse.json(
        { error: 'Tenant and user context required' },
        { status: 400 }
      )
    }

    // Customers can only see their own tickets
    if (context.userRole !== 'customer') {
      return NextResponse.json(
        { error: 'This endpoint is for customers only. Use /api/tickets for staff.' },
        { status: 403 }
      )
    }

    // Parse query parameters
    const { searchParams } = new URL(request.url)
    const status = searchParams.get('status')
    const page = parseInt(searchParams.get('page') || '1')
    const limit = Math.min(parseInt(searchParams.get('limit') || '20'), 50)

    // Call existing list_tickets function with customer filter
    // The function handles tenant schema context internally
    const { data, error } = await supabase.rpc('list_tickets', {
      p_tenant_id: context.tenantId,
      p_user_id: context.userId,
      p_user_role: 'customer',
      p_filters: {
        status: status || null,
        sortBy: 'created_at',
        sortOrder: 'desc'
      },
      p_pagination: {
        page,
        limit
      }
    })

    if (error) {
      console.error('Error fetching customer tickets:', error)
      return NextResponse.json(
        { error: 'Failed to fetch tickets' },
        { status: 500 }
      )
    }

    const tickets = data || []
    const total = tickets.length > 0 ? tickets[0]?.total_count || 0 : 0

    // Get customer stats
    const { data: stats } = await supabase.rpc('get_customer_ticket_stats', {
      p_tenant_id: context.tenantId,
      p_customer_id: context.userId
    })

    return NextResponse.json({
      data: tickets.map(({ total_count, ticket_id, ticket_status, ...ticket }: any) => ({
        id: ticket_id,  // Map ticket_id back to id for frontend
        status: ticket_status,  // Map ticket_status back to status for frontend
        ...ticket
      })),
      stats: stats || {},
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit)
      }
    })

  } catch (error) {
    console.error('Customer tickets API error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}, {
  requireContext: true,
  validate: false, // DB function handles its own schema context
  allowedRoles: ['system_admin', 'support_manager', 'support_agent', 'customer']
})

// POST - Create new ticket
export const POST = withSchemaContext(async (request, context) => {
  try {
    const supabase = createSupabaseAdminClient()

    if (!context.tenantId || !context.userId) {
      return NextResponse.json(
        { error: 'Tenant and user context required' },
        { status: 400 }
      )
    }

    // Customers can only create tickets for themselves
    if (context.userRole !== 'customer') {
      return NextResponse.json(
        { error: 'This endpoint is for customers only. Use /api/tickets for staff.' },
        { status: 403 }
      )
    }

    const body = await request.json()
    const { subject, description, priority_id, category_id } = body

    // Validation
    if (!subject || !description) {
      return NextResponse.json(
        { error: 'Subject and description are required' },
        { status: 400 }
      )
    }

    if (subject.trim().length < 5) {
      return NextResponse.json(
        { error: 'Subject must be at least 5 characters' },
        { status: 400 }
      )
    }

    // Create ticket using existing function
    const { data, error } = await supabase.rpc('create_ticket', {
      p_tenant_id: context.tenantId,
      p_ticket_data: {
        subject: subject.trim(),
        description: description.trim(),
        priority_id: priority_id || null,
        category_id: category_id || null,
        requester_id: context.userId,
        source: 'web',
        metadata: {
          created_via: 'customer_portal'
        }
      },
      p_user_id: context.userId
    })

    if (error) {
      console.error('Error creating ticket:', error)
      
      if (error.message?.includes('Invalid priority')) {
        return NextResponse.json({ error: 'Invalid priority selected' }, { status: 400 })
      }
      if (error.message?.includes('Invalid or inactive category')) {
        return NextResponse.json({ error: 'Invalid category selected' }, { status: 400 })
      }
      
      return NextResponse.json(
        { error: 'Failed to create ticket' },
        { status: 500 }
      )
    }

    // Send notifications to team members about new ticket
    if (data?.id && data?.team_id) {
      try {
        const teamMemberIds = await getTeamMemberIds(context.tenantId, data.team_id)
        if (teamMemberIds.length > 0) {
          await createBatchNotifications({
            tenantId: context.tenantId,
            userIds: teamMemberIds,
            ...NotificationTemplates.ticketCreated(
              data.ticket_number || 'NEW',
              data.subject || subject
            ),
            data: {
              ticket_id: data.id,
              ticket_number: data.ticket_number
            }
          })
        }
      } catch (notificationError) {
        console.warn('Failed to send ticket creation notifications:', notificationError)
        // Don't fail the request if notifications fail
      }
    }

    return NextResponse.json(
      { 
        data, 
        message: 'تم إنشاء التذكرة بنجاح' 
      },
      { status: 201 }
    )

  } catch (error) {
    console.error('Create ticket API error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}, {
  requireContext: true,
  validate: false, // DB function handles its own schema context
  allowedRoles: ['system_admin', 'support_manager', 'support_agent', 'customer']
})
