import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseAdminClient } from '@/lib/supabase'
import { withSchemaContext } from '@/lib/api/with-schema-context'

// =====================================================
// RAG Chat API
// POST /api/chat/rag - Chat with knowledge base context
// =====================================================

export const POST = withSchemaContext(async (request, context) => {
  try {
    const supabase = createSupabaseAdminClient()

    if (!context.tenantId || !context.userId) {
      return NextResponse.json(
        { error: 'Tenant and user context required' },
        { status: 400 }
      )
    }

    const { message, session_id, ticket_id } = await request.json()

    if (!message) {
      return NextResponse.json(
        { error: 'Message required' },
        { status: 400 }
      )
    }

    // Call RAG-enhanced chat edge function
    const { data, error } = await supabase.functions.invoke('ai-chat-rag', {
      body: {
        message,
        tenant_id: context.tenantId,
        session_id,
        ticket_id,
        user_id: context.userId,
        channel: 'web',
        analyze_for_ticket: true,
        context: {
          channel: 'web',
          user_role: context.userRole,
          platform: 'web',
          auth_status: 'authenticated',
          contact_tier: 'authenticated',
        },
      },
    })

    if (error) {
      console.error('RAG chat error:', error)
      return NextResponse.json(
        { error: error instanceof Error ? error.message : 'Unknown error' },
        { status: 500 }
      )
    }

    return NextResponse.json(data)

  } catch (error: unknown) {
    console.error('Chat API error:', error)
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
