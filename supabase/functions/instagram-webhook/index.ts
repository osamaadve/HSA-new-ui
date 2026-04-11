/**
 * Instagram Webhook Edge Function
 * 
 * Receives incoming Instagram DM messages from Meta,
 * processes them through the AI chatbot, and sends responses.
 * 
 * Features:
 * - Webhook signature verification (X-Hub-Signature-256)
 * - Message deduplication
 * - Contact resolution (IGSID)
 * - Story mention and reply handling
 * - Comment handling for private replies
 * - AI chat integration via ai-chat-rag
 * - Graceful degradation with fallback messages
 * - Human agent tag for extended messaging window
 * 
 * Key differences from Messenger:
 * - Uses entry[].messaging[] for DMs (same as Messenger), entry[].changes[] for comments
 * - IGSID instead of PSID
 * - 24h standard window, 7 days with human_agent tag
 * - Rate limit: 100/sec for text messages
 */

import { serve } from 'https://deno.land/std@0.208.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import {
    createInstagramProviderFromChannelConfig,
    sanitizeInstagramContent,
    INSTAGRAM_FALLBACK_MESSAGES,
    type InstagramProvider,
    type InstagramWebhookEvent,
    type InstagramProviderType,
} from '../_shared/instagram-providers/mod.ts'

// =====================================================
// CONFIGURATION
// =====================================================

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
const AI_CHAT_RAG_URL = `${SUPABASE_URL}/functions/v1/ai-chat-rag`

// Session timeout in minutes (24h = matches Instagram free messaging window)
const SESSION_TIMEOUT_MINUTES = 1440

// Rate limiting configuration (Instagram is very generous: 100/sec)
const RATE_LIMIT_MESSAGES = 20       // Max messages per window
const RATE_LIMIT_WINDOW_MS = 60000   // 1 minute window

// In-memory rate limiter (per contact)
const rateLimitMap = new Map<string, { count: number; windowStart: number }>()

// =====================================================
// CORS HEADERS
// =====================================================

const corsHeaders = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-hub-signature-256',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
}

// =====================================================
// MAIN HANDLER
// =====================================================

