import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseAdminClient } from '@/lib/supabase'
import { withRateLimit } from '@/lib/security/api-helpers'

/**
 * POST /api/public/chat/stream
 * 
 * Public SSE streaming endpoint for visitor (unauthenticated) web chat.
 * Used by landing page chat widget for progressive response display.
 * 
 * Body: { tenant_id, visitor_id, message, session_id? }
 * Returns: SSE stream with progressive AI response chunks
 */
async function handleChatStream(request: NextRequest) {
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

        const supabase = createSupabaseAdminClient()

        // 1. Check if web chat is enabled for this tenant
        const { data: config, error: configError } = await supabase.rpc('get_web_chat_config', {
            p_tenant_id: tenant_id,
        })

        if (configError) {
            console.error('get_web_chat_config RPC error:', configError)
            return NextResponse.json(
                { error: 'Failed to check chat configuration' },
                { status: 500 }
            )
        }

        if (!config?.enabled) {
            console.warn('Web chat not enabled for tenant:', {
                tenant_id,
                config_enabled: config?.enabled,
                channel_enabled: config?.channel_enabled,
                ai_enabled: config?.ai_enabled,
            })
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

                    // ===== DIRECT TICKET CREATION (mirrors WhatsApp webhook pattern) =====
                    let ticketCreated: { ticket_id: string; ticket_number: number } | null = null

                    if (aiData.ticket_suggestion?.should_create_ticket) {
                        const suggestion = aiData.ticket_suggestion
                        console.log('Web chat: Creating ticket from AI suggestion', {
                            subject: suggestion.subject,
                            category_id: suggestion.category_id || suggestion.subcategory_id,
                            confidence: suggestion.confidence,
                        })

                        try {
                            // Validate required fields
                            if (suggestion.subject && suggestion.description) {
                                const ticketData = {
                                    subject: (suggestion.subject as string).substring(0, 255),
                                    description: `${suggestion.description}\n\n---\n_تم إنشاء هذه التذكرة تلقائياً من محادثة الموقع الإلكتروني_`,
                                    category_id: suggestion.subcategory_id || suggestion.category_id || null,
                                    priority_id: suggestion.priority_id || null,
                                    source: 'web',
                                    chat_session_id: effectiveSessionId,
                                    metadata: {
                                        ai_suggested: true,
                                        visitor_id,
                                        confidence: suggestion.confidence,
                                        problem_summary: suggestion.problem_summary || null,
                                        channel: 'web_landing',
                                    },
                                }

                                const { data: ticketResult, error: ticketError } = await supabase.rpc('create_ticket', {
                                    p_tenant_id: tenant_id,
                                    p_ticket_data: ticketData,
                                    p_user_id: null,
                                })

                                if (ticketError) {
                                    console.error('Web chat: Failed to create ticket:', ticketError)
                                } else if (ticketResult?.success) {
                                    ticketCreated = {
                                        ticket_id: ticketResult.ticket_id,
                                        ticket_number: ticketResult.ticket_number,
                                    }
                                    console.log('Web chat: Ticket created successfully:', ticketCreated)

                                    // Update chat session with ticket reference
                                    try {
                                        // Get tenant schema name
                                        const { data: tenantData } = await supabase
                                            .from('tenants')
                                            .select('schema_name')
                                            .eq('id', tenant_id)
                                            .single()
                                        if (tenantData?.schema_name) {
                                            await supabase.rpc('execute_sql', {
                                                sql: `UPDATE ${tenantData.schema_name}.chat_sessions SET ticket_id = $1, updated_at = NOW() WHERE id = $2`,
                                                params: [ticketResult.ticket_id, effectiveSessionId],
                                            })
                                        }
                                    } catch (updateErr) {
                                        console.warn('Web chat: Failed to update session with ticket_id:', updateErr)
                                    }
                                } else {
                                    console.error('Web chat: create_ticket returned error:', ticketResult?.error)
                                }
                            } else {
                                console.warn('Web chat: Ticket suggestion missing subject/description')
                            }
                        } catch (ticketErr) {
                            console.error('Web chat: Error during ticket creation:', ticketErr)
                        }
                    }

                    // Build final message text — append ticket confirmation if created
                    let finalMessage = aiData.message
                    if (ticketCreated) {
                        finalMessage += `\n\n✅ تم إنشاء تذكرة دعم برقم: ${ticketCreated.ticket_number}\nسنتواصل معك قريباً. شكراً لتواصلك معنا.`
                    }

                    // Send final event with full data
                    await sendEvent({
                        text: finalMessage,
                        sources: aiData.sources,
                        session_id: effectiveSessionId,
                        is_new_session: isNewSession,
                        ticket_suggestion: aiData.ticket_suggestion,
                        ticket_created: ticketCreated,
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

// Rate limit: 20 messages per minute per IP (no CSRF — anonymous visitors)
export const POST = withRateLimit(handleChatStream, {
    limit: 20,
    windowMs: 60 * 1000,
})
