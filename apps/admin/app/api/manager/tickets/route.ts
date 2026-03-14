import { NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase'
import { withManagerContext } from '@/lib/api/with-schema-context'

// =====================================================
// Manager Tickets API
// =====================================================
// GET /api/manager/tickets - List all tickets for manager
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
    const page = parseInt(searchParams.get('page') || '1')
    const limit = parseInt(searchParams.get('limit') || '25')
    const status = searchParams.get('status')
    const priority = searchParams.get('priority')
    const search = searchParams.get('search')
    const district = searchParams.get('district')
    const source = searchParams.get('source')

    // Get tickets using the list_tickets RPC function
    const { data: tickets, error } = await supabase.rpc('list_tickets', {
      p_tenant_id: context.tenantId,
      p_user_id: context.userId,
      p_user_role: context.userRole,
      p_filters: {
        status: status || undefined,
        priority: priority || undefined,
        search: search || undefined,
        district: district || undefined,
        source: source || undefined,
      },
      p_pagination: {
        page,
        limit,
        sort_by: 'created_at',
        sort_order: 'desc'
      }
    })

    if (error) {
      console.error('Error fetching tickets:', error)
      return NextResponse.json(
        { error: 'Failed to fetch tickets' },
        { status: 500 }
      )
    }

    // Get total count for pagination
    const { data: countResult, error: countError } = await supabase.rpc('count_tickets', {
      p_tenant_id: context.tenantId,
      p_user_id: context.userId,
      p_user_role: context.userRole,
      p_filters: {
        status: status || undefined,
        priority: priority || undefined,
        search: search || undefined,
        district: district || undefined,
        source: source || undefined,
      }
    })

    const total = countError ? tickets?.length || 0 : (countResult || 0)

    // Map database fields to expected frontend format
    // Note: list_tickets RPC returns ticket_id instead of id, and ticket_status instead of status
    const mappedTickets = (tickets || []).map(({ ticket_id, ticket_status, ...ticket }: { total_count: number; ticket_id: string; ticket_status: string; [key: string]: unknown }) => ({
      id: ticket_id,
      status: ticket_status,
      ...ticket
    }))

    return NextResponse.json({
      data: mappedTickets,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit)
      }
    })

  } catch (error) {
    console.error('Manager tickets API error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
})
