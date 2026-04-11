/**
 * Messenger Webhook Edge Function
 * 
 * Receives incoming Facebook Messenger messages from Meta,
 * processes them through the AI chatbot, and sends responses.
 * 
 * Features:
 * - Webhook signature verification
 * - Message deduplication
 * - Contact resolution
 * - AI chat integration via ai-chat-rag
 * - Graceful degradation with fallback messages
 * - Ticket creation support
 * 
 * Following the same patterns as whatsapp-webhook
 */

import { serve } from 'https://deno.land/std@0.208.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import {
    createMessengerProviderFromChannelConfig,
    sanitizeMessengerContent,
    MESSENGER_FALLBACK_MESSAGES,
    type MessengerProvider,
    type MessengerWebhookEvent,
} from '../_shared/messenger-providers/mod.ts'

// =====================================================
// CONFIGURATION
// =====================================================

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
const AI_CHAT_RAG_URL = `${SUPABASE_URL}/functions/v1/ai-chat-rag`

// Session timeout in minutes (24h = matches Messenger free messaging window)
const SESSION_TIMEOUT_MINUTES = 1440

// Rate limiting configuration
const RATE_LIMIT_MESSAGES = 10       // Max messages per window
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

    console.log('=== Messenger Webhook POST Received ===')
    console.log('Headers:', {
        'x-hub-signature-256': req.headers.get('x-hub-signature-256') ? 'present' : 'missing',
        'user-agent': req.headers.get('user-agent'),
        'content-type': req.headers.get('content-type'),
    })

    try {
        // Get raw body for signature verification
        const rawBody = await req.text()
        console.log('Messenger: Raw body received, length:', rawBody.length)

        // Parse body
        let payload: unknown
        try {
            payload = JSON.parse(rawBody)
        } catch {
            console.error('Messenger: Invalid JSON payload')
            return new Response('Invalid JSON', { status: 400, headers: corsHeaders })
        }

        // Extract page ID from payload
        const pageId = extractPageId(payload)
        if (!pageId) {
            console.warn('Messenger: No page ID in webhook payload')
            return new Response('Missing page ID', { status: 400, headers: corsHeaders })
        }

        // Initialize Supabase client
        const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)

        // Get tenant from page ID
        const tenantInfo = await getTenantFromPageId(supabase, pageId)
        if (!tenantInfo) {
            console.error('Messenger: Tenant not found for page:', pageId)
            return new Response('Tenant not found', { status: 404, headers: corsHeaders })
        }

        const { tenantId, schemaName, channelConfig } = tenantInfo

        // Create provider from channel config
        const provider = createMessengerProviderFromChannelConfig(channelConfig)
        if (!provider) {
            console.error('Messenger: Failed to create provider for tenant:', tenantId)
            return new Response('Provider not configured', { status: 500, headers: corsHeaders })
        }

        // Verify webhook signature
        const signature = req.headers.get('x-hub-signature-256')
        if (!await provider.verifyWebhookSignature(signature, rawBody)) {
            console.error('SECURITY: Invalid Messenger webhook signature', {
                tenantId,
                pageId,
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

        // Handle different event types
        switch (event.type) {
            case 'message':
                await handleMessageEvent(supabase, provider, tenantId, schemaName, event, channelConfig)
                break

            case 'message.media':
                // P1: Acknowledge media messages
                await handleMediaMessageEvent(provider, event)
                break

            case 'message.delivery':
                await handleDeliveryEvent(supabase, schemaName, event)
                break

            case 'message.read':
                await handleReadEvent(supabase, schemaName, event)
                break

            case 'postback':
                await handlePostbackEvent(supabase, provider, tenantId, schemaName, event, channelConfig)
                break

            // Facebook Page Comment events
            case 'feed.comment':
            case 'feed.comment.reply':
                await handleCommentEvent(supabase, provider, tenantId, schemaName, event, channelConfig)
                break

            case 'feed.comment.edit':
                await handleCommentEditEvent(supabase, tenantId, event)
                break

            case 'feed.comment.remove':
                await handleCommentRemoveEvent(supabase, tenantId, event)
                break

            default:
                console.log('Messenger: Unhandled event type:', event.type)
        }

        const duration = Date.now() - startTime
        console.log(`Messenger webhook processed in ${duration}ms`, { tenantId, eventType: event.type })

        return new Response(JSON.stringify({ status: 'ok', duration }), {
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        })

    } catch (error) {
        console.error('Messenger webhook handler error:', error)
        return new Response(
            JSON.stringify({ error: 'Internal server error' }),
            { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
    }
})

// =====================================================
// VERIFICATION CHALLENGE
// =====================================================

async function handleVerificationChallenge(req: Request): Promise<Response> {
    const url = new URL(req.url)
    const mode = url.searchParams.get('hub.mode')
    const token = url.searchParams.get('hub.verify_token')
    const challenge = url.searchParams.get('hub.challenge')

    console.log('Messenger: Webhook verification attempt:', { mode, token: token ? 'provided' : 'missing' })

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
                    // Get Messenger config for this tenant
                    const { data: configs } = await supabase.rpc('get_messenger_config', {
                        p_tenant_id: tenant.id
                    })

                    if (configs && configs.length > 0) {
                        const config = configs[0]
                        const configuredToken = config.config?.verify_token ||
                            config.config?.verifyToken ||
                            config.webhook_secret

                        console.log('Messenger: Checking tenant:', tenant.schema_name, 'Token match:', configuredToken === token)

                        if (configuredToken && configuredToken === token) {
                            console.log('✓ Messenger webhook verified for tenant:', tenant.schema_name)
                            return new Response(challenge, {
                                status: 200,
                                headers: { 'Content-Type': 'text/plain' }
                            })
                        }
                    }
                } catch (error) {
                    console.error('Error checking tenant for Messenger:', tenant.schema_name, error)
                }
            }
        }

        console.error('✗ Messenger webhook verification failed: token mismatch')
        return new Response('Forbidden', { status: 403 })
    }

    return new Response('Bad Request', { status: 400 })
}

