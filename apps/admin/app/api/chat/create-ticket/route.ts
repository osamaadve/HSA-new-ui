import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseAdminClient, createSupabaseServerClient } from '@/lib/supabase'
import { withSchemaContext } from '@/lib/api/with-schema-context'

// =====================================================
// Create Ticket from Chat API
// POST /api/chat/create-ticket - Create ticket with chat context
// =====================================================

export const POST = withSchemaContext(async (request, context) => {
  try {
    const supabase = createSupabaseAdminClient()
    const serverSupabase = await createSupabaseServerClient()

    if (!context.tenantId || !context.userId) {
      return NextResponse.json(
        { error: 'Tenant and user context required' },
        { status: 400 }
      )
    }

    const {
      session_id,
      subject,
      description,
      priority_id,
      category_id,
      additional_context,
    } = await request.json()

    if (!session_id) {
      return NextResponse.json(
        { error: 'Session ID required' },
        { status: 400 }
      )
    }

    if (!subject || !priority_id || !category_id) {
      return NextResponse.json(
        { error: 'Subject, priority_id, and category_id are required' },
        { status: 400 }
      )
    }

    // Get chat history to include in ticket
    const { data: chatHistory } = await supabase.rpc('get_chat_history', {
      p_tenant_id: context.tenantId,
      p_session_id: session_id,
      p_limit: 50,
    })

    // Build transcript summary
    let transcript = ''
    if (chatHistory && chatHistory.length > 0) {
      transcript = '\n\n---\n**Chat Transcript:**\n\n'
      chatHistory.forEach((msg: any) => {
        const role = msg.role === 'user' ? '👤 Customer' : '🤖 AI Assistant'
        const time = new Date(msg.created_at).toLocaleTimeString()
        transcript += `**${role}** (${time}):\n${msg.content}\n\n`
      })
    }

    // Combine description with transcript
    const fullDescription = (description || '') + (additional_context || '') + transcript

    // Create ticket using existing RPC
    const { data, error } = await serverSupabase.rpc('create_ticket', {
      p_tenant_id: context.tenantId,
      p_ticket_data: {
        subject: subject.trim(),
        description: fullDescription.trim(),
        priority_id,
        category_id,
        requester_id: context.userId,
        source: 'chat',
        chat_session_id: session_id,
        metadata: {
          created_from_chat: true,
          chat_session_id: session_id,
          chat_message_count: chatHistory?.length || 0,
        },
      },
      p_user_id: context.userId,
    })

    if (error) {
      console.error('Ticket creation error:', error)
      return NextResponse.json(
        { error: error.message || 'Failed to create ticket' },
        { status: 500 }
      )
    }

    return NextResponse.json({
      success: true,
      ticket: data,
    })

  } catch (error: any) {
    console.error('Create ticket from chat error:', error)
    return NextResponse.json(
      { error: error.message || 'Internal server error' },
      { status: 500 }
    )
  }
}, {
  requireContext: true,
  validate: false,
  allowedRoles: ['system_admin', 'support_manager', 'support_agent', 'customer'],
})
