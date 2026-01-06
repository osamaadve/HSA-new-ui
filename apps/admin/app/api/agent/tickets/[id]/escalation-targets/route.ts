import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase'
import { withAgentContext } from '@/lib/api/with-schema-context'

// =====================================================
// Get Escalation Targets API
// =====================================================
// GET /api/agent/tickets/[id]/escalation-targets - Get allowed escalation targets for a ticket
// Uses PUBLIC wrapper RPCs with tenant_id parameter
// =====================================================

export const GET = withAgentContext(async (
  request: NextRequest,
  context: any
) => {
  try {
    // Extract ticket ID from URL
    const url = new URL(request.url)
    const pathParts = url.pathname.split('/')
    // URL is /api/agent/tickets/[id]/escalation-targets
    const ticketId = pathParts[pathParts.length - 2]

    if (!context.tenantId || !ticketId) {
      return NextResponse.json(
        { error: 'Tenant context and ticket ID required' },
        { status: 400 }
      )
    }

    const supabase = await createSupabaseServerClient()
    
    // Step 1: Get ticket's team_id using public RPC
    console.log('🎯 Getting ticket team_id:', {
      tenantId: context.tenantId,
      ticketId
    })
    
    const { data: ticketData, error: ticketError } = await supabase.rpc(
      'get_ticket_team_id',
      {
        tenant_id_param: context.tenantId,
        ticket_id_param: ticketId
      }
    )

    if (ticketError) {
      console.error('Error fetching ticket team_id:', ticketError)
      return NextResponse.json(
        { error: 'Failed to fetch ticket', details: ticketError.message },
        { status: 500 }
      )
    }

    if (!ticketData?.success) {
      console.error('Ticket lookup failed:', ticketData?.error)
      return NextResponse.json(
        { error: ticketData?.error || 'Ticket not found' },
        { status: 404 }
      )
    }

    console.log('🎯 get_ticket_team_id result:', ticketData)

    const teamId = ticketData.team_id

    if (!teamId) {
      return NextResponse.json({
        success: true,
        targets: [],
        can_escalate: false,
        reason: 'Ticket has no team assigned'
      })
    }

    // Step 2: Get escalation targets using public RPC
    console.log('🎯 Calling get_escalation_targets:', {
      tenantId: context.tenantId,
      teamId
    })
    
    const { data, error } = await supabase.rpc('get_escalation_targets', {
      tenant_id_param: context.tenantId,
      p_source_team_id: teamId
    })

    console.log('🎯 get_escalation_targets result:', { data, error })

    if (error) {
      console.error('Error getting escalation targets:', error)
      return NextResponse.json(
        { error: 'Failed to get escalation targets', details: error.message },
        { status: 500 }
      )
    }

    // Check if request was successful
    if (data && !data.success) {
      return NextResponse.json({
        success: true,
        targets: [],
        can_escalate: false,
        reason: data.reason || data.error || 'No escalation targets available'
      })
    }

    return NextResponse.json({
      success: true,
      targets: data?.targets || [],
      can_escalate: data?.can_escalate || false,
      source_team_id: teamId
    })

  } catch (error) {
    console.error('Get escalation targets API error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
})
