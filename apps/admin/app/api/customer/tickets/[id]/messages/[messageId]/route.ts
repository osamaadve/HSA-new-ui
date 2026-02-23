import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase'
import { withAuthenticatedContext, getRouteId, RouteParams } from '@/lib/api/with-schema-context'

// =====================================================
// Customer Single Message API
// =====================================================
// GET /api/customer/tickets/[id]/messages/[messageId]
// Returns a single message with sender info
// =====================================================

export const GET = withAuthenticatedContext(async (
  request: NextRequest,
  context,
  routeParams
) => {
  try {
    const supabase = await createSupabaseServerClient()
    const ticketId = getRouteId(routeParams)
    const messageId = (routeParams as RouteParams)?.params?.messageId

    if (!context.tenantId || !context.userId) {
      return NextResponse.json(
        { error: 'Authentication required' },
        { status: 401 }
      )
    }

    // Get message with sender info using RPC
    const { data: message, error } = await supabase.rpc(
      'get_single_message',
      {
        p_tenant_id: context.tenantId,
        p_ticket_id: ticketId,
        p_message_id: messageId,
        p_user_id: context.userId
      }
    )

    if (error) {
      console.error('Error fetching message:', error)
      // Fallback to simpler query
      return NextResponse.json(
        { data: null },
        { status: 404 }
      )
    }

    if (!message) {
      return NextResponse.json(
        { data: null },
        { status: 404 }
      )
    }

    // Transform to expected format
    return NextResponse.json({
      data: {
        id: message.id,
        content: message.content,
        is_from_customer: message.sender_role === 'customer',
        sender: {
          id: message.sender_id,
          name: message.sender_name || 'الدعم الفني',
          avatar_url: message.sender_avatar
        },
        attachments: message.attachments || [],
        created_at: message.created_at
      }
    })

  } catch (error) {
    console.error('Single message API error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
})