serve(async (req) => {
    // Handle CORS preflight
    if (req.method === 'OPTIONS') {
        return new Response(null, { headers: corsHeaders })
    }

    // Handle Meta webhook verification (GET request)
    if (req.method === 'GET') {
        return handleVerificationChallenge(req)
    }

    // Only accept POST requests for webhook events
    if (req.method !== 'POST') {
        return new Response('Method not allowed', { status: 405, headers: corsHeaders })
    }

    const startTime = Date.now()

    console.log('=== Instagram Webhook POST Received ===')
    console.log('Headers:', {
        'x-hub-signature-256': req.headers.get('x-hub-signature-256') ? 'present' : 'missing',
        'user-agent': req.headers.get('user-agent'),
        'content-type': req.headers.get('content-type'),
    })

    try {
        // Get raw body for signature verification
        const rawBody = await req.text()
        console.log('[Instagram] Raw body received, length:', rawBody.length)

        // Parse body
        let payload: unknown
        try {
            payload = JSON.parse(rawBody)
        } catch {
            console.error('[Instagram] Invalid JSON payload')
            return new Response('Invalid JSON', { status: 400, headers: corsHeaders })
        }

        // Validate object type is 'instagram'
        const p = payload as { object?: string }
        if (p.object !== 'instagram') {
            console.warn('[Instagram] Not an Instagram webhook:', p.object)
            return new Response('Not Instagram', { status: 400, headers: corsHeaders })
        }

        // Extract Instagram Business Account ID from payload
        const accountId = extractInstagramAccountId(payload)
        if (!accountId) {
            console.warn('[Instagram] No account ID in webhook payload')
            return new Response('Missing account ID', { status: 400, headers: corsHeaders })
        }

        // Initialize Supabase client
        const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)

        // Get tenant from Instagram Business Account ID
        const tenantInfo = await getTenantFromAccountId(supabase, accountId)
        if (!tenantInfo) {
            console.error('[Instagram] Tenant not found for account:', accountId)
            return new Response('Tenant not found', { status: 404, headers: corsHeaders })
        }

        const { tenantId, schemaName, channelConfig } = tenantInfo

        // Create provider from channel config
        const provider = createInstagramProviderFromChannelConfig(channelConfig)
        if (!provider) {
            console.error('[Instagram] Failed to create provider for tenant:', tenantId)
            return new Response('Provider not configured', { status: 500, headers: corsHeaders })
        }

        // Verify webhook signature
        const signature = req.headers.get('x-hub-signature-256')
        if (!await provider.verifyWebhookSignature(signature, rawBody)) {
            console.error('SECURITY: Invalid Instagram webhook signature', {
                tenantId,
                accountId,
                ip: req.headers.get('x-forwarded-for'),
            })
            return new Response('Unauthorized', { status: 401, headers: corsHeaders })
        }

        // Parse webhook event
        const event = provider.parseWebhookPayload(payload)
        if (!event) {
            // Not a message event we care about, acknowledge and return
            return new Response(JSON.stringify({ status: 'ignored' }), {
                headers: { ...corsHeaders, 'Content-Type': 'application/json' },
            })
        }

        // For message events: check dedup BEFORE returning 200 OK
        if (event.type === 'message' || event.type === 'story_reply') {
            const messageId = event.message?.messageId
            if (messageId) {
                const isDuplicate = await checkMessageProcessed(supabase, tenantId, messageId)
                if (isDuplicate) {
                    console.log('[Instagram] Duplicate message ignored:', messageId)
                    return new Response(JSON.stringify({ status: 'duplicate' }), {
                        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
                    })
                }
                // Mark as processed IMMEDIATELY before returning 200
                await markMessageProcessed(supabase, tenantId, messageId, event.message?.senderId || 'unknown')
                console.log('[Instagram] Message marked as processed:', messageId)
            }
        }

        // ─── RESPOND TO META IMMEDIATELY ───
        // Meta has a ~20s webhook timeout. AI processing takes 40+ seconds.
        // We MUST return 200 OK now and process in the background.
        // Supabase Edge Functions continue running after Response is returned.
        console.log('[Instagram] Responding 200 OK to Meta immediately, processing in background...', {
            tenantId,
            eventType: event.type,
        })

        // Fire off heavy processing in background (DO NOT await)
        const processingPromise = processWebhookEvent(
            supabase, provider, tenantId, schemaName, event, channelConfig, startTime
        ).catch(error => {
            console.error('[Instagram] Background processing error:', error)
        })

        // Use EdgeRuntime.waitUntil if available to keep function alive
        try {
            // deno-lint-ignore no-explicit-any
            const runtime = (globalThis as any).EdgeRuntime
            if (runtime?.waitUntil) {
                runtime.waitUntil(processingPromise)
            }
        } catch { /* EdgeRuntime not available, promise will still run */ }

        return new Response(JSON.stringify({ status: 'ok' }), {
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        })

    } catch (error) {
        console.error('[Instagram] Webhook handler error:', error)
        return new Response(
            JSON.stringify({ error: 'Internal server error' }),
            { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
    }
})

// =====================================================
// BACKGROUND EVENT PROCESSING
// =====================================================

/**
 * Process webhook event in the background.
 * This runs AFTER we've already returned 200 OK to Meta.
 */
async function processWebhookEvent(
    supabase: ReturnType<typeof createClient>,
    provider: InstagramProvider,
    tenantId: string,
    schemaName: string,
    event: InstagramWebhookEvent,
    channelConfig: ChannelConfig,
    startTime: number
): Promise<void> {
    try {
        switch (event.type) {
            case 'message':
                await handleMessageEvent(supabase, provider, tenantId, schemaName, event, channelConfig)
                break

            case 'message.media':
                await handleMediaMessageEvent(provider, event)
                break

            case 'story_mention':
                await handleStoryMentionEvent(supabase, provider, tenantId, schemaName, event, channelConfig)
                break

            case 'story_reply':
                await handleMessageEvent(supabase, provider, tenantId, schemaName, event, channelConfig)
                break

            case 'comment':
                await handleCommentEvent(supabase, provider, tenantId, schemaName, event, channelConfig)
                break

            case 'message.delivery':
                await handleDeliveryEvent(supabase, schemaName, event)
                break

            case 'message.read':
                await handleReadEvent(supabase, schemaName, event)
                break

            case 'messaging_postback':
                await handlePostbackEvent(supabase, provider, tenantId, schemaName, event, channelConfig)
                break

            default:
                console.log('[Instagram] Unhandled event type:', event.type)
        }

        const duration = Date.now() - startTime
        console.log(`[Instagram] Background processing completed in ${duration}ms`, { tenantId, eventType: event.type })
    } catch (error) {
        console.error('[Instagram] Error in background processing:', error)
    }
}

// =====================================================
// VERIFICATION CHALLENGE
// =====================================================

async function handleVerificationChallenge(req: Request): Promise<Response> {
    const url = new URL(req.url)
    const mode = url.searchParams.get('hub.mode')
    const token = url.searchParams.get('hub.verify_token')
    const challenge = url.searchParams.get('hub.challenge')

    console.log('[Instagram] Webhook verification attempt:', { mode, token: token ? 'provided' : 'missing' })

    if (mode === 'subscribe' && challenge) {
        // Initialize Supabase to get verify token from config
        const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)

        // Get all tenants and check their verify tokens
        const { data: tenants } = await supabase
            .from('tenants')
            .select('id, schema_name')
            .eq('status', 'active')

        if (tenants) {
            for (const tenant of tenants) {
                try {
                    // Get Instagram config for this tenant
                    const { data: configs } = await supabase.rpc('get_instagram_config', {
                        p_tenant_id: tenant.id
                    })

                    if (configs && configs.length > 0) {
                        const config = configs[0]
                        const configuredToken = config.config?.verify_token ||
                            config.config?.verifyToken ||
                            config.webhook_secret

                        console.log('[Instagram] Checking tenant:', tenant.schema_name, 'Token match:', configuredToken === token)

                        if (configuredToken && configuredToken === token) {
                            console.log('✓ Instagram webhook verified for tenant:', tenant.schema_name)
                            return new Response(challenge, {
                                status: 200,
                                headers: { 'Content-Type': 'text/plain' }
                            })
                        }
                    }
                } catch (error) {
                    console.error('[Instagram] Error checking tenant:', tenant.schema_name, error)
                }
            }
        }

        console.error('✗ Instagram webhook verification failed: token mismatch')
        return new Response('Forbidden', { status: 403 })
    }

    return new Response('Bad Request', { status: 400 })
}

