import { NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase'
import { withManagerContext } from '@/lib/api/with-schema-context'

// =====================================================
// Conversation Takeover API (Phase 7 — Atomic RPCs)
// =====================================================
// POST   /api/manager/social-conversations/[sessionId]/takeover — Initiate
// DELETE /api/manager/social-conversations/[sessionId]/takeover — Release
// GET    /api/manager/social-conversations/[sessionId]/takeover — Check mode
// =====================================================

export const POST = withManagerContext(async (_request, context, params) => {
  try {
    const supabase = await createSupabaseServerClient()
    if (!context.tenantId || !context.userId) {
      return NextResponse.json({ error: 'Tenant and user context required' }, { status: 400 })
    }

    const resolvedParams = params?.params as { sessionId?: string } | undefined
    const sessionId = resolvedParams?.sessionId
    if (!sessionId) {
      return NextResponse.json({ error: 'Session ID required' }, { status: 400 })
    }

    // Use atomic takeover RPC with concurrency protection
    const { data, error } = await supabase.rpc('takeover_conversation', {
      p_tenant_id: context.tenantId,
      p_session_id: sessionId,
      p_agent_id: context.userId,
      p_timeout_minutes: 60,
    })

    if (error) {
      console.error('Takeover RPC error:', error)
      return NextResponse.json({ error: 'Failed to takeover conversation', details: error.message }, { status: 500 })
    }

    const result = Array.isArray(data) ? data[0] : data

    if (!result?.success) {
      return NextResponse.json({
        success: false,
        error: result?.error_message || 'Takeover failed',
        current_mode: result?.current_mode,
        current_agent_id: result?.current_agent_id,
        current_agent_name: result?.current_agent_name,
      }, { status: 409 }) // Conflict
    }

    return NextResponse.json({
      success: true,
      mode: 'human',
      agent_name: result.current_agent_name,
    })
  } catch (error) {
    console.error('Takeover API error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
})

// Release takeover — resume AI handling
export const DELETE = withManagerContext(async (_request, context, params) => {
  try {
    const supabase = await createSupabaseServerClient()
    if (!context.tenantId || !context.userId) {
      return NextResponse.json({ error: 'Tenant and user context required' }, { status: 400 })
    }

    const resolvedParams = params?.params as { sessionId?: string } | undefined
    const sessionId = resolvedParams?.sessionId
    if (!sessionId) {
      return NextResponse.json({ error: 'Session ID required' }, { status: 400 })
    }

    const { data, error } = await supabase.rpc('release_conversation', {
      p_tenant_id: context.tenantId,
      p_session_id: sessionId,
      p_agent_id: context.userId,
    })

    if (error) {
      console.error('Release RPC error:', error)
      return NextResponse.json({ error: 'Failed to release conversation' }, { status: 500 })
    }

    const result = Array.isArray(data) ? data[0] : data

    if (!result?.success) {
      return NextResponse.json({
        success: false,
        error: result?.error_message || 'Release failed',
      }, { status: 400 })
    }

    return NextResponse.json({ success: true, mode: 'ai' })
  } catch (error) {
    console.error('Release takeover API error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
})

// Check current mode (lightweight)
export const GET = withManagerContext(async (_request, context, params) => {
  try {
    const supabase = await createSupabaseServerClient()
    if (!context.tenantId) {
      return NextResponse.json({ error: 'Tenant context required' }, { status: 400 })
    }

    const resolvedParams = params?.params as { sessionId?: string } | undefined
    const sessionId = resolvedParams?.sessionId
    if (!sessionId) {
      return NextResponse.json({ error: 'Session ID required' }, { status: 400 })
    }

    const { data: mode, error } = await supabase.rpc('get_session_mode', {
      p_tenant_id: context.tenantId,
      p_session_id: sessionId,
    })

    if (error) {
      return NextResponse.json({ error: 'Failed to get mode' }, { status: 500 })
    }

    return NextResponse.json({ mode: mode || 'ai' })
  } catch (error) {
    console.error('Get mode API error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
})
