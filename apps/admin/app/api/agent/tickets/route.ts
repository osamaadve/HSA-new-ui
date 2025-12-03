import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase'
import { withAgentContext } from '@/lib/api/with-schema-context'

// =====================================================
// Agent Tickets List API
// =====================================================
// GET /api/agent/tickets - Get tickets assigned to agent
// =====================================================

export const GET = withAgentContext(async (request, context) => {
  try {
    const supabase = await createSupabaseServerClient()

    if (!context.tenantId || !context.userId) {
      return NextResponse.json(
        { error: 'Tenant and user context required' },
        { status: 400 }
      )
    }

    // Parse query parameters
    const { searchParams } = new URL(request.url)
    const status = searchParams.get('status')
    const limit = Math.min(parseInt(searchParams.get('limit') || '50'), 100)

    // Get agent's tickets
    const { data: tickets, error: ticketsError } = await supabase.rpc(
      'list_agent_tickets',
      {
        p_tenant_id: context.tenantId,
        p_agent_id: context.userId,
        p_status: status,
        p_pagination: { page: 1, limit }
      }
    )

    if (ticketsError) {
      console.error('Error fetching agent tickets:', ticketsError)
      return NextResponse.json(
        { error: 'Failed to fetch tickets' },
        { status: 500 }
      )
    }

    return NextResponse.json({
      data: {
        tickets: tickets || []
      }
    })

  } catch (error) {
    console.error('Agent tickets API error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
})
