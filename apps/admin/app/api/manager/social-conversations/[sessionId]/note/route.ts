import { NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase'
import { withManagerContext } from '@/lib/api/with-schema-context'

// =====================================================
// Manager Social Conversation Note API
// =====================================================
// POST /api/manager/social-conversations/[sessionId]/note - Add internal note
// =====================================================

export const POST = withManagerContext(async (request, context, params) => {
  try {
    const supabase = await createSupabaseServerClient()

    if (!context.tenantId || !context.userId) {
      return NextResponse.json(
        { error: 'Tenant context and user ID required' },
        { status: 400 }
      )
    }

    const resolvedParams = params?.params as { sessionId?: string } | undefined
    const sessionId = resolvedParams?.sessionId
    if (!sessionId) {
      return NextResponse.json(
        { error: 'Session ID required' },
        { status: 400 }
      )
    }

    const body = await request.json()
    const { content } = body

    if (!content || typeof content !== 'string' || content.trim().length === 0) {
      return NextResponse.json(
        { error: 'Note content is required' },
        { status: 400 }
      )
    }

    const { data: messageId, error } = await supabase.rpc('add_manager_note', {
      p_tenant_id: context.tenantId,
      p_session_id: sessionId,
      p_content: content.trim(),
      p_manager_id: context.userId,
    })

    if (error) {
      console.error('Error adding manager note:', error)
      return NextResponse.json(
        { error: 'Failed to add note' },
        { status: 500 }
      )
    }

    return NextResponse.json({
      success: true,
      message_id: messageId,
    })
  } catch (error) {
    console.error('Manager note API error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
})
