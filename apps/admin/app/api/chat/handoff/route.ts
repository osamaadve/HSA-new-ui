import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseAdminClient } from '@/lib/supabase'
import { withSchemaContext } from '@/lib/api/with-schema-context'

// =====================================================
// Chat Handoff API
// Create, list, accept, and decline handoff requests
// =====================================================

// POST /api/chat/handoff - Create handoff request
export const POST = withSchemaContext(async (request, context) => {
  try {
    const supabase = createSupabaseAdminClient()

    if (!context.tenantId || !context.userId) {
      return NextResponse.json(
        { error: 'Tenant and user context required' },
        { status: 400 }
      )
    }

    const { session_id, summary, priority, reason } = await request.json()

    if (!session_id) {
      return NextResponse.json(
        { error: 'Session ID required' },
        { status: 400 }
      )
    }

    // Create handoff request via RPC
    const { data, error } = await supabase.rpc('create_handoff_request', {
      p_tenant_id: context.tenantId,
      p_session_id: session_id,
      p_summary: summary || null,
      p_priority: priority || 'normal',
      p_reason: reason || null,
    })

    if (error) {
      console.error('Handoff creation error:', error)
      return NextResponse.json(
        { error: error instanceof Error ? error.message : 'Unknown error' },
        { status: 500 }
      )
    }

    if (!data?.success) {
      return NextResponse.json(
        { error: data?.error || 'Failed to create handoff' },
        { status: 400 }
      )
    }

    return NextResponse.json({
      success: true,
      handoff_id: data.handoff_id,
    })

  } catch (error: unknown) {
    console.error('Handoff API error:', error)
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Internal server error' },
      { status: 500 }
    )
  }
}, {
  requireContext: true,
  validate: false,
  allowedRoles: ['system_admin', 'support_manager', 'support_agent', 'customer'],
})

// GET /api/chat/handoff - List pending handoffs (for agents)
export const GET = withSchemaContext(async (request, context) => {
  try {
    const supabase = createSupabaseAdminClient()

    if (!context.tenantId) {
      return NextResponse.json(
        { error: 'Tenant context required' },
        { status: 400 }
      )
    }

    const { searchParams } = new URL(request.url)
    const limit = parseInt(searchParams.get('limit') || '20')

    // Get pending handoffs via RPC
    const { data, error } = await supabase.rpc('list_pending_handoffs', {
      p_tenant_id: context.tenantId,
      p_limit: Math.min(limit, 50),
    })

    if (error) {
      console.error('Handoff list error:', error)
      return NextResponse.json(
        { error: error instanceof Error ? error.message : 'Unknown error' },
        { status: 500 }
      )
    }

    return NextResponse.json({
      handoffs: data || [],
    })

  } catch (error: unknown) {
    console.error('Handoff API error:', error)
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

// PATCH /api/chat/handoff - Accept or decline handoff
export const PATCH = withSchemaContext(async (request, context) => {
  try {
    const supabase = createSupabaseAdminClient()

    if (!context.tenantId || !context.userId) {
      return NextResponse.json(
        { error: 'Tenant and user context required' },
        { status: 400 }
      )
    }

    const { handoff_id, action, reason } = await request.json()

    if (!handoff_id) {
      return NextResponse.json(
        { error: 'Handoff ID required' },
        { status: 400 }
      )
    }

    if (!action || !['accept', 'decline'].includes(action)) {
      return NextResponse.json(
        { error: 'Action must be "accept" or "decline"' },
        { status: 400 }
      )
    }

    let data, error

    if (action === 'accept') {
      const result = await supabase.rpc('accept_handoff', {
        p_tenant_id: context.tenantId,
        p_handoff_id: handoff_id,
        p_agent_id: context.userId,
      })
      data = result.data
      error = result.error
    } else {
      const result = await supabase.rpc('decline_handoff', {
        p_tenant_id: context.tenantId,
        p_handoff_id: handoff_id,
        p_agent_id: context.userId,
        p_reason: reason || null,
      })
      data = result.data
      error = result.error
    }

    if (error) {
      console.error('Handoff action error:', error)
      return NextResponse.json(
        { error: error instanceof Error ? error.message : 'Unknown error' },
        { status: 500 }
      )
    }

    if (!data?.success) {
      return NextResponse.json(
        { error: data?.error || 'Failed to process handoff' },
        { status: 400 }
      )
    }

    return NextResponse.json({
      success: true,
      session_id: data.session_id,
    })

  } catch (error: unknown) {
    console.error('Handoff API error:', error)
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