// =====================================================
// MESSAGE HANDLING
// =====================================================

async function handleMessageEvent(
    supabase: ReturnType<typeof createClient>,
    provider: InstagramProvider,
    tenantId: string,
    schemaName: string,
    event: InstagramWebhookEvent,
    channelConfig: ChannelConfig
): Promise<void> {
    const message = event.message!

    // Check if integration is enabled
    if (channelConfig.is_enabled === false) {
        console.log('[Instagram] Integration disabled for tenant:', tenantId)
        return
    }

    // Dedup already checked and marked in the main handler before returning 200 OK.
    // Just a safety re-check here (e.g. for story_reply events routed here).
    // No need to mark again.

    // Rate limiting check
    const isRateLimited = checkRateLimit(message.senderId)
    if (isRateLimited) {
        console.log('[Instagram] Rate limit exceeded for:', message.senderId)
        await provider.sendTextMessage(
            message.senderId,
            'عذراً، أنت ترسل رسائل بسرعة كبيرة. يرجى الانتظار لحظة ثم المحاولة مرة أخرى.'
        )
        return
    }

    // Sanitize message content
    const sanitizedText = sanitizeInstagramContent(message.text)
    if (!sanitizedText.trim()) {
        console.log('[Instagram] Empty message ignored after sanitization')
        return
    }

    // Get sender name: prefer Profile API, fallback to Conversations API
    let senderUsername: string | undefined
    let senderDisplayName: string | undefined

    // 1) Try Graph API Profile endpoint (may fail with 403 if permissions missing)
    if (provider.getSenderProfile) {
        const profile = await provider.getSenderProfile(message.senderId)
        if (profile) {
            senderUsername = profile.username
            if (profile.name) {
                senderDisplayName = profile.name
                console.log('[Instagram] Got sender name from Profile API:', senderDisplayName)
            }
        }
    }

    // 2) If Profile API failed, try Conversations API as fallback
    if (!senderDisplayName && provider.getSenderNameFromConversation) {
        const convResult = await provider.getSenderNameFromConversation(message.senderId)
        if (convResult?.name) {
            senderDisplayName = convResult.name
            console.log('[Instagram] Got sender name from Conversations API:', senderDisplayName)
        }
    }

    // 3) If still no display name, use username as fallback
    if (!senderDisplayName && senderUsername) {
        senderDisplayName = senderUsername
        console.log('[Instagram] Using username as display name:', senderDisplayName)
    }

    // Resolve contact (now passing display_name)
    const contact = await resolveInstagramContact(supabase, tenantId, message.senderId, senderUsername, senderDisplayName)
    if (!contact) {
        console.error('[Instagram] Failed to resolve contact:', message.senderId)
        await sendFallbackMessage(provider, message.senderId, 'ai_error')
        return
    }

    // Auto-add new contacts to configured broadcast lists
    if (contact.is_new_contact) {
        try {
            await supabase.rpc('auto_add_contact_to_lists', {
                p_tenant_id: tenantId,
                p_platform: 'instagram',
                p_contact_id: contact.contact_id,
                p_display_name: senderDisplayName || senderUsername || null,
            })
        } catch { /* non-critical - don't block message processing */ }
    }

    // Phase 7: Update last_user_message_at for messaging window tracking
    try {
        await supabase.rpc('execute_sql', {
            sql: `UPDATE ${schemaName}.instagram_contacts SET last_user_message_at = NOW() WHERE id = $1`,
            params: [contact.contact_id],
        })
    } catch { /* non-critical */ }

    // Get or create chat session
    const sessionTimeout = channelConfig.auth_settings?.session_timeout_minutes || SESSION_TIMEOUT_MINUTES
    const session = await getOrCreateSession(supabase, tenantId, contact.contact_id, sessionTimeout, 'instagram')
    if (!session) {
        console.error('[Instagram] Failed to get/create session')
        await sendFallbackMessage(provider, message.senderId, 'ai_error')
        return
    }

    // Phase 7: Check session mode before AI — skip AI if human has taken over
    const sessionMode = await getSessionMode(supabase, tenantId, session.session_id)
    if (sessionMode === 'human') {
        // Store user message only in human mode (AI won't store it)
        await storeMessage(supabase, schemaName, {
            sessionId: session.session_id, role: 'user', content: sanitizedText,
            externalMessageId: message.messageId, channel: 'instagram',
        })
        console.log('[Instagram] Session in HUMAN mode, stored user msg, skipping AI for session:', session.session_id)
        if (provider.sendAction) { await provider.sendAction(message.senderId, 'mark_seen') }
        return
    }
    if (sessionMode === 'paused') {
        await storeMessage(supabase, schemaName, {
            sessionId: session.session_id, role: 'user', content: sanitizedText,
            externalMessageId: message.messageId, channel: 'instagram',
        })
        console.log('[Instagram] Session PAUSED, stored user msg, skipping AI for session:', session.session_id)
        return
    }

    // AI mode: Do NOT store user/assistant messages here — ai-chat-rag stores them

    // Detect contact tier (Layer 1/2/3)
    let contactTier = 'anonymous'
    let recognizedTags: unknown = null
    let recognizedCustomFields: unknown = null
    if (contact.user_id) {
        contactTier = 'authenticated'
    } else {
        try {
            const { data: tierData } = await supabase.rpc('get_contact_ai_tier', {
                p_tenant_id: tenantId,
                p_platform: 'instagram',
                p_contact_id: contact.contact_id,
            })
            if (tierData?.[0]) {
                contactTier = 'recognized'
                recognizedTags = tierData[0].member_tags
                recognizedCustomFields = tierData[0].custom_fields
            }
        } catch (err) {
            console.warn('Instagram: Tier detection failed, defaulting to anonymous:', err)
        }
    }

    // Build context for AI
    const context = buildAIContext(contact, session, channelConfig, message)
    context.contact_tier = contactTier
    context.contact_id = contact.contact_id
    context.platform = 'instagram'
    if (recognizedTags) context.recognized_tags = recognizedTags
    if (recognizedCustomFields) context.recognized_custom_fields = recognizedCustomFields

    // Call AI chat RAG
    const effectiveUserId = contact.user_id || `instagram:${contact.contact_id}`

    // Send typing indicator while AI is processing
    if (provider.sendAction) {
        await provider.sendAction(message.senderId, 'mark_seen')
        await provider.sendAction(message.senderId, 'typing_on')
    }

    let aiResponse: AIResponse
    try {
        aiResponse = await callAIChatRag(
            tenantId,
            session.session_id,
            effectiveUserId,
            sanitizedText,
            context
        )
    } catch (error) {
        console.error('[Instagram] AI chat error:', error)
        if (provider.sendAction) {
            await provider.sendAction(message.senderId, 'typing_off')
        }
        await sendFallbackMessage(provider, message.senderId, 'ai_error')
        await createEscalationTicket(supabase, schemaName, contact, sanitizedText, error, tenantId, 'instagram')
        return
    }

    // Turn off typing indicator
    if (provider.sendAction) {
        await provider.sendAction(message.senderId, 'typing_off')
    }

    // Validate AI response
    const responseText = aiResponse.response || aiResponse.message || aiResponse.text || ''
    if (!responseText) {
        console.error('[Instagram] AI response empty')
        await sendFallbackMessage(provider, message.senderId, 'ai_error')
        return
    }

    console.log('[Instagram] Sending AI response:', { to: message.senderId, textLength: responseText.length })

    // Send AI response to user
    const sendResult = await provider.sendTextMessage(message.senderId, responseText)

    if (!sendResult.success) {
        console.error('[Instagram] Failed to send AI response:', sendResult.error)
    }

    // Note: ai-chat-rag already stored the assistant message — just update delivery status
    if (sendResult.messageId) {
        try {
            await supabase.rpc('execute_sql', {
                sql: `UPDATE ${schemaName}.chat_messages 
                      SET external_message_id = $1, delivery_status = $2
                      WHERE session_id = $3 AND role = 'assistant' 
                      AND external_message_id IS NULL
                      ORDER BY created_at DESC LIMIT 1`,
                params: [sendResult.messageId, sendResult.success ? 'sent' : 'failed', session.session_id],
            })
        } catch { /* non-critical */ }
    }

    // Handle ticket creation if suggested
    if (aiResponse.ticket_suggestion?.should_create_ticket) {
        await handleTicketSuggestion(
            supabase,
            schemaName,
            tenantId,
            contact,
            aiResponse.ticket_suggestion,
            provider,
            message.senderId,
            session.session_id,
            channelConfig
        )
    }

    // Auto-tag contact interests from AI response
    if (aiResponse.detected_interests && Array.isArray(aiResponse.detected_interests)) {
        for (const interest of aiResponse.detected_interests) {
            try {
                await supabase.rpc('tag_contact_interest', {
                    p_tenant_id: tenantId,
                    p_platform: 'instagram',
                    p_contact_id: contact.contact_id,
                    p_interest_type: interest.type || 'topic',
                    p_reference_id: interest.reference_id || null,
                    p_reference_name: interest.name || null,
                    p_confidence: interest.confidence || 0.7,
                    p_source: 'ai_chat',
                    p_session_id: session.session_id,
                })
            } catch { /* non-critical */ }
        }
    }

    // K3: Auto-recognize contact if enabled and currently anonymous
    if (contactTier === 'anonymous') {
        const autoRecConfig = (channelConfig.auth_settings as Record<string, unknown>)?.auto_conversion as Record<string, unknown> | undefined
        const autoRecognize = autoRecConfig?.auto_recognize as Record<string, unknown> | undefined
        if (autoRecognize?.enabled) {
            try {
                const { data: recognized } = await supabase.rpc('evaluate_auto_recognize', {
                    p_tenant_id: tenantId,
                    p_platform: 'instagram',
                    p_contact_id: contact.contact_id,
                    p_config: autoRecognize,
                })
                if (recognized) {
                    console.log(`Instagram: Auto-recognized contact ${contact.contact_id}`)
                }
            } catch { /* non-critical */ }
        }
    }
}

