import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

/**
 * POST /api/public/chat/stream
 * 
 * Public SSE streaming endpoint for visitor (unauthenticated) web chat.
 * Used by landing page chat widget for progressive response display.
 * 
 * Body: { tenant_id, visitor_id, message, session_id? }
 * Returns: SSE stream with progressive AI response chunks
 */
export async function POST(request: NextRequest) {
    try {
        const { tenant_id, visitor_id, message, session_id } = await request.json()

        if (!tenant_id) {
            return NextResponse.json({ error: 'tenant_id is required' }, { status: 400 })
        }
        if (!visitor_id) {
            return NextResponse.json({ error: 'visitor_id is required' }, { status: 400 })
        }
        if (!message || typeof message !== 'string' || !message.trim()) {
            return NextResponse.json({ error: 'message is required' }, { status: 400 })
        }
        if (message.length > 2000) {
            return NextResponse.json({ error: 'Message too long (max 2000 chars)' }, { status: 400 })
        }

        const supabase = createClient(
            process.env.NEXT_PUBLIC_SUPABASE_URL!,
            process.env.SUPABASE_SERVICE_ROLE_KEY!
        )

        // 1. Check if web chat is enabled for this tenant
        const { data: config, error: configError } = await supabase.rpc('get_web_chat_config', {
            p_tenant_id: tenant_id,
        })

        if (configError || !config?.enabled) {
            return NextResponse.json(
                { error: 'Web chat is not enabled for this tenant' },
                { status: 403 }
            )
        }

        // 2. Get or create web session
        let effectiveSessionId = session_id
        let isNewSession = false

        if (!effectiveSessionId) {
            const { data: sessionData, error: sessionError } = await supabase.rpc('create_web_session', {
                p_tenant_id: tenant_id,
                p_visitor_id: visitor_id,
                p_session_timeout_minutes: config.auth_settings?.session_timeout_minutes || 1440,
            })

            if (sessionError) {
                console.error('Web session creation error:', sessionError)
                return NextResponse.json(
                    { error: 'Failed to create chat session' },
                    { status: 500 }
                )
            }

            const session = Array.isArray(sessionData) ? sessionData[0] : sessionData
            effectiveSessionId = session?.session_id
            isNewSession = session?.is_new_session || false
        }

        if (!effectiveSessionId) {
            return NextResponse.json(
                { error: 'Failed to establish chat session' },
                { status: 500 }
            )
        }

        // 3. Create SSE stream
        const encoder = new TextEncoder()
        const stream = new TransformStream()
        const writer = stream.writable.getWriter()

        const sendEvent = async (data: object) => {
            await writer.write(encoder.encode(`data: ${JSON.stringify(data)}\n\n`))
        }

        // 4. Process in background
        const processChat = async () => {
            try {
                const { data: aiData, error: aiError } = await supabase.functions.invoke('ai-chat-rag', {
                    body: {
                        message: message.trim(),
                        tenant_id,
                        session_id: effectiveSessionId,
                        user_id: `visitor:${visitor_id}`,
                        channel: 'web',
                        analyze_for_ticket: config.auth_settings?.allow_guest_tickets !== false,
                        context: {
                            channel: 'web',
                            platform: 'web',
                            auth_status: 'anonymous',
                            contact_tier: 'anonymous',
                            visitor_id,
                        },
                    },
                })

                if (aiError) {
                    console.error('Visitor AI chat error:', aiError)
                    await sendEvent({ error: 'AI chat service unavailable', done: true })
                    await writer.close()
                    return
                }

                if (aiData?.message) {
                    // Simulate streaming by sending words progressively
                    const words = aiData.message.split(' ')
                    let currentText = ''

                    for (let i = 0; i < words.length; i++) {
                        currentText += (i > 0 ? ' ' : '') + words[i]
                        await sendEvent({
                            text: currentText,
                            done: false,
                        })
                        await new Promise(resolve => setTimeout(resolve, 30))
                    }

                    // Send final event with full data
                    await sendEvent({
                        text: aiData.message,
                        sources: aiData.sources,
                        session_id: effectiveSessionId,
                        is_new_session: isNewSession,
                        ticket_suggestion: aiData.ticket_suggestion,
                        done: true,
                    })
                } else {
                    console.error('AI returned no message for visitor:', aiData)
                    await sendEvent({
                        error: aiData?.error || 'No response from AI',
                        done: true,
                    })
                }

                await writer.close()
            } catch (err: unknown) {
                console.error('Visitor stream error:', err)
                try {
                    await sendEvent({ error: err instanceof Error ? err.message : 'Unknown error', done: true })
                    await writer.close()
                } catch {
                    // Ignore close errors
                }
            }
        }

        processChat()

        return new NextResponse(stream.readable, {
            headers: {
                'Content-Type': 'text/event-stream',
                'Cache-Control': 'no-cache',
                'Connection': 'keep-alive',
            },
        })
    } catch (error) {
        console.error('Public chat stream error:', error)
        return NextResponse.json(
            { error: 'Internal server error' },
            { status: 500 }
        )
    }
}