// =====================================================
// MESSAGE HANDLING
// =====================================================

async function handleMessageEvent(
    supabase: ReturnType<typeof createClient>,
    provider: MessengerProvider,
    tenantId: string,
    schemaName: string,
    event: MessengerWebhookEvent,
    channelConfig: ChannelConfig
): Promise<void> {
    const message = event.message!

    // Check if integration is enabled
    if (channelConfig.is_enabled === false) {
        console.log('Messenger: Integration disabled for tenant:', tenantId)
        return
    }

    // Check for duplicate message (early exit, before any DB operations)
    const isDuplicate = await checkMessageProcessed(supabase, tenantId, message.messageId)
    if (isDuplicate) {
        console.log('Messenger: Duplicate message ignored:', message.messageId)
        return
    }

    // M4: Rate limiting check
    const isRateLimited = checkRateLimit(message.senderId)
    if (isRateLimited) {
        console.log('Messenger: Rate limit exceeded for:', message.senderId)
        await provider.sendTextMessage(
            message.senderId,
            'عذراً، أنت ترسل رسائل بسرعة كبيرة. يرجى الانتظار لحظة ثم المحاولة مرة أخرى.'
        )
        return
    }

    // Sanitize message content
    const sanitizedText = sanitizeMessengerContent(message.text)
    if (!sanitizedText.trim()) {
        console.log('Messenger: Empty message ignored after sanitization')
        return
    }

    // Get sender name: prefer payload (free), fallback to Graph API, then Conversations API
    let senderName: string | undefined
    let profilePicUrl: string | undefined

    // 1) Check if name is in the parsed message (from webhook payload)
    if (message.senderName) {
        senderName = message.senderName
        console.log('Messenger: Got sender name from payload:', senderName)
    }

    // 2) If not available in payload, call Graph API (User Profile endpoint)
    if (!senderName && provider.getSenderProfile) {
        const profile = await provider.getSenderProfile(message.senderId)
        if (profile?.firstName) {
            senderName = `${profile.firstName} ${profile.lastName || ''}`.trim()
            profilePicUrl = profile.profilePic
            console.log('Messenger: Got sender name from Profile API:', senderName)
        }
    }

    // 3) If Profile API failed (missing permissions), try Conversations API as fallback
    if (!senderName && provider.getSenderNameFromConversation) {
        const convResult = await provider.getSenderNameFromConversation(message.senderId)
        if (convResult?.name) {
            senderName = convResult.name
            console.log('Messenger: Got sender name from Conversations API:', senderName)
        }
    }

    // Resolve contact
    const contact = await resolveMessengerContact(supabase, tenantId, message.senderId, senderName)
    if (!contact) {
        console.error('Messenger: Failed to resolve contact:', message.senderId)
        await sendFallbackMessage(provider, message.senderId, 'ai_error')
        return
    }

    // Mark message as processed (with contact_id for tracking)
    await markMessageProcessed(supabase, tenantId, message.messageId, contact.contact_id)

    // Auto-add new contacts to configured broadcast lists
    if (contact.is_new_contact) {
        try {
            await supabase.rpc('auto_add_contact_to_lists', {
                p_tenant_id: tenantId,
                p_platform: 'messenger',
                p_contact_id: contact.contact_id,
                p_display_name: senderName || contact.display_name || null,
            })
        } catch { /* non-critical - don't block message processing */ }
    }

    // Phase 7: Update last_user_message_at for messaging window tracking
    // Also update profile_pic_url if we got one from the API
    try {
        const updateFields = profilePicUrl
            ? `last_user_message_at = NOW(), profile_pic_url = $2`
            : `last_user_message_at = NOW()`
        const updateParams = profilePicUrl
            ? [contact.contact_id, profilePicUrl]
            : [contact.contact_id]
        await supabase.rpc('execute_sql', {
            sql: `UPDATE ${schemaName}.messenger_contacts SET ${updateFields} WHERE id = $1`,
            params: updateParams,
        })
    } catch { /* non-critical */ }

    // Get or create chat session
    const sessionTimeout = channelConfig.auth_settings?.session_timeout_minutes || SESSION_TIMEOUT_MINUTES
    const session = await getOrCreateSession(supabase, tenantId, contact.contact_id, sessionTimeout, 'messenger')
    if (!session) {
        console.error('Messenger: Failed to get/create session')
        await sendFallbackMessage(provider, message.senderId, 'ai_error')
        return
    }

    // Phase 7: Check session mode before AI — skip AI if human has taken over
    const sessionMode = await getSessionMode(supabase, tenantId, session.session_id)
    if (sessionMode === 'human') {
        // Store user message only in human mode (AI won't store it)
        await storeMessage(supabase, schemaName, {
            sessionId: session.session_id, role: 'user', content: sanitizedText,
            externalMessageId: message.messageId, channel: 'messenger',
        })
        console.log('Messenger: Session in HUMAN mode, stored user msg, skipping AI for session:', session.session_id)
        if (provider.sendAction) { await provider.sendAction(message.senderId, 'mark_seen') }
        return
    }
    if (sessionMode === 'paused') {
        await storeMessage(supabase, schemaName, {
            sessionId: session.session_id, role: 'user', content: sanitizedText,
            externalMessageId: message.messageId, channel: 'messenger',
        })
        console.log('Messenger: Session PAUSED, stored user msg, skipping AI for session:', session.session_id)
        return
    }

    // AI mode: Do NOT store user/assistant messages here — ai-chat-rag stores them
    // This prevents duplicate messages in the database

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
                p_platform: 'messenger',
                p_contact_id: contact.contact_id,
            })
            if (tierData?.[0]) {
                contactTier = 'recognized'
                recognizedTags = tierData[0].member_tags
                recognizedCustomFields = tierData[0].custom_fields
            }
        } catch (err) {
            console.warn('Messenger: Tier detection failed, defaulting to anonymous:', err)
        }
    }

    // Build context for AI
    const context = buildAIContext(contact, session, channelConfig)
    context.contact_tier = contactTier
    context.contact_id = contact.contact_id
    context.platform = 'messenger'
    if (recognizedTags) context.recognized_tags = recognizedTags
    if (recognizedCustomFields) context.recognized_custom_fields = recognizedCustomFields

    // Call AI chat RAG
    const effectiveUserId = contact.user_id || `messenger:${contact.contact_id}`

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
        console.error('Messenger: AI chat error:', error)
        if (provider.sendAction) {
            await provider.sendAction(message.senderId, 'typing_off')
        }
        await sendFallbackMessage(provider, message.senderId, 'ai_error')
        await createEscalationTicket(supabase, schemaName, contact, sanitizedText, error, tenantId, 'messenger')
        return
    }

    // Validate AI response
    const responseText = aiResponse.response || aiResponse.message || aiResponse.text || ''
    if (!responseText) {
        console.error('Messenger: AI response empty')
        await sendFallbackMessage(provider, message.senderId, 'ai_error')
        return
    }

    console.log('Messenger: Sending AI response:', { to: message.senderId, textLength: responseText.length })

    // Send AI response via Messenger
    const sendResult = await provider.sendTextMessage(message.senderId, responseText)

    // Note: ai-chat-rag already stored the assistant message
    // Only update delivery status on the existing record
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
                    p_platform: 'messenger',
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
                    p_platform: 'messenger',
                    p_contact_id: contact.contact_id,
                    p_config: autoRecognize,
                })
                if (recognized) {
                    console.log(`Messenger: Auto-recognized contact ${contact.contact_id}`)
                }
            } catch { /* non-critical */ }
        }
    }
}

