/**
 * TikTok Webhook Handler
 * 
 * Receives and processes incoming TikTok events:
 * - Comments on videos
 * - Direct messages (when API approved)
 * - Follow events
 * - Authorization revocation
 * 
 * Follows the same pattern as messenger-webhook and telegram-webhook.
 */

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.39.3'
import { corsHeaders } from '../_shared/cors.ts'
import {
    createTikTokProviderFromChannelConfig,
    TikTokWebhookEvent,
    TIKTOK_FALLBACK_MESSAGES,
} from '../_shared/tiktok-providers/mod.ts'

// Environment variables
const SUPABASE_URL = Deno.env.get('SUPABASE_URL') || ''
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || ''

// Initialize Supabase client
const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)

/**
 * Main handler for TikTok webhook
 */
Deno.serve(async (req: Request) => {
    // Handle CORS preflight
    if (req.method === 'OPTIONS') {
        return new Response('ok', { headers: corsHeaders })
    }

    const startTime = Date.now()
    const url = new URL(req.url)
    
    try {
        // Extract tenant_id from query parameter (same pattern as Telegram)
        const tenantId = url.searchParams.get('tenant_id')
        
        if (!tenantId) {
            console.error('[TikTok Webhook] Missing tenant_id parameter')
            return new Response(
                JSON.stringify({ error: 'Missing tenant_id parameter' }),
                { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
            )
        }

        // Handle webhook verification challenge (if TikTok uses one)
        if (req.method === 'GET') {
            const challenge = url.searchParams.get('challenge')
            if (challenge) {
                console.log('[TikTok Webhook] Verification challenge received')
                return new Response(challenge, {
                    status: 200,
                    headers: { ...corsHeaders, 'Content-Type': 'text/plain' }
                })
            }
        }

        // Only accept POST for actual webhooks
        if (req.method !== 'POST') {
            return new Response(
                JSON.stringify({ error: 'Method not allowed' }),
                { status: 405, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
            )
        }

        // Get raw body for signature verification
        const rawBody = await req.text()
        let payload: unknown

        try {
            payload = JSON.parse(rawBody)
        } catch {
            console.error('[TikTok Webhook] Invalid JSON payload')
            return new Response(
                JSON.stringify({ error: 'Invalid JSON' }),
                { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
            )
        }

        console.log('[TikTok Webhook] Received payload:', JSON.stringify(payload).substring(0, 500))

        // Get TikTok configuration for tenant
        const { data: config, error: configError } = await supabase
            .rpc('get_tiktok_config', { p_tenant_id: tenantId })
            .single()

        if (configError || !config) {
            console.error('[TikTok Webhook] Config not found:', configError)
            return new Response(
                JSON.stringify({ error: 'TikTok not configured for this tenant' }),
                { status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
            )
        }

        if (!config.is_enabled) {
            console.log('[TikTok Webhook] Channel is disabled for tenant:', tenantId)
            return new Response(
                JSON.stringify({ status: 'ignored', reason: 'channel_disabled' }),
                { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
            )
        }

        // Create provider instance
        const provider = createTikTokProviderFromChannelConfig({
            provider_type: config.provider_type || 'tiktok_business',
            config: config.config || {},
            webhook_secret: config.webhook_secret,
        })

        if (!provider) {
            console.error('[TikTok Webhook] Failed to create provider')
            return new Response(
                JSON.stringify({ error: 'Provider configuration invalid' }),
                { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
            )
        }

        // Verify webhook signature
        const signature = req.headers.get('x-tiktok-signature') || req.headers.get('x-signature')
        const timestamp = req.headers.get('x-tiktok-timestamp')
        
        if (config.webhook_secret && signature) {
            const isValid = await provider.verifyWebhookSignature(signature, rawBody, timestamp || undefined)
            if (!isValid) {
                console.error('[TikTok Webhook] Invalid signature')
                return new Response(
                    JSON.stringify({ error: 'Invalid signature' }),
                    { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
                )
            }
        }

        // Parse webhook event
        const event = provider.parseWebhookPayload(payload)

        if (!event) {
            console.warn('[TikTok Webhook] Could not parse event')
            return new Response(
                JSON.stringify({ status: 'ignored', reason: 'unparseable_event' }),
                { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
            )
        }

        // Process based on event type
        const schemaName = config.tenant_schema_name as string
        const result = await processEvent(tenantId, schemaName, config, provider, event)

        const duration = Date.now() - startTime
        console.log(`[TikTok Webhook] Processed ${event.type} in ${duration}ms`)

        return new Response(
            JSON.stringify({ status: 'processed', ...result }),
            { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )

    } catch (error) {
        console.error('[TikTok Webhook] Unhandled error:', error)
        return new Response(
            JSON.stringify({ error: 'Internal server error' }),
            { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
    }
})

/**
 * Process a TikTok webhook event
 */
async function processEvent(
    tenantId: string,
    schemaName: string,
    config: Record<string, unknown>,
    provider: ReturnType<typeof createTikTokProviderFromChannelConfig>,
    event: TikTokWebhookEvent
): Promise<{ eventType: string; processed: boolean; details?: unknown }> {
    
    switch (event.type) {
        case 'comment':
        case 'comment.reply':
            return await processCommentEvent(tenantId, schemaName, config, provider, event)
        
        case 'direct_message':
            return await processDirectMessageEvent(tenantId, schemaName, config, provider, event)
        
        case 'follow':
            return await processFollowEvent(tenantId, event)
        
        case 'authorization.revoke':
            return await processAuthorizationRevokeEvent(tenantId, event)
        
        default:
            console.log(`[TikTok Webhook] Unhandled event type: ${event.type}`)
            return { eventType: event.type, processed: false }
    }
}

/**
 * Process a comment event
 */
async function processCommentEvent(
    tenantId: string,
    schemaName: string,
    config: Record<string, unknown>,
    provider: ReturnType<typeof createTikTokProviderFromChannelConfig>,
    event: TikTokWebhookEvent
): Promise<{ eventType: string; processed: boolean; details?: unknown }> {
    
    const comment = event.comment
    if (!comment) {
        return { eventType: event.type, processed: false }
    }

    // Check for duplicate processing
    const messageId = `comment_${comment.commentId}`
    const { data: isProcessed } = await supabase.rpc('check_tiktok_processed', {
        p_tenant_id: tenantId,
        p_message_id: messageId,
    })

    if (isProcessed) {
        console.log('[TikTok Webhook] Comment already processed:', comment.commentId)
        return { eventType: event.type, processed: false, details: { reason: 'duplicate' } }
    }

    // Mark as processed immediately to prevent race conditions
    await supabase.rpc('mark_tiktok_processed', {
        p_tenant_id: tenantId,
        p_message_id: messageId,
        p_contact_id: null,
    })

    // Store the comment
    const { data: commentRecord, error: commentError } = await supabase.rpc('upsert_tiktok_comment', {
        p_tenant_id: tenantId,
        p_comment_id: comment.commentId,
        p_video_id: comment.videoId,
        p_from_open_id: comment.fromOpenId,
        p_from_username: comment.fromUsername || null,
        p_from_display_name: comment.fromDisplayName || null,
        p_message: comment.message,
        p_parent_comment_id: comment.parentCommentId || null,
    })

    if (commentError) {
        console.error('[TikTok Webhook] Failed to store comment:', commentError)
    }

    // Resolve or create contact
    const { data: contactData, error: contactError } = await supabase.rpc('resolve_tiktok_contact', {
        p_tenant_id: tenantId,
        p_open_id: comment.fromOpenId,
        p_username: comment.fromUsername || null,
        p_display_name: comment.fromDisplayName || null,
        p_union_id: comment.fromUnionId || null,
        p_avatar_url: comment.fromAvatarUrl || null,
    })

    if (contactError) {
        console.error('[TikTok Webhook] Failed to resolve contact:', contactError)
        return { eventType: event.type, processed: false, details: { error: contactError.message } }
    }

    const contact = Array.isArray(contactData) ? contactData[0] : contactData

    // Phase 7: Update last_user_message_at for messaging window tracking
    if (contact?.contact_id && schemaName) {
        try {
            await supabase.rpc('execute_sql', {
                sql: `UPDATE ${schemaName}.tiktok_contacts SET last_user_message_at = NOW() WHERE id = $1`,
                params: [contact.contact_id],
            })
        } catch { /* non-critical */ }
    }

    // Create or get session
    const { data: sessionData, error: sessionError } = await supabase.rpc('create_tiktok_session', {
        p_tenant_id: tenantId,
        p_contact_id: contact.contact_id,
        p_session_timeout_minutes: (config.auth_settings as Record<string, unknown>)?.session_timeout_minutes || 30,
    })

    if (sessionError) {
        console.error('[TikTok Webhook] Failed to create session:', sessionError)
    }

    const session = Array.isArray(sessionData) ? sessionData[0] : sessionData

    // Phase 7: Check session mode before AI
    let sessionMode = 'ai'
    if (session?.session_id) {
        try {
            const { data: modeData } = await supabase.rpc('get_session_mode', {
                p_tenant_id: tenantId,
                p_session_id: session.session_id,
            })
            sessionMode = (typeof modeData === 'string' ? modeData : 'ai')
        } catch { /* default to ai */ }
    }

    if (sessionMode === 'human' || sessionMode === 'paused') {
        // Store user message only in human/paused mode (AI won't store it)
        if (session?.session_id && schemaName) {
            try {
                await supabase.rpc('execute_sql', {
                    sql: `INSERT INTO ${schemaName}.chat_messages (session_id, role, content, channel, metadata) VALUES ($1, $2, $3, 'tiktok', $4)`,
                    params: [session.session_id, 'user', comment.message, JSON.stringify({ comment_id: comment.commentId, video_id: comment.videoId })],
                })
            } catch { /* non-critical */ }
        }
        console.log(`[TikTok Webhook] Session in ${sessionMode} mode, stored user msg, skipping AI`)
        return { eventType: event.type, processed: true, details: { skipped: sessionMode + '_mode' } }
    }

    // AI mode: Do NOT store user/assistant messages here — ai-chat-rag stores them

    // Detect contact tier (Layer 1/2/3)
    if (contact.user_id) {
        contact.contact_tier = 'authenticated'
    } else {
        try {
            const { data: tierData } = await supabase.rpc('get_contact_ai_tier', {
                p_tenant_id: tenantId,
                p_platform: 'tiktok',
                p_contact_id: contact.contact_id as string,
            })
            if (tierData?.[0]) {
                contact.contact_tier = 'recognized'
                contact.recognized_tags = tierData[0].member_tags
                contact.recognized_custom_fields = tierData[0].custom_fields
            } else {
                contact.contact_tier = 'anonymous'
            }
        } catch (err) {
            console.warn('[TikTok] Tier detection failed, defaulting to anonymous:', err)
            contact.contact_tier = 'anonymous'
        }
    }

    // Check if auto-reply is enabled
    const authSettings = config.auth_settings as Record<string, unknown> || {}
    const autoReplyEnabled = authSettings.auto_reply_enabled !== false

    if (autoReplyEnabled && provider) {
        // Call AI for response
        try {
            const aiResponse = await callAiChat(tenantId, session?.session_id, comment.message, contact)
            const responseText = aiResponse?.response || aiResponse?.message
            
            if (responseText) {
                // Reply to the comment
                const sendResult = await provider.replyToComment(
                    comment.videoId,
                    comment.commentId,
                    responseText
                )

                if (sendResult.success) {
                    // Update comment with reply
                    await supabase.rpc('update_tiktok_comment_reply', {
                        p_tenant_id: tenantId,
                        p_comment_id: comment.commentId,
                        p_reply_message: responseText,
                        p_reply_comment_id: sendResult.messageId || null,
                    })

                    // Note: ai-chat-rag already stored the assistant message
                    // No duplicate storage needed

                    // Handle ticket creation if suggested
                    if (aiResponse?.ticket_suggestion?.should_create_ticket) {
                        await handleTicketSuggestion(
                            tenantId,
                            schemaName,
                            contact,
                            aiResponse.ticket_suggestion,
                            session?.session_id || null
                        )
                    }
                } else {
                    console.error('[TikTok Webhook] Failed to send reply:', sendResult.error)
                }
            }
        } catch (aiError) {
            console.error('[TikTok Webhook] AI chat error:', aiError)
        }
    }

    // K3: Auto-recognize contact if enabled and currently anonymous
    if (contact.contact_tier === 'anonymous') {
        const autoRecConfig = (config.auth_settings as Record<string, unknown>)?.auto_conversion as Record<string, unknown> | undefined
        const autoRecognize = autoRecConfig?.auto_recognize as Record<string, unknown> | undefined
        if (autoRecognize?.enabled) {
            try {
                const { data: recognized } = await supabase.rpc('evaluate_auto_recognize', {
                    p_tenant_id: tenantId,
                    p_platform: 'tiktok',
                    p_contact_id: contact.contact_id as string,
                    p_config: autoRecognize,
                })
                if (recognized) {
                    console.log(`[TikTok] Auto-recognized contact ${contact.contact_id}`)
                }
            } catch { /* non-critical */ }
        }
    }

    return {
        eventType: event.type,
        processed: true,
        details: {
            commentId: comment.commentId,
            contactId: contact?.contact_id,
            sessionId: session?.session_id,
        },
    }
}

/**
 * Process a direct message event (when API is approved)
 */
async function processDirectMessageEvent(
    tenantId: string,
    schemaName: string,
    config: Record<string, unknown>,
    provider: ReturnType<typeof createTikTokProviderFromChannelConfig>,
    event: TikTokWebhookEvent
): Promise<{ eventType: string; processed: boolean; details?: unknown }> {
    
    const message = event.message
    if (!message) {
        return { eventType: event.type, processed: false }
    }

    // Check for duplicate processing
    const { data: isProcessed } = await supabase.rpc('check_tiktok_processed', {
        p_tenant_id: tenantId,
        p_message_id: message.messageId,
    })

    if (isProcessed) {
        console.log('[TikTok Webhook] Message already processed:', message.messageId)
        return { eventType: event.type, processed: false, details: { reason: 'duplicate' } }
    }

    // Mark as processed
    await supabase.rpc('mark_tiktok_processed', {
        p_tenant_id: tenantId,
        p_message_id: message.messageId,
        p_contact_id: null,
    })

    // Resolve or create contact
    const { data: contactData, error: contactError } = await supabase.rpc('resolve_tiktok_contact', {
        p_tenant_id: tenantId,
        p_open_id: message.senderId,
        p_username: message.senderUsername || null,
        p_display_name: message.senderDisplayName || null,
        p_union_id: message.senderUnionId || null,
        p_avatar_url: message.senderAvatarUrl || null,
    })

    if (contactError) {
        console.error('[TikTok Webhook] Failed to resolve contact:', contactError)
        return { eventType: event.type, processed: false, details: { error: contactError.message } }
    }

    const contact = Array.isArray(contactData) ? contactData[0] : contactData

    // Create or get session
    const { data: sessionData } = await supabase.rpc('create_tiktok_session', {
        p_tenant_id: tenantId,
        p_contact_id: contact.contact_id,
        p_session_timeout_minutes: (config.auth_settings as Record<string, unknown>)?.session_timeout_minutes || 30,
    })

    const session = Array.isArray(sessionData) ? sessionData[0] : sessionData

    // Phase 7: Check session mode before AI (DM handler)
    let dmSessionMode = 'ai'
    if (session?.session_id) {
        try {
            const { data: modeData } = await supabase.rpc('get_session_mode', {
                p_tenant_id: tenantId,
                p_session_id: session.session_id,
            })
            dmSessionMode = (typeof modeData === 'string' ? modeData : 'ai')
        } catch { /* default to ai */ }
    }

    if (dmSessionMode === 'human' || dmSessionMode === 'paused') {
        // Store user message only in human/paused mode
        if (session?.session_id && schemaName) {
            try {
                await supabase.rpc('execute_sql', {
                    sql: `INSERT INTO ${schemaName}.chat_messages (session_id, role, content, channel, metadata) VALUES ($1, $2, $3, 'tiktok', $4)`,
                    params: [session.session_id, 'user', message.text, JSON.stringify({ message_id: message.messageId })],
                })
            } catch { /* non-critical */ }
        }
        console.log(`[TikTok Webhook] DM session in ${dmSessionMode} mode, stored user msg, skipping AI`)
        return { eventType: event.type, processed: true, details: { skipped: dmSessionMode + '_mode' } }
    }

    // AI mode: Do NOT store user/assistant messages here — ai-chat-rag stores them

    // Detect contact tier (Layer 1/2/3)
    if (contact.user_id) {
        contact.contact_tier = 'authenticated'
    } else {
        try {
            const { data: tierData } = await supabase.rpc('get_contact_ai_tier', {
                p_tenant_id: tenantId,
                p_platform: 'tiktok',
                p_contact_id: contact.contact_id as string,
            })
            if (tierData?.[0]) {
                contact.contact_tier = 'recognized'
                contact.recognized_tags = tierData[0].member_tags
                contact.recognized_custom_fields = tierData[0].custom_fields
            } else {
                contact.contact_tier = 'anonymous'
            }
        } catch (err) {
            console.warn('[TikTok] Tier detection failed, defaulting to anonymous:', err)
            contact.contact_tier = 'anonymous'
        }
    }

    // Generate AI response and send DM
    const authSettings = config.auth_settings as Record<string, unknown> || {}
    const autoReplyEnabled = authSettings.auto_reply_enabled !== false

    if (autoReplyEnabled && provider) {
        try {
            const aiResponse = await callAiChat(tenantId, session?.session_id, message.text, contact)
            const responseText = aiResponse?.response || aiResponse?.message
            
            if (responseText) {
                const sendResult = await provider.sendDirectMessage(message.senderId, responseText)

                // Note: ai-chat-rag already stored the assistant message
                // No duplicate storage needed

                // Handle ticket creation if suggested
                if (aiResponse?.ticket_suggestion?.should_create_ticket) {
                    await handleTicketSuggestion(
                        tenantId,
                        schemaName,
                        contact,
                        aiResponse.ticket_suggestion,
                        session?.session_id || null
                    )
                }
            }
        } catch (aiError) {
            console.error('[TikTok Webhook] AI chat error:', aiError)
        }
    }

    // K3: Auto-recognize contact if enabled and currently anonymous (DM handler)
    if (contact.contact_tier === 'anonymous') {
        const autoRecConfig = (config.auth_settings as Record<string, unknown>)?.auto_conversion as Record<string, unknown> | undefined
        const autoRecognize = autoRecConfig?.auto_recognize as Record<string, unknown> | undefined
        if (autoRecognize?.enabled) {
            try {
                const { data: recognized } = await supabase.rpc('evaluate_auto_recognize', {
                    p_tenant_id: tenantId,
                    p_platform: 'tiktok',
                    p_contact_id: contact.contact_id as string,
                    p_config: autoRecognize,
                })
                if (recognized) {
                    console.log(`[TikTok DM] Auto-recognized contact ${contact.contact_id}`)
                }
            } catch { /* non-critical */ }
        }
    }

    return {
        eventType: event.type,
        processed: true,
        details: {
            messageId: message.messageId,
            contactId: contact?.contact_id,
            sessionId: session?.session_id,
        },
    }
}

/**
 * Process a follow event
 */
async function processFollowEvent(
    tenantId: string,
    event: TikTokWebhookEvent
): Promise<{ eventType: string; processed: boolean; details?: unknown }> {
    
    const follow = event.follow
    if (!follow) {
        return { eventType: event.type, processed: false }
    }

    // Create contact for the new follower
    const { data: contactData } = await supabase.rpc('resolve_tiktok_contact', {
        p_tenant_id: tenantId,
        p_open_id: follow.followerOpenId,
        p_username: follow.followerUsername || null,
        p_display_name: null,
        p_union_id: null,
        p_avatar_url: null,
    })

    const contact = Array.isArray(contactData) ? contactData[0] : contactData

    console.log('[TikTok Webhook] New follower:', follow.followerOpenId)

    return {
        eventType: event.type,
        processed: true,
        details: {
            followerOpenId: follow.followerOpenId,
            contactId: contact?.contact_id,
            isNewContact: contact?.is_new_contact,
        },
    }
}

/**
 * Process an authorization revoke event
 */
async function processAuthorizationRevokeEvent(
    tenantId: string,
    event: TikTokWebhookEvent
): Promise<{ eventType: string; processed: boolean; details?: unknown }> {
    
    const auth = event.authorization
    if (!auth) {
        return { eventType: event.type, processed: false }
    }

    console.log('[TikTok Webhook] Authorization revoked for:', auth.openId)

    // Could disable the channel or notify admin
    // For now, just log and return

    return {
        eventType: event.type,
        processed: true,
        details: {
            openId: auth.openId,
            revokedAt: auth.revokedAt,
        },
    }
}

// AI Response type for TikTok
interface TikTokAIResponse {
    response?: string
    message?: string
    ticket_suggestion?: {
        should_create_ticket: boolean
        subject?: string
        description?: string
        category_id?: string
    }
}

/**
 * Call AI chat for generating response
 */
async function callAiChat(
    tenantId: string,
    sessionId: string | null,
    userMessage: string,
    contact: Record<string, unknown>
): Promise<TikTokAIResponse | null> {
    try {
        // Call ai-chat-rag edge function
        const response = await fetch(`${SUPABASE_URL}/functions/v1/ai-chat-rag`, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                tenant_id: tenantId,
                session_id: sessionId,
                user_id: contact.user_id || `tiktok:${contact.contact_id}`,
                message: userMessage,
                channel: 'tiktok',
                context: {
                    channel: 'tiktok',
                    auth_status: contact.auth_status,
                    customer_name: contact.customer_name,
                    contact_tier: contact.contact_tier || 'anonymous',
                    contact_id: contact.contact_id,
                    platform: 'tiktok',
                    recognized_tags: contact.recognized_tags || null,
                    recognized_custom_fields: contact.recognized_custom_fields || null,
                },
                analyze_for_ticket: true,
            }),
        })

        if (!response.ok) {
            console.error('[TikTok Webhook] AI chat failed:', response.status)
            return { response: TIKTOK_FALLBACK_MESSAGES.ar.ai_error }
        }

        return await response.json()
    } catch (error) {
        console.error('[TikTok Webhook] AI chat exception:', error)
        return { response: TIKTOK_FALLBACK_MESSAGES.ar.ai_error }
    }
}

/**
 * Handle ticket suggestion from AI response
 */
async function handleTicketSuggestion(
    tenantId: string,
    schemaName: string,
    contact: Record<string, unknown>,
    suggestion: TikTokAIResponse['ticket_suggestion'],
    sessionId: string | null
): Promise<void> {
    if (!suggestion?.should_create_ticket) return

    try {
        const { data: categories } = await supabase.rpc('execute_sql', {
            sql: `
                SELECT c.id as category_id, p.id as priority_id
                FROM ${schemaName}.ticket_categories c
                CROSS JOIN ${schemaName}.ticket_priorities p
                WHERE c.is_active = true
                ORDER BY p.level ASC
                LIMIT 1
            `,
            params: [],
        })

        if (!categories?.[0]) return

        const ticketData = {
            subject: suggestion.subject || 'تذكرة من تيك توك',
            description: suggestion.description || '',
            category_id: suggestion.category_id || categories[0].category_id,
            priority_id: categories[0].priority_id,
            source: 'tiktok',
            requester_id: contact.user_id || null,
            tiktok_contact_id: contact.contact_id || null,
            chat_session_id: sessionId || null,
        }

        const { data, error } = await supabase.rpc('create_ticket', {
            p_tenant_id: tenantId,
            p_ticket_data: ticketData,
            p_user_id: contact.user_id as string || null,
        })

        if (!error && data?.ticket_number) {
            console.log(`[TikTok Webhook] Created ticket #${data.ticket_number} for contact ${contact.contact_id}`)
        }
    } catch (err) {
        console.error('[TikTok Webhook] Error creating ticket from suggestion:', err)
    }
}
