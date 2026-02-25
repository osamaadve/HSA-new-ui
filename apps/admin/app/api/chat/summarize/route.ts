import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseAdminClient } from '@/lib/supabase'
import { withSchemaContext } from '@/lib/api/with-schema-context'
import { summarizeConversation, quickSummary } from '@/lib/chat/summarizer'
import { analyzeSessionSentiment } from '@/lib/chat/sentiment'
import { extractEntitiesFromMessages } from '@/lib/chat/entity-extractor'
import { detectSessionLanguage } from '@/lib/chat/language'

// =====================================================
// Chat Summarize API
// POST /api/chat/summarize - Generate conversation summary
// =====================================================

export const POST = withSchemaContext(async (request, context) => {
  try {
    const supabase = createSupabaseAdminClient()

    if (!context.tenantId) {
      return NextResponse.json(
        { error: 'Tenant context required' },
        { status: 400 }
      )
    }

    const { session_id, quick } = await request.json()

    if (!session_id) {
      return NextResponse.json(
        { error: 'session_id required' },
        { status: 400 }
      )
    }

    // Get chat messages
    const { data: messages, error } = await supabase.rpc('get_chat_history', {
      p_tenant_id: context.tenantId,
      p_session_id: session_id,
      p_limit: 50,
    })

    if (error || !messages) {
      return NextResponse.json(
        { error: error?.message || 'Failed to fetch messages' },
        { status: 500 }
      )
    }

    // Get Gemini API key
    const geminiApiKey = process.env.GEMINI_API_KEY
    if (!geminiApiKey) {
      return NextResponse.json(
        { error: 'AI service not configured' },
        { status: 500 }
      )
    }

    // Quick summary mode
    if (quick) {
      const summary = await quickSummary(messages, geminiApiKey)
      return NextResponse.json({ summary })
    }

    // Full analysis
    const [summaryResult, sentimentResult, entities, language] = await Promise.all([
      summarizeConversation(messages, geminiApiKey),
      Promise.resolve(analyzeSessionSentiment(messages)),
      Promise.resolve(extractEntitiesFromMessages(messages)),
      Promise.resolve(detectSessionLanguage(messages)),
    ])

    return NextResponse.json({
      summary: summaryResult,
      sentiment: sentimentResult,
      entities,
      language,
      messageCount: messages.length,
    })

  } catch (error: unknown) {
    console.error('Summarize API error:', error)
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