// =====================================================
// DELIVERY & READ EVENTS
// =====================================================

async function handleDeliveryEvent(
    supabase: ReturnType<typeof createClient>,
    schemaName: string,
    event: MessengerWebhookEvent
): Promise<void> {
    if (!event.delivery?.messageIds?.length) return

    for (const messageId of event.delivery.messageIds) {
        await supabase.rpc('execute_sql', {
            sql: `
                UPDATE ${schemaName}.chat_messages
                SET delivery_status = 'delivered', updated_at = NOW()
                WHERE external_message_id = $1 AND channel = 'messenger'
            `,
            params: [messageId],
        })
    }
}

/**
 * P1: Handle media messages (images, videos, audio, files)
 * Sends acknowledgment instead of silently ignoring
 */
async function handleMediaMessageEvent(
    provider: MessengerProvider,
    event: MessengerWebhookEvent
): Promise<void> {
    const message = event.message
    if (!message) return

    const mediaType = message.mediaType || 'file'
    console.log('[Messenger] Processing media message:', {
        senderId: message.senderId,
        mediaType,
        messageId: message.messageId
    })

    // Map media types to Arabic acknowledgments
    const mediaMessages: Record<string, string> = {
        image: 'شكراً لإرسال الصورة. حالياً، أستطيع معالجة الرسائل النصية فقط. كيف يمكنني مساعدتك؟',
        video: 'شكراً لإرسال الفيديو. حالياً، أستطيع معالجة الرسائل النصية فقط. كيف يمكنني مساعدتك؟',
        audio: 'شكراً لإرسال الرسالة الصوتية. حالياً، أستطيع معالجة الرسائل النصية فقط. كيف يمكنني مساعدتك؟',
        file: 'شكراً لإرسال الملف. حالياً، أستطيع معالجة الرسائل النصية فقط. كيف يمكنني مساعدتك؟',
        fallback: 'شكراً لرسالتك. حالياً، أستطيع معالجة الرسائل النصية فقط. كيف يمكنني مساعدتك؟',
    }

    const responseMessage = mediaMessages[mediaType] || mediaMessages.fallback

    // Mark as seen, then send acknowledgment
    if (provider.sendAction) {
        await provider.sendAction(message.senderId, 'mark_seen')
    }

    await provider.sendTextMessage(message.senderId, responseMessage)
}

