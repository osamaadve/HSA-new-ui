import { NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase'
import { withManagerContext } from '@/lib/api/with-schema-context'

// =====================================================
// Manager Social Conversation Detail API
// =====================================================
// GET /api/manager/social-conversations/[sessionId] - Get conversation detail + messages
// =====================================================

export const GET = withManagerContext(async (request, context, params) => {
  try {
    const supabase = await createSupabaseServerClient()

    if (!context.tenantId) {
      return NextResponse.json(
        { error: 'Tenant context required' },
        { status: 400 }
      )
    }

    // Extract sessionId from params
    const resolvedParams = params?.params as { sessionId?: string } | undefined
    const sessionId = resolvedParams?.sessionId
    if (!sessionId) {
      return NextResponse.json(
        { error: 'Session ID required' },
        { status: 400 }
      )
    }

    const { searchParams } = new URL(request.url)
    const messageLimit = Math.min(parseInt(searchParams.get('limit') || '100'), 500)
    const messageOffset = parseInt(searchParams.get('offset') || '0')

    // Get conversation detail
    const { data: detail, error: detailError } = await supabase.rpc(
      'get_conversation_detail',
      {
        p_tenant_id: context.tenantId,
        p_session_id: sessionId,
      }
    )

    if (detailError) {
      console.error('Error fetching conversation detail:', detailError)
      return NextResponse.json(
        { error: 'Failed to fetch conversation detail' },
        { status: 500 }
      )
    }

    if (!detail || (Array.isArray(detail) && detail.length === 0)) {
      return NextResponse.json(
        { error: 'Conversation not found' },
        { status: 404 }
      )
    }

    // Get messages
    const { data: messages, error: messagesError } = await supabase.rpc(
      'get_conversation_messages',
      {
        p_tenant_id: context.tenantId,
        p_session_id: sessionId,
        p_limit: messageLimit,
        p_offset: messageOffset,
      }
    )

    if (messagesError) {
      console.error('Error fetching conversation messages:', messagesError)
      return NextResponse.json(
        { error: 'Failed to fetch messages' },
        { status: 500 }
      )
    }

    const conversation = Array.isArray(detail) ? detail[0] : detail

    return NextResponse.json({
      conversation,
      messages: messages || [],
    })
  } catch (error) {
    console.error('Social conversation detail API error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
})
