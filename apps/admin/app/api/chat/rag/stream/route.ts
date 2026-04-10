import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseAdminClient } from '@/lib/supabase'
import { withSchemaContext } from '@/lib/api/with-schema-context'

// =====================================================
// RAG Chat Streaming API
// POST /api/chat/rag/stream - Stream chat responses via SSE
// =====================================================

export const POST = withSchemaContext(async (request, context) => {
  const supabase = createSupabaseAdminClient()

  if (!context.tenantId || !context.userId) {
    return NextResponse.json(
      { error: 'Tenant and user context required' },
      { status: 400 }
    )
  }

  const { message, session_id, ticket_id, analyze_for_ticket = false } = await request.json()

  if (!message) {
    return NextResponse.json(
      { error: 'Message required' },
      { status: 400 }
    )
  }

  // Create a TransformStream for SSE
  const encoder = new TextEncoder()
  const stream = new TransformStream()
  const writer = stream.writable.getWriter()

  // Helper to send SSE events
  const sendEvent = async (data: object) => {
    await writer.write(encoder.encode(`data: ${JSON.stringify(data)}\n\n`))
  }

  // Process in background
  const processChat = async () => {
    try {
      // Call the streaming edge function with ticket analysis flag
      const { data, error } = await supabase.functions.invoke('ai-chat-rag', {
        body: {
          message,
          tenant_id: context.tenantId,
          session_id,
          ticket_id,
          user_id: context.userId,
          channel: 'web',
          stream: true, // Request streaming response
          analyze_for_ticket, // NEW: Enable ticket analysis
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
        console.error('Edge function error:', error)
        // Try to read the actual error from the response body
        let errorMessage = error.message
        if (error.context?.body) {
          try {
            const responseBody = await error.context.text()
            console.error('Edge function error body:', responseBody)
            const parsed = JSON.parse(responseBody)
            errorMessage = parsed.error || parsed.message || errorMessage
          } catch {
            // Ignore parse errors
          }
        }
        await sendEvent({ error: errorMessage, done: true })
        await writer.close()
        return
      }

      // DEBUG: Log what the edge function returned
      console.log('Edge function response:', JSON.stringify({
        hasMessage: !!data?.message,
        messageLength: data?.message?.length || 0,
        messagePreview: data?.message?.slice(0, 100),
        hasError: !!data?.error,
        error: data?.error,
        sessionId: data?.session_id,
        keys: data ? Object.keys(data) : [],
        // NEW: Log ticket_suggestion details for debugging
        ticketSuggestion: data?.ticket_suggestion ? {
          should_create_ticket: data.ticket_suggestion.should_create_ticket,
          confidence: data.ticket_suggestion.confidence,
          subject: data.ticket_suggestion.subject?.slice(0, 50),
          category_name: data.ticket_suggestion.category_name,
          subcategory_name: data.ticket_suggestion.subcategory_name,
        } : null
      }))

      // If the edge function returns a full response (non-streaming fallback)
      if (data?.message) {
        // Simulate streaming by sending words progressively
        const words = data.message.split(' ')
        let currentText = ''
        
        for (let i = 0; i < words.length; i++) {
          currentText += (i > 0 ? ' ' : '') + words[i]
          await sendEvent({
            text: currentText,
            done: false,
          })
          // Small delay to simulate streaming
          await new Promise(resolve => setTimeout(resolve, 30))
        }

        // Send final event with sources and ticket suggestion
        await sendEvent({
          text: data.message,
          sources: data.sources,
          session_id: data.session_id,
          ticket_suggestion: data.ticket_suggestion, // NEW: Include ticket suggestion
          done: true,
        })
      } else {
        // Edge function returned data but no message - send an error
        console.error('Edge function returned no message:', data)
        await sendEvent({ 
          error: data?.error || 'No response from AI', 
          done: true 
        })
      }

      await writer.close()
    } catch (err: unknown) {
      console.error('Stream error:', err)
      try {
        await sendEvent({ error: err instanceof Error ? err.message : 'Unknown error', done: true })
        await writer.close()
      } catch {
        // Ignore close errors
      }
    }
  }

  // Start processing
  processChat()

  // Return the stream response - cast to NextResponse for type compatibility
  // SSE responses use the same underlying Response interface
  return new NextResponse(stream.readable, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      'Connection': 'keep-alive',
    },
  })
}, {
  requireContext: true,
  validate: false,
  allowedRoles: ['system_admin', 'support_manager', 'support_agent', 'customer'],
})