async function handleReadEvent(
    supabase: ReturnType<typeof createClient>,
    schemaName: string,
    event: MessengerWebhookEvent
): Promise<void> {
    // Mark all messages before watermark as read
    if (!event.read?.watermark) return

    const watermarkDate = new Date(event.read.watermark)

    await supabase.rpc('execute_sql', {
        sql: `
            UPDATE ${schemaName}.chat_messages
            SET delivery_status = 'read', updated_at = NOW()
            WHERE channel = 'messenger' 
            AND role = 'assistant'
            AND created_at <= $1
            AND delivery_status != 'read'
        `,
        params: [watermarkDate.toISOString()],
    })
}

// =====================================================
// POSTBACK HANDLING (Button Clicks)
// =====================================================

async function handlePostbackEvent(
    supabase: ReturnType<typeof createClient>,
    provider: MessengerProvider,
    tenantId: string,
    schemaName: string,
    event: MessengerWebhookEvent,
    channelConfig: ChannelConfig
): Promise<void> {
    if (!event.postback) return

    const { title, payload } = event.postback

    // Extract sender ID from rawPayload (it's in the messaging object)
    const rawPayload = event.rawPayload as { sender?: { id: string } }
    const senderId = rawPayload?.sender?.id || event.message?.senderId
    
    if (!senderId) {
        console.error('Messenger: No sender ID found in postback event')
        return
    }

    console.log('Messenger: Postback received:', { title, payload, senderId })

    // Handle specific postback payloads
    if (payload === 'GET_STARTED') {
        // Get sender profile for better welcome
        let senderName: string | undefined
        if (provider.getSenderProfile) {
            const profile = await provider.getSenderProfile(senderId)
            if (profile?.firstName) {
                senderName = `${profile.firstName} ${profile.lastName || ''}`.trim()
            }
        }

        // Resolve or create contact
        const contact = await resolveMessengerContact(supabase, tenantId, senderId, senderName)
        if (!contact) {
            console.error('Messenger: Failed to resolve contact on GET_STARTED')
            return
        }

        // Create session
        const sessionTimeout = channelConfig.auth_settings?.session_timeout_minutes || 30
        const session = await getOrCreateSession(supabase, tenantId, contact.contact_id, sessionTimeout, 'messenger')
        if (!session) {
            console.error('Messenger: Failed to create session on GET_STARTED')
        }

        // Send welcome message
        const welcomeMessage = channelConfig.auth_settings?.unauthenticated_greeting ||
            'مرحباً بك! كيف يمكنني مساعدتك اليوم؟'
        await provider.sendTextMessage(senderId, welcomeMessage)

    } else if (payload.startsWith('CREATE_TICKET')) {
        // Resolve contact first
        const contact = await resolveMessengerContact(supabase, tenantId, senderId)
        if (!contact) {
            await provider.sendTextMessage(senderId, 'عذراً، حدث خطأ. يرجى المحاولة مرة أخرى.')
            return
        }

        // Send ticket creation prompt
        await provider.sendTextMessage(
            senderId,
            'سيتم إنشاء تذكرة دعم لك. يرجى وصف مشكلتك بالتفصيل.'
        )

    } else {
        // Unknown postback - log and ignore
        console.log('Messenger: Unhandled postback payload:', payload)
    }
}