// =====================================================
// STORY MENTION HANDLING
// =====================================================

async function handleStoryMentionEvent(
    supabase: ReturnType<typeof createClient>,
    provider: InstagramProvider,
    tenantId: string,
    schemaName: string,
    event: InstagramWebhookEvent,
    channelConfig: ChannelConfig
): Promise<void> {
    const message = event.message!

    console.log('[Instagram] Story mention received:', {
        senderId: message.senderId,
        storyId: message.storyId,
    })

    // Resolve contact
    const contact = await resolveInstagramContact(supabase, tenantId, message.senderId)
    if (!contact) {
        console.error('[Instagram] Failed to resolve contact for story mention')
        return
    }

    // Get or create session
    const session = await getOrCreateSession(supabase, tenantId, contact.contact_id, SESSION_TIMEOUT_MINUTES, 'instagram')
    if (!session) return

    // Store as a message with story context
    await storeMessage(supabase, schemaName, {
        sessionId: session.session_id,
        role: 'user',
        content: `[Story Mention] User mentioned you in their story`,
        externalMessageId: message.messageId,
        channel: 'instagram',
        metadata: {
            isStoryMention: true,
            storyId: message.storyId,
            storyUrl: message.storyUrl,
        },
    })

    // Send thank you message
    const thankYouMessage = channelConfig.config?.story_mention_reply as string ||
        'شكراً لمشاركتنا في قصتك! 🙏 نحن سعداء أن نكون جزءاً من يومك.'

    await provider.sendTextMessage(message.senderId, thankYouMessage)
}

