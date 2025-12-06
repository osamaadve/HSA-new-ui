import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase'
import { withManagerContext } from '@/lib/api/with-schema-context'

// =====================================================
// Manager Conversation Note API
// =====================================================
// POST /api/manager/conversations/[id]/note - Add internal note
// =====================================================

export const POST = withManagerContext(async (
  request: NextRequest,
  context: any
) => {
  try {
    const supabase = await createSupabaseServerClient()

    // Extract ID from URL
    const url = new URL(request.url)
    const pathParts = url.pathname.split('/')
    // URL is /api/manager/conversations/[id]/note
    const conversationId = pathParts[pathParts.length - 2]

    if (!context.tenantId || !conversationId) {
      return NextResponse.json(
        { error: 'Tenant context and conversation ID required' },
        { status: 400 }
      )
    }

    const body = await request.json()
    const { content } = body

    if (!content || content.trim().length === 0) {
      return NextResponse.json(
        { error: 'Note content is required' },
        { status: 400 }
      )
    }

    // Create internal note
    const { data: message, error: messageError } = await supabase.rpc(
      'create_ticket_message',
      {
        p_tenant_id: context.tenantId,
        p_ticket_id: conversationId,
        p_message_data: {
          content: content.trim(),
          message_type: 'internal_note',
          is_internal: true
        },
        p_user_id: context.userId
      }
    )

    if (messageError) {
      console.error('Error creating note:', messageError)
      return NextResponse.json(
        { error: 'Failed to create note' },
        { status: 500 }
      )
    }

    return NextResponse.json({
      success: true,
      message: message
    })

  } catch (error) {
    console.error('Conversation note API error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
})
