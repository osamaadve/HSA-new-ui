import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase'
import { withManagerContext } from '@/lib/api/with-schema-context'

// =====================================================
// Get Single Ticket API for Manager
// =====================================================
// GET /api/manager/tickets/[id] - Get ticket details
// =====================================================

export const GET = withManagerContext(async (
  request: NextRequest,
  context: any,
  params?: any
) => {
  try {
    const supabase = await createSupabaseServerClient()
    
    // Get ticket ID from params (like agent route does)
    const ticketId = params?.params?.id
    
    // Fallback: extract from URL if not in params
    const finalTicketId = ticketId || (() => {
      const url = new URL(request.url)
      const pathParts = url.pathname.split('/')
      return pathParts[pathParts.length - 1]
    })()

    if (!context.tenantId || !finalTicketId) {
      return NextResponse.json(
        { error: 'Tenant context and ticket ID required' },
        { status: 400 }
      )
    }

    // Use the get_ticket RPC which has tenant schema context
    const { data: ticket, error } = await supabase.rpc('get_ticket', {
      p_tenant_id: context.tenantId,
      p_ticket_id: finalTicketId,
      p_user_id: context.userId,
      p_user_role: context.userRole
    })

    if (error) {
      console.error('Error getting ticket:', error)
      return NextResponse.json(
        { error: 'Failed to get ticket', details: error.message },
        { status: 500 }
      )
    }

    if (!ticket) {
      return NextResponse.json(
        { error: 'Ticket not found' },
        { status: 404 }
      )
    }

    return NextResponse.json({
      success: true,
      data: ticket
    })

  } catch (error) {
    console.error('Get ticket API error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
})
