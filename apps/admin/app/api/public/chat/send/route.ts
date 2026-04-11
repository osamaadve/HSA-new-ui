import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseAdminClient } from '@/lib/supabase'
import { withRateLimit } from '@/lib/security/api-helpers'

/**
 * POST /api/public/chat/send
 * 
 * Public endpoint for visitor (unauthenticated) web chat.
 * Used by landing page chat widget. Requires tenant_id and visitor_id.
 * 
 * Body: { tenant_id, visitor_id, message, session_id? }
 * Returns: JSON with AI response
 */
async function handleChatSend(request: NextRequest) {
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

        // 2. Rate limits are enforced by ai-chat-rag (DoS, per-minute, per-hour, per-contact)

        // 3. Get or create web session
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

        // 4. Call ai-chat-rag via edge function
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
            console.error('AI chat error for visitor:', aiError)
            return NextResponse.json(
                { error: 'AI chat service unavailable' },
                { status: 503 }
            )
        }

        // 5. Direct ticket creation if AI suggests it (mirrors WhatsApp webhook pattern)
        let ticketCreated: { ticket_id: string; ticket_number: number } | null = null

        if (aiData?.ticket_suggestion?.should_create_ticket) {
            const suggestion = aiData.ticket_suggestion
            console.log('Web chat (send): Creating ticket from AI suggestion', {
                subject: suggestion.subject,
                category_id: suggestion.category_id || suggestion.subcategory_id,
                confidence: suggestion.confidence,
            })

            try {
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
                        console.error('Web chat (send): Failed to create ticket:', ticketError)
                    } else if (ticketResult?.success) {
                        ticketCreated = {
                            ticket_id: ticketResult.ticket_id,
                            ticket_number: ticketResult.ticket_number,
                        }
                        console.log('Web chat (send): Ticket created successfully:', ticketCreated)

                        // Update chat session with ticket reference
                        try {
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
                            console.warn('Web chat (send): Failed to update session with ticket_id:', updateErr)
                        }
                    } else {
                        console.error('Web chat (send): create_ticket returned error:', ticketResult?.error)
                    }
                }
            } catch (ticketErr) {
                console.error('Web chat (send): Error during ticket creation:', ticketErr)
            }
        }

        // 6. Append ticket confirmation to message if created
        let finalMessage = aiData?.message || ''
        if (ticketCreated) {
            finalMessage += `\n\n✅ تم إنشاء تذكرة دعم برقم: ${ticketCreated.ticket_number}\nسنتواصل معك قريباً. شكراً لتواصلك معنا.`
        }

        // 7. Return response with session_id and ticket info
        return NextResponse.json({
            ...aiData,
            message: finalMessage,
            session_id: effectiveSessionId,
            is_new_session: isNewSession,
            ticket_created: ticketCreated,
        })
    } catch (error) {
        console.error('Public chat send error:', error)
        return NextResponse.json(
            { error: 'Internal server error' },
            { status: 500 }
        )
    }
}

// Rate limit: 20 messages per minute per IP (no CSRF — anonymous visitors)
export const POST = withRateLimit(handleChatSend, {
    limit: 20,
    windowMs: 60 * 1000,
})