// =====================================================
// COMMENT HANDLING (for Private Replies)
// =====================================================

async function handleCommentEvent(
    supabase: ReturnType<typeof createClient>,
    provider: InstagramProvider,
    tenantId: string,
    schemaName: string,
    event: InstagramWebhookEvent,
    channelConfig: ChannelConfig
): Promise<void> {
    const comment = event.comment!

    console.log('[Instagram] Comment received:', {
        commentId: comment.commentId,
        mediaId: comment.mediaId,
        from: comment.from.id,
        text: comment.text.substring(0, 50),
    })

    // Check if private replies are enabled
    if (channelConfig.config?.enable_private_replies !== true) {
        console.log('[Instagram] Private replies disabled for tenant:', tenantId)
        return
    }

    // Check if we already replied to this comment
    const alreadyReplied = await checkPrivateReplySent(supabase, tenantId, comment.commentId)
    if (alreadyReplied) {
        console.log('[Instagram] Already replied to comment:', comment.commentId)
        return
    }

    // Check if comment matches trigger criteria (if configured)
    const triggerKeywords = channelConfig.config?.private_reply_triggers as string[] | undefined
    if (triggerKeywords && triggerKeywords.length > 0) {
        const commentLower = comment.text.toLowerCase()
        const matchesTrigger = triggerKeywords.some(kw => commentLower.includes(kw.toLowerCase()))
        if (!matchesTrigger) {
            console.log('[Instagram] Comment does not match trigger keywords')
            return
        }
    }

    // Resolve contact
    const contact = await resolveInstagramContact(supabase, tenantId, comment.from.id, comment.from.username)
    if (!contact) {
        console.error('[Instagram] Failed to resolve contact for comment')
        return
    }

    // Send private reply
    const privateReplyMessage = channelConfig.config?.private_reply_message as string ||
        'مرحباً! شكراً على تعليقك. كيف يمكنني مساعدتك؟ 😊'

    if (provider.sendPrivateReply) {
        const result = await provider.sendPrivateReply(comment.commentId, privateReplyMessage)

        if (result.success) {
            // Mark as replied
            await markPrivateReplySent(supabase, tenantId, comment.commentId, comment.mediaId, contact.contact_id, result.messageId!)
            console.log('[Instagram] Private reply sent to comment:', comment.commentId)
        } else {
            console.error('[Instagram] Failed to send private reply:', result.error)
        }
    }
}

