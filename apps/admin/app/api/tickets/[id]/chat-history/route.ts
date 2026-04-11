import { NextResponse } from 'next/server'
import { createSupabaseAdminClient } from '@/lib/supabase'
import { withSchemaContext, getRouteId } from '@/lib/api/with-schema-context'

// =====================================================
// Ticket Chat History API
// GET /api/tickets/[id]/chat-history - Get linked chat history
// =====================================================

export const GET = withSchemaContext(async (request, context, routeParams) => {
  try {
    const supabase = createSupabaseAdminClient()

    if (!context.tenantId) {
      return NextResponse.json(
        { error: 'Tenant context required' },
        { status: 400 }
      )
    }

    const ticketId = getRouteId(routeParams)
    if (!ticketId) {
      return NextResponse.json(
        { error: 'Ticket ID required' },
        { status: 400 }
      )
    }

    // Get chat history linked to ticket
    const { data, error } = await supabase.rpc('get_ticket_chat_history', {
      p_tenant_id: context.tenantId,
      p_ticket_id: ticketId,
    })

    if (error) {
      console.error('Chat history fetch error:', error)
      return NextResponse.json(
        { error: error.message },
        { status: 500 }
      )
    }

    return NextResponse.json({
      messages: data || [],
      has_chat_history: (data?.length || 0) > 0,
    })

  } catch (error: unknown) {
    console.error('Chat history API error:', error)
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Internal server error' },
      { status: 500 }
    )
  }
}, {
  requireContext: true,
  validate: false,
  allowedRoles: ['system_admin', 'support_manager', 'support_agent'],
})