// =====================================================
// HELPER FUNCTIONS
// =====================================================

/**
 * M4: Check if sender is rate limited
 * Uses a sliding window rate limiter
 */
function checkRateLimit(senderId: string): boolean {
    const now = Date.now()
    const entry = rateLimitMap.get(senderId)

    if (!entry) {
        // First message from this sender
        rateLimitMap.set(senderId, { count: 1, windowStart: now })
        return false
    }

    // Check if we're in the same window
    if (now - entry.windowStart < RATE_LIMIT_WINDOW_MS) {
        entry.count++
        if (entry.count > RATE_LIMIT_MESSAGES) {
            return true // Rate limited
        }
        return false
    }

    // New window, reset counter
    rateLimitMap.set(senderId, { count: 1, windowStart: now })
    return false
}

function extractPageId(payload: unknown): string | null {
    const p = payload as { entry?: Array<{ id: string }> }
    return p.entry?.[0]?.id || null
}

interface TenantInfo {
    tenantId: string
    schemaName: string
    channelConfig: ChannelConfig
}

interface ChannelConfig {
    provider_type: string
    config: Record<string, unknown>
    webhook_secret?: string
    is_enabled?: boolean
    auth_settings?: {
        session_timeout_minutes?: number
        authenticated_greeting?: string
        unauthenticated_greeting?: string
    }
}