// =====================================================
// MEDIA, DELIVERY, READ EVENTS
// =====================================================

async function handleMediaMessageEvent(
    provider: InstagramProvider,
    event: InstagramWebhookEvent
): Promise<void> {
    const message = event.message!

    console.log('[Instagram] Media message received:', {
        senderId: message.senderId,
        mediaType: message.mediaType,
    })

    // Send acknowledgment for media messages
    const ackMessage = 'شكراً على الملف! سأقوم بمراجعته. كيف يمكنني مساعدتك اليوم؟'
    await provider.sendTextMessage(message.senderId, ackMessage)
}

async function handleDeliveryEvent(
    supabase: ReturnType<typeof createClient>,
    schemaName: string,
    event: InstagramWebhookEvent
): Promise<void> {
    // Log delivery status (could update message status in DB if needed)
    console.log('[Instagram] Delivery event:', {
        messageIds: event.delivery?.messageIds,
        watermark: event.delivery?.watermark,
    })
}

async function handleReadEvent(
    supabase: ReturnType<typeof createClient>,
    schemaName: string,
    event: InstagramWebhookEvent
): Promise<void> {
    // Log read status (could update message status in DB if needed)
    console.log('[Instagram] Read event:', {
        watermark: event.read?.watermark,
    })
}

// =====================================================
// POSTBACK HANDLING (Button Clicks)
// =====================================================

async function handlePostbackEvent(
    supabase: ReturnType<typeof createClient>,
    provider: InstagramProvider,
    tenantId: string,
    schemaName: string,
    event: InstagramWebhookEvent,
    channelConfig: ChannelConfig
): Promise<void> {
    const message = event.message
    const postback = event.postback!

    console.log('[Instagram] Postback received:', {
        senderId: message?.senderId,
        payload: postback.payload,
    })

    // Handle postback based on payload
    // Similar to Messenger postback handling
}

// =====================================================
// HELPER FUNCTIONS
// =====================================================

/**
 * Check if sender is rate limited
 */
function checkRateLimit(senderId: string): boolean {
    const now = Date.now()
    const entry = rateLimitMap.get(senderId)

    if (!entry) {
        rateLimitMap.set(senderId, { count: 1, windowStart: now })
        return false
    }

    if (now - entry.windowStart < RATE_LIMIT_WINDOW_MS) {
        entry.count++
        if (entry.count > RATE_LIMIT_MESSAGES) {
            return true
        }
        return false
    }

    rateLimitMap.set(senderId, { count: 1, windowStart: now })
    return false
}

function extractInstagramAccountId(payload: unknown): string | null {
    const p = payload as { entry?: Array<{ id: string }> }
    return p.entry?.[0]?.id || null
}

interface TenantInfo {
    tenantId: string
    schemaName: string
    channelConfig: ChannelConfig
}

interface ChannelConfig {
    provider_type: InstagramProviderType
    config: Record<string, unknown>
    webhook_secret?: string
    is_enabled?: boolean
    auth_settings?: {
        session_timeout_minutes?: number
    }
}

async function getTenantFromAccountId(
    supabase: ReturnType<typeof createClient>,
    accountId: string
): Promise<TenantInfo | null> {
    // Find tenant by Instagram Business Account ID
    const { data, error } = await supabase.rpc('get_instagram_channel_by_account_id', {
        p_instagram_business_account_id: accountId,
    })

    if (error) {
        console.error('[Instagram] Error getting tenant from account ID:', error)
        return null
    }

    if (data && data.length > 0) {
        const channel = data[0]
        return {
            tenantId: channel.tenant_id,
            schemaName: channel.tenant_schema_name,
            channelConfig: {
                provider_type: channel.provider_type,
                config: channel.config,
                webhook_secret: channel.webhook_secret,
                auth_settings: channel.auth_settings,
                is_enabled: channel.is_enabled,
            },
        }
    }

    return null
}

async function checkMessageProcessed(
    supabase: ReturnType<typeof createClient>,
    tenantId: string,
    messageId: string
): Promise<boolean> {
    const { data } = await supabase.rpc('check_instagram_processed', {
        p_tenant_id: tenantId,
        p_message_id: messageId,
    })
    return data === true
}

async function markMessageProcessed(
    supabase: ReturnType<typeof createClient>,
    tenantId: string,
    messageId: string,
    contactId: string
): Promise<void> {
    await supabase.rpc('mark_instagram_processed', {
        p_tenant_id: tenantId,
        p_message_id: messageId,
        p_contact_id: contactId,
    })
}

async function checkPrivateReplySent(
    supabase: ReturnType<typeof createClient>,
    tenantId: string,
    commentId: string
): Promise<boolean> {
    const { data } = await supabase.rpc('check_private_reply_sent', {
        p_tenant_id: tenantId,
        p_comment_id: commentId,
    })
    return data === true
}

