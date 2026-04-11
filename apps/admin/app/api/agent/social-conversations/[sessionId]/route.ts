import { NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase'
import { withAgentContext } from '@/lib/api/with-schema-context'

// =====================================================
// Agent Social Conversation Detail API (Read-Only)
// =====================================================
// GET /api/agent/social-conversations/[sessionId]
// =====================================================

export const GET = withAgentContext(async (request, context, params) => {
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

    const { searchParams } = new URL(request.url)
    const messageLimit = Math.min(parseInt(searchParams.get('limit') || '100'), 500)

    const { data: detail, error: detailError } = await supabase.rpc('get_conversation_detail', {
      p_tenant_id: context.tenantId,
      p_session_id: sessionId,
    })

    if (detailError || !detail || (Array.isArray(detail) && detail.length === 0)) {
      return NextResponse.json({ error: 'Conversation not found' }, { status: 404 })
    }

    const { data: messages, error: messagesError } = await supabase.rpc('get_conversation_messages', {
      p_tenant_id: context.tenantId,
      p_session_id: sessionId,
      p_limit: messageLimit,
      p_offset: 0,
    })

    if (messagesError) {
      return NextResponse.json({ error: 'Failed to fetch messages' }, { status: 500 })
    }

    return NextResponse.json({
      conversation: Array.isArray(detail) ? detail[0] : detail,
      messages: messages || [],
    })
  } catch (error) {
    console.error('Agent conversation detail API error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
})