async function getTenantFromPageId(
    supabase: ReturnType<typeof createClient>,
    pageId: string
): Promise<TenantInfo | null> {
    // Find tenant by Messenger page ID
    const { data, error } = await supabase.rpc('get_messenger_channel_by_page_id', {
        p_page_id: pageId,
    })

    if (error) {
        console.error('Error getting tenant from page ID:', error)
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
    const { data } = await supabase.rpc('check_messenger_processed', {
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
    await supabase.rpc('mark_messenger_processed', {
        p_tenant_id: tenantId,
        p_message_id: messageId,
        p_contact_id: contactId,
    })
}

interface ContactInfo {
    contact_id: string
    user_id: string | null
    auth_status: string
    display_name: string | null
    customer_name: string | null
}

async function resolveMessengerContact(
    supabase: ReturnType<typeof createClient>,
    tenantId: string,
    psid: string,
    displayName?: string
): Promise<ContactInfo | null> {
    const { data, error } = await supabase.rpc('resolve_messenger_contact', {
        p_tenant_id: tenantId,
        p_psid: psid,
        p_display_name: displayName,
    })

    if (error) {
        console.error('resolve_messenger_contact error:', error)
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
        return 'ai' // Default to AI mode on error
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
    _channel: string
): Promise<SessionInfo | null> {
    const { data, error } = await supabase.rpc('create_messenger_session', {
        p_tenant_id: tenantId,
        p_contact_id: contactId,
        p_session_timeout_minutes: timeoutMinutes,
    })

    if (error) {
         console.error('create_messenger_session error:', JSON.stringify(error))
        return null
    }

    return data?.[0] || null
}

interface MessageData {
    sessionId: string
    role: 'user' | 'assistant' | 'agent' | 'system'
    content: string
    externalMessageId?: string
    deliveryStatus?: string
    channel: string
    metadata?: Record<string, unknown>
}

async function storeMessage(
    supabase: ReturnType<typeof createClient>,
    schemaName: string,
    data: MessageData
): Promise<void> {
    await supabase.rpc('execute_sql', {
        sql: `
            INSERT INTO ${schemaName}.chat_messages 
                (session_id, role, content, external_message_id, delivery_status, channel, metadata)
            VALUES ($1, $2, $3, $4, $5, $6, $7)
        `,
        params: [
            data.sessionId,
            data.role,
            data.content,
            data.externalMessageId,
            data.deliveryStatus || 'sent',
            data.channel,
            JSON.stringify(data.metadata || {}),
        ],
    })
}

interface AIContext {
    channel: 'messenger'
    auth_status: string
    customer_name?: string
    is_new_session: boolean
    greeting?: string
    contact_tier?: string
    contact_id?: string
    platform?: string
    recognized_tags?: unknown
    recognized_custom_fields?: unknown
}

function buildAIContext(
    contact: ContactInfo,
    session: SessionInfo,
    channelConfig: ChannelConfig
): AIContext {
    const context: AIContext = {
        channel: 'messenger',
        auth_status: contact.auth_status,
        is_new_session: session.is_new_session,
    }

    if (contact.customer_name || contact.display_name) {
        context.customer_name = contact.customer_name || contact.display_name || undefined
    }

    if (contact.auth_status === 'authenticated') {
        context.greeting = channelConfig.auth_settings?.authenticated_greeting
    } else {
        context.greeting = channelConfig.auth_settings?.unauthenticated_greeting
    }

    return context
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
    context: AIContext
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
            channel: 'messenger',
            context,
            analyze_for_ticket: true,
        }),
    })

    if (!response.ok) {
        const error = await response.text()
        throw new Error(`AI chat failed: ${error}`)
    }

    return await response.json()
}

