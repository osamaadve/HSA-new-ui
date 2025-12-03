import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase'
import { withAgentContext } from '@/lib/api/with-schema-context'

// =====================================================
// Agent Claim Ticket API
// =====================================================
// POST /api/agent/tickets/claim - Claim an unassigned ticket
// =====================================================

export const POST = withAgentContext(async (request, context) => {
  try {
    const supabase = await createSupabaseServerClient()

    if (!context.tenantId || !context.userId) {
      return NextResponse.json(
        { error: 'Tenant and user context required' },
        { status: 400 }
      )
    }

    const body = await request.json()
    const { ticket_id } = body

    if (!ticket_id) {
      return NextResponse.json(
        { error: 'ticket_id is required' },
        { status: 400 }
      )
    }

    // Claim the ticket using atomic database function
    const { data, error } = await supabase.rpc('claim_ticket', {
      p_tenant_id: context.tenantId,
      p_ticket_id: ticket_id,
      p_agent_id: context.userId
    })

    if (error) {
      console.error('Error claiming ticket:', error)
      return NextResponse.json(
        { error: 'Failed to claim ticket' },
        { status: 500 }
      )
    }

    // Check if claim was successful
    if (!data?.success) {
      return NextResponse.json(
        { error: data?.error || 'Failed to claim ticket' },
        { status: 409 } // Conflict - ticket already claimed
      )
    }

    return NextResponse.json({
      data: data.data,
      message: data.message
    })

  } catch (error) {
    console.error('Claim ticket API error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
})