async function markPrivateReplySent(
    supabase: ReturnType<typeof createClient>,
    tenantId: string,
    commentId: string,
    mediaId: string,
    contactId: string,
    messageId: string
): Promise<void> {
    await supabase.rpc('mark_private_reply_sent', {
        p_tenant_id: tenantId,
        p_comment_id: commentId,
        p_media_id: mediaId,
        p_contact_id: contactId,
        p_message_id: messageId,
    })
}

interface ContactInfo {
    contact_id: string
    user_id: string | null
    auth_status: string
    customer_name: string | null
    customer_email: string | null
    recent_tickets: unknown[]
    is_new_contact: boolean
    current_session_id: string | null
}

async function resolveInstagramContact(
    supabase: ReturnType<typeof createClient>,
    tenantId: string,
    igsid: string,
    username?: string,
    displayName?: string
): Promise<ContactInfo | null> {
    const { data, error } = await supabase.rpc('resolve_instagram_contact', {
        p_tenant_id: tenantId,
        p_igsid: igsid,
        p_username: username,
        p_display_name: displayName,
    })

    if (error) {
        console.error('[Instagram] Error resolving contact:', error)
        return null
    }

    return data?.[0] || null
}

// Phase 7: Get session mode (ai/human/paused)
async function getSessionMode(
    supabase: ReturnType<typeof createClient>,
    tenantId: string,
    sessionId: string
): Promise<string> {
    try {
        const { data } = await supabase.rpc('get_session_mode', {
            p_tenant_id: tenantId,
            p_session_id: sessionId,
        })
        return (typeof data === 'string' ? data : 'ai')
    } catch {
        return 'ai'
    }
}

interface SessionInfo {
    session_id: string
    is_new_session: boolean
    user_id: string | null
}

async function getOrCreateSession(
    supabase: ReturnType<typeof createClient>,
    tenantId: string,
    contactId: string,
    timeoutMinutes: number,
    channel: string
): Promise<SessionInfo | null> {
    const { data, error } = await supabase.rpc('create_instagram_session', {
        p_tenant_id: tenantId,
        p_contact_id: contactId,
        p_session_timeout_minutes: timeoutMinutes,
    })

    if (error) {
        console.error('[Instagram] Error creating session:', error)
        return null
    }

    return data?.[0] || null
}

interface StoreMessageParams {
    sessionId: string
    role: 'user' | 'assistant'
    content: string
    externalMessageId?: string
    deliveryStatus?: string
    channel: string
    metadata?: Record<string, unknown>
}

async function storeMessage(
    supabase: ReturnType<typeof createClient>,
    schemaName: string,
    params: StoreMessageParams
): Promise<void> {
    try {
        await supabase.rpc('execute_sql', {
            sql: `
                INSERT INTO ${schemaName}.chat_messages 
                    (session_id, role, content, external_message_id, delivery_status, channel, metadata)
                VALUES ($1, $2, $3, $4, $5, $6, $7)
            `,
            params: [
                params.sessionId,
                params.role,
                params.content,
                params.externalMessageId,
                params.deliveryStatus || 'sent',
                params.channel,
                JSON.stringify(params.metadata || {}),
            ],
        })
    } catch (err) {
        console.error('[Instagram] Exception storing message:', err)
    }
}

function buildAIContext(
    contact: ContactInfo,
    session: SessionInfo,
    channelConfig: ChannelConfig,
    message?: InstagramWebhookEvent['message']
): Record<string, unknown> {
    return {
        channel: 'instagram',
        isAuthenticated: contact.auth_status === 'authenticated',
        contactId: contact.contact_id,
        customerName: contact.customer_name,
        customerEmail: contact.customer_email,
        isNewContact: contact.is_new_contact,
        isNewSession: session.is_new_session,
        recentTickets: contact.recent_tickets,
        isStoryReply: message?.isStoryReply,
        isStoryMention: message?.isStoryMention,
    }
}

interface AIResponse {
    response?: string
    message?: string
    text?: string
    sources?: Array<{ title: string; url?: string }>
    ticket_suggestion?: {
        should_create_ticket: boolean
        subject?: string
        description?: string
        category_id?: string
        priority?: string
    }
}

async function callAIChatRag(
    tenantId: string,
    sessionId: string,
    userId: string,
    message: string,
    context: Record<string, unknown>
): Promise<AIResponse> {
    const response = await fetch(AI_CHAT_RAG_URL, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
        },
        body: JSON.stringify({
            tenant_id: tenantId,
            session_id: sessionId,
            user_id: userId,
            message,
            channel: 'instagram',
            context,
            analyze_for_ticket: true,
        }),
    })

    if (!response.ok) {
        const errorText = await response.text()
        throw new Error(`AI Chat RAG failed: ${response.status} - ${errorText}`)
    }

    return await response.json()
}

