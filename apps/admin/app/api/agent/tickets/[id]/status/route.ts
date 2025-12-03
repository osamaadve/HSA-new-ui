import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase'
import { withAgentContext } from '@/lib/api/with-schema-context'

// =====================================================
// Agent Ticket Status API
// =====================================================
// PATCH /api/agent/tickets/[id]/status - Update ticket status
// =====================================================

export const PATCH = withAgentContext(async (request, context, params) => {
  try {
    const supabase = await createSupabaseServerClient()
    const ticketId = params?.params?.id

    if (!context.tenantId || !context.userId) {
      return NextResponse.json(
        { error: 'Tenant and user context required' },
        { status: 400 }
      )
    }

    if (!ticketId) {
      return NextResponse.json(
        { error: 'Ticket ID is required' },
        { status: 400 }
      )
    }

    const body = await request.json()
    const { status } = body

    // Validate status
    const validStatuses = ['open', 'in_progress', 'pending', 'resolved', 'closed']
    if (!status || !validStatuses.includes(status)) {
      return NextResponse.json(
        { error: 'Invalid status. Must be one of: ' + validStatuses.join(', ') },
        { status: 400 }
      )
    }

    // Update ticket status
    const { data, error } = await supabase.rpc('update_ticket', {
      p_tenant_id: context.tenantId,
      p_ticket_id: ticketId,
      p_updates: { 
        status,
        ...(status === 'resolved' ? { resolved_at: new Date().toISOString() } : {})
      },
      p_user_id: context.userId
    })

    if (error) {
      console.error('Error updating ticket status:', error)
      return NextResponse.json(
        { error: 'Failed to update ticket status' },
        { status: 500 }
      )
    }

    return NextResponse.json({
      data,
      message: 'تم تحديث حالة التذكرة بنجاح'
    })

  } catch (error) {
    console.error('Agent ticket status API error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
})
