import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

/**
 * POST /api/public/chat/send
 * 
 * Public endpoint for visitor (unauthenticated) web chat.
 * Used by landing page chat widget. Requires tenant_id and visitor_id.
 * 
 * Body: { tenant_id, visitor_id, message, session_id? }
 * Returns: SSE stream with AI response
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

        // 5. Return response with session_id
        return NextResponse.json({
            ...aiData,
            session_id: effectiveSessionId,
            is_new_session: isNewSession,
        })
    } catch (error) {
        console.error('Public chat send error:', error)
        return NextResponse.json(
            { error: 'Internal server error' },
            { status: 500 }
        )
    }
}