async function sendFallbackMessage(
    provider: InstagramProvider,
    recipientId: string,
    messageType: keyof typeof INSTAGRAM_FALLBACK_MESSAGES.ar
): Promise<void> {
    const message = INSTAGRAM_FALLBACK_MESSAGES.ar[messageType] || INSTAGRAM_FALLBACK_MESSAGES.ar.ai_error
    await provider.sendTextMessage(recipientId, message)
}

async function handleTicketSuggestion(
    supabase: ReturnType<typeof createClient>,
    schemaName: string,
    tenantId: string,
    contact: ContactInfo,
    suggestion: AIResponse['ticket_suggestion'],
    provider: InstagramProvider,
    recipientId: string,
    sessionId: string,
    channelConfig: ChannelConfig
): Promise<void> {
    if (!suggestion?.should_create_ticket) return

    // F1: Check if guest tickets are allowed for unauthenticated contacts
    if (contact.auth_status === 'unauthenticated') {
        const authSettings = channelConfig.auth_settings as Record<string, unknown> || {}
        if (!authSettings.allow_guest_tickets) {
            console.log('Instagram: Guest tickets not allowed for this tenant')
            return
        }
    }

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
            subject: suggestion.subject || 'تذكرة من انستقرام',
            description: suggestion.description || '',
            category_id: suggestion.category_id || categories[0].category_id,
            priority_id: categories[0].priority_id,
            source: 'instagram',
            requester_id: contact.user_id || null,
            instagram_contact_id: contact.contact_id,
            chat_session_id: sessionId,
        }

        const { data, error } = await supabase.rpc('create_ticket', {
            p_tenant_id: tenantId,
            p_ticket_data: ticketData,
            p_user_id: contact.user_id || null,
        })

        if (!error && data?.[0]?.ticket_number) {
            const ticketNumber = data[0].ticket_number
            const ticketId = data[0].ticket_id || data[0].id

            // F2: Update chat session with ticket reference
            await supabase.rpc('execute_sql', {
                sql: `UPDATE ${schemaName}.chat_sessions SET ticket_id = $1, updated_at = NOW() WHERE id = $2`,
                params: [ticketId, sessionId],
            })

            // F3: Update instagram_contact with linked ticket metadata
            await supabase.rpc('execute_sql', {
                sql: `UPDATE ${schemaName}.instagram_contacts SET metadata = COALESCE(metadata, '{}'::jsonb) || $1, updated_at = NOW() WHERE id = $2`,
                params: [JSON.stringify({ last_ticket_id: ticketId, last_ticket_number: ticketNumber }), contact.contact_id],
            })

            await provider.sendTextMessage(
                recipientId,
                `✅ تم إنشاء تذكرة دعم برقم #${ticketNumber}. سيتواصل معك فريق الدعم قريباً.`
            )
        }
    } catch (err) {
        console.error('[Instagram] Error creating ticket from suggestion:', err)
    }
}

async function createEscalationTicket(
    supabase: ReturnType<typeof createClient>,
    schemaName: string,
    contact: ContactInfo,
    originalMessage: string,
    error: unknown,
    tenantId: string,
    channel: string
): Promise<void> {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error'

    console.log('[Instagram] Creating escalation ticket for AI failure', {
        contactId: contact.contact_id,
        error: errorMessage,
    })

    try {
        const { data: categories } = await supabase.rpc('execute_sql', {
            sql: `
                SELECT c.id as category_id, p.id as priority_id
                FROM ${schemaName}.ticket_categories c
                CROSS JOIN ${schemaName}.ticket_priorities p
                WHERE c.is_active = true
                ORDER BY p.level DESC
                LIMIT 1
            `,
            params: [],
        })

        if (!categories?.[0]) {
            console.error('[Instagram] No categories found for escalation ticket')
            return
        }

        const { category_id, priority_id } = categories[0]

        const ticketData = {
            subject: `[انستقرام] رسالة تحتاج تصعيد - فشل المساعد الذكي`,
            description: `تم استلام رسالة من عميل عبر انستقرام ولم يتمكن المساعد الذكي من معالجتها.

**رسالة العميل:**
${originalMessage}

**سبب الفشل:**
${errorMessage}

**معلومات التواصل:**
- معرف جهة الاتصال: ${contact.contact_id}
- حالة المصادقة: ${contact.auth_status}`,
            category_id,
            priority_id,
            source: channel,
            requester_id: contact.user_id || null,
        }

        const { error: ticketError } = await supabase.rpc('create_ticket', {
            p_tenant_id: tenantId,
            p_ticket_data: ticketData,
            p_user_id: contact.user_id || null,
        })

        if (ticketError) {
            console.error('[Instagram] Failed to create escalation ticket:', ticketError)
        } else {
            console.log('[Instagram] Escalation ticket created for contact:', contact.contact_id)
        }
    } catch (err) {
        console.error('[Instagram] Exception creating escalation ticket:', err)
    }
}
