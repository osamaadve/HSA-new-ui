import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseAdminClient } from '@/lib/supabase'
import { withSchemaContext } from '@/lib/api/with-schema-context'

// =====================================================
// Chat Message Feedback API
// POST /api/chat/feedback - Submit feedback for a message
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

    const { message_id, feedback } = await request.json()

    if (!message_id) {
      return NextResponse.json(
        { error: 'Message ID required' },
        { status: 400 }
      )
    }

    if (!feedback || !['positive', 'negative'].includes(feedback)) {
      return NextResponse.json(
        { error: 'Valid feedback required (positive or negative)' },
        { status: 400 }
      )
    }

    // Update message feedback via RPC
    const { data, error } = await supabase.rpc('update_message_feedback', {
      p_tenant_id: context.tenantId,
      p_message_id: message_id,
      p_feedback: feedback,
    })

    if (error) {
      console.error('Feedback update error:', error)
      return NextResponse.json(
        { error: error instanceof Error ? error.message : 'Unknown error' },
        { status: 500 }
      )
    }

    if (!data?.success) {
      return NextResponse.json(
        { error: data?.error || 'Failed to update feedback' },
        { status: 400 }
      )
    }

    return NextResponse.json({
      success: true,
      message_id,
      feedback,
    })

  } catch (error: unknown) {
    console.error('Feedback API error:', error)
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