async function sendFallbackMessage(
    provider: MessengerProvider,
    recipientId: string,
    type: keyof typeof MESSENGER_FALLBACK_MESSAGES.ar
): Promise<void> {
    const message = MESSENGER_FALLBACK_MESSAGES.ar[type]
    await provider.sendTextMessage(recipientId, message)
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

    console.log('Messenger: Creating escalation ticket for AI failure', {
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
            console.error('No categories found for escalation ticket')
            return
        }

        const { category_id, priority_id } = categories[0]

        const ticketData = {
            subject: `[ماسنجر] رسالة تحتاج تصعيد - فشل المساعد الذكي`,
            description: `تم استلام رسالة من عميل عبر ماسنجر ولم يتمكن المساعد الذكي من معالجتها.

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
            console.error('Failed to create escalation ticket:', ticketError)
        } else {
            console.log('Escalation ticket created for Messenger contact:', contact.contact_id)
        }
    } catch (err) {
        console.error('Exception creating escalation ticket:', err)
    }
}

async function handleTicketSuggestion(
    supabase: ReturnType<typeof createClient>,
    schemaName: string,
    tenantId: string,
    contact: ContactInfo,
    suggestion: AIResponse['ticket_suggestion'],
    provider: MessengerProvider,
    recipientId: string,
    sessionId: string,
    channelConfig: ChannelConfig
): Promise<void> {
    if (!suggestion?.should_create_ticket) return

    // F1: Check if guest tickets are allowed for unauthenticated contacts
    if (contact.auth_status === 'unauthenticated') {
        if (!channelConfig.auth_settings?.allow_guest_tickets) {
            console.log('Messenger: Guest tickets not allowed for this tenant')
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
            subject: suggestion.subject || 'تذكرة من ماسنجر',
            description: suggestion.description || '',
            category_id: suggestion.category_id || categories[0].category_id,
            priority_id: categories[0].priority_id,
            source: 'messenger',
            requester_id: contact.user_id || null,
            messenger_contact_id: contact.contact_id,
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

            // F3: Update messenger_contact with linked ticket metadata
            await supabase.rpc('execute_sql', {
                sql: `UPDATE ${schemaName}.messenger_contacts SET metadata = COALESCE(metadata, '{}'::jsonb) || $1, updated_at = NOW() WHERE id = $2`,
                params: [JSON.stringify({ last_ticket_id: ticketId, last_ticket_number: ticketNumber }), contact.contact_id],
            })

            await provider.sendTextMessage(
                recipientId,
                `✅ تم إنشاء تذكرة دعم برقم #${ticketNumber}. سيتواصل معك فريق الدعم قريباً.`
            )
        }
    } catch (err) {
        console.error('Error creating ticket from suggestion:', err)
    }
}

// =====================================================
// FACEBOOK COMMENT HANDLING
// =====================================================

/**
 * Handle new Facebook comment or reply to comment
 */
async function handleCommentEvent(
    supabase: ReturnType<typeof createClient>,
    provider: MessengerProvider,
    tenantId: string,
    schemaName: string,
    event: MessengerWebhookEvent,
    channelConfig: ChannelConfig
): Promise<void> {
    const comment = event.comment
    if (!comment) {
        console.warn('Facebook Comments: No comment data in event')
        return
    }

    // Check if comments integration is enabled
    const commentsEnabled = channelConfig.config?.comments_enabled === true
    if (!commentsEnabled) {
        console.log('Facebook Comments: Comments integration not enabled for tenant:', tenantId)
        return
    }

    // Check for duplicate comment (deduplication)
    const isDuplicate = await checkCommentProcessed(supabase, tenantId, comment.commentId)
    if (isDuplicate) {
        console.log('Facebook Comments: Duplicate comment ignored:', comment.commentId)
        return
    }

    console.log('Facebook Comments: Processing new comment:', {
        commentId: comment.commentId,
        postId: comment.postId,
        fromUser: comment.fromUserName,
        isReply: comment.isReply,
    })

    // Store the comment
    const { data: commentData, error: storeError } = await supabase.rpc('resolve_facebook_comment', {
        p_tenant_id: tenantId,
        p_comment_id: comment.commentId,
        p_post_id: comment.postId,
        p_page_id: event.pageId,
        p_from_user_id: comment.fromUserId,
        p_from_user_name: comment.fromUserName,
        p_message: comment.message,
        p_parent_comment_id: comment.parentCommentId || null,
        p_attachment_url: comment.attachmentUrl || null,
        p_attachment_type: comment.attachmentType || null,
        p_permalink_url: comment.permalinkUrl || null,
    })

    if (storeError) {
        console.error('Facebook Comments: Error storing comment:', storeError)
        return
    }

    // Mark as processed for deduplication
    await markCommentProcessed(supabase, tenantId, comment.commentId)

    const isNewComment = commentData?.[0]?.is_new_comment

    // Check if auto-reply is enabled
    const autoReplyEnabled = channelConfig.config?.auto_reply_comments === true
    if (autoReplyEnabled && isNewComment && comment.message) {
        await handleAutoReplyToComment(supabase, provider, tenantId, schemaName, comment, channelConfig)
    }

    console.log('Facebook Comments: Comment processed successfully:', comment.commentId)
}

