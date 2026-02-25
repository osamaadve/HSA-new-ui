import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase'
import { withManagerContext } from '@/lib/api/with-schema-context'

// =====================================================
// Manager Conversation Detail API
// =====================================================
// GET /api/manager/conversations/[id] - Get conversation messages
// =====================================================

export const GET = withManagerContext(async (
  request: NextRequest,
  context
) => {
  try {
    const supabase = await createSupabaseServerClient()

    // Extract ID from URL
    const url = new URL(request.url)
    const pathParts = url.pathname.split('/')
    const conversationId = pathParts[pathParts.length - 1]

    if (!context.tenantId || !conversationId) {
      return NextResponse.json(
        { error: 'Tenant context and conversation ID required' },
        { status: 400 }
      )
    }

    // Get ticket messages
    const { data: messages, error: messagesError } = await supabase.rpc(
      'list_ticket_messages',
      {
        p_tenant_id: context.tenantId,
        p_ticket_id: conversationId,
        p_user_id: context.userId,
        p_user_role: 'support_manager',
        p_pagination: { page: 1, limit: 100 }
      }
    )

    if (messagesError) {
      console.error('Error fetching messages:', messagesError)
      return NextResponse.json(
        { error: 'Failed to fetch messages' },
        { status: 500 }
      )
    }

    // Debug logging
    console.log('📩 Raw messages from DB:', JSON.stringify(messages, null, 2))

    // Transform messages to expected format
    const formattedMessages = (messages || []).map((msg: { id: string; content: string; is_internal?: boolean; sender?: { id: string; name: string; role?: string; avatar_url?: string }; created_at: string }) => ({
      id: msg.id,
      content: msg.content,
      is_internal: msg.is_internal || false,
      sender: {
        id: msg.sender?.id || '',
        name: msg.sender?.name || 'غير معروف',
        role: mapSenderRole(msg.sender?.role),
        avatar_url: msg.sender?.avatar_url
      },
      created_at: msg.created_at
    }))

    return NextResponse.json({
      messages: formattedMessages
    })

  } catch (error) {
    console.error('Conversation detail API error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
})

/**
 * Map user role to conversation role
 */
function mapSenderRole(role: string | undefined): 'customer' | 'agent' | 'manager' {
  switch (role) {
    case 'customer':
      return 'customer'
    case 'support_manager':
      return 'manager'
    case 'support_agent':
    default:
      return 'agent'
  }
}