/**
 * Handle AI auto-reply to a Facebook comment
 */
async function handleAutoReplyToComment(
    supabase: ReturnType<typeof createClient>,
    provider: MessengerProvider,
    tenantId: string,
    schemaName: string,
    comment: MessengerWebhookEvent['comment'],
    channelConfig: ChannelConfig
): Promise<void> {
    if (!comment) return

    try {
        // Call AI to generate response (using same ai-chat-rag)
        const aiResponse = await fetch(`${SUPABASE_URL}/functions/v1/ai-chat-rag`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
            },
            body: JSON.stringify({
                tenant_id: tenantId,
                message: comment.message,
                channel: 'facebook_comment',
                context: {
                    channel: 'facebook_comment',
                    comment_id: comment.commentId,
                    post_id: comment.postId,
                    from_user: comment.fromUserName,
                    is_reply: comment.isReply,
                },
            }),
        })

        if (!aiResponse.ok) {
            console.error('Facebook Comments: AI response failed')
            return
        }

        const aiData = await aiResponse.json()
        const responseText = aiData.response || aiData.message || aiData.text

        if (!responseText) {
            console.log('Facebook Comments: AI returned empty response, skipping auto-reply')
            return
        }

        // Reply to the comment using Graph API
        const replyResult = await replyToComment(provider, comment.commentId, responseText)

        if (replyResult.success) {
            // Mark comment as replied
            await supabase.rpc('mark_comment_replied', {
                p_tenant_id: tenantId,
                p_comment_id: comment.commentId,
                p_reply_message: responseText,
                p_reply_comment_id: replyResult.commentId || '',
            })
            console.log('Facebook Comments: Auto-replied to comment:', comment.commentId)
        } else {
            console.error('Facebook Comments: Failed to reply:', replyResult.error)
        }
    } catch (error) {
        console.error('Facebook Comments: Auto-reply error:', error)
    }
}

/**
 * Reply to a Facebook comment via the provider's replyToComment method
 */
async function replyToComment(
    provider: MessengerProvider,
    commentId: string,
    message: string
): Promise<{ success: boolean; commentId?: string; error?: string }> {
    if (!provider.replyToComment) {
        return { success: false, error: 'Provider does not support comment replies' }
    }
    return provider.replyToComment(commentId, message)
}

/**
 * Handle comment edit event
 */
async function handleCommentEditEvent(
    supabase: ReturnType<typeof createClient>,
    tenantId: string,
    event: MessengerWebhookEvent
): Promise<void> {
    const comment = event.comment
    if (!comment) return

    console.log('Facebook Comments: Comment edited:', comment.commentId)

    // Update the comment message in database
    await supabase.rpc('resolve_facebook_comment', {
        p_tenant_id: tenantId,
        p_comment_id: comment.commentId,
        p_post_id: comment.postId,
        p_page_id: event.pageId,
        p_message: comment.message,
    })
}

/**
 * Handle comment remove event
 */
async function handleCommentRemoveEvent(
    supabase: ReturnType<typeof createClient>,
    tenantId: string,
    event: MessengerWebhookEvent
): Promise<void> {
    const comment = event.comment
    if (!comment) return

    console.log('Facebook Comments: Comment removed:', comment.commentId)

    // Update comment status to hidden/removed
    await supabase.rpc('update_comment_status', {
        p_tenant_id: tenantId,
        p_comment_id: comment.commentId,
        p_status: 'hidden',
        p_is_hidden: true,
    })
}

/**
 * Check if comment was already processed
 */
async function checkCommentProcessed(
    supabase: ReturnType<typeof createClient>,
    tenantId: string,
    commentId: string
): Promise<boolean> {
    const { data } = await supabase.rpc('check_facebook_comment_processed', {
        p_tenant_id: tenantId,
        p_comment_id: commentId,
    })
    return data === true
}

/**
 * Mark comment as processed for deduplication
 */
async function markCommentProcessed(
    supabase: ReturnType<typeof createClient>,
    tenantId: string,
    commentId: string
): Promise<void> {
    await supabase.rpc('mark_facebook_comment_processed', {
        p_tenant_id: tenantId,
        p_comment_id: commentId,
    })
}
