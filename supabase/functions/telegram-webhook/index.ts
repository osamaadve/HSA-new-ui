/**
 * Telegram Webhook Edge Function
 * 
 * Receives incoming Telegram Bot messages via webhook,
 * processes them through the AI chatbot, and sends responses.
 * 
 * Features:
 * - Webhook secret token verification (X-Telegram-Bot-Api-Secret-Token)
 * - Tenant identification via URL query parameter (?tenant_id=UUID)
 * - Message deduplication via update_id
 * - Contact resolution (telegram_chat_id → contact)
 * - AI chat integration via ai-chat-rag
 * - Graceful degradation with fallback messages
 * - Ticket creation support
 * - /start command handling
 * 
 * Following the same patterns as messenger-webhook
 */

import { serve } from 'https://deno.land/std@0.208.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import {
    createTelegramProviderFromChannelConfig,
    sanitizeTelegramContent,
    TELEGRAM_FALLBACK_MESSAGES,
    type TelegramProvider,
    type TelegramWebhookEvent,
} from '../_shared/telegram-providers/mod.ts'

// =====================================================
// CONFIGURATION
// =====================================================

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
const AI_CHAT_RAG_URL = `${SUPABASE_URL}/functions/v1/ai-chat-rag`

// Session timeout in minutes (24h = reasonable session length for Telegram)
const SESSION_TIMEOUT_MINUTES = 1440

// Rate limiting configuration
const RATE_LIMIT_MESSAGES = 10       // Max messages per window
const RATE_LIMIT_WINDOW_MS = 60000   // 1 minute window

// In-memory rate limiter (per chat)
const rateLimitMap = new Map<string, { count: number; windowStart: number }>()

// =====================================================
// CORS HEADERS
// =====================================================

const corsHeaders = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-telegram-bot-api-secret-token',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

// =====================================================
// MAIN HANDLER
// =====================================================

serve(async (req) => {
    // Handle CORS preflight
    if (req.method === 'OPTIONS') {
        return new Response(null, { headers: corsHeaders })
    }

    // Telegram only sends POST requests for webhook updates
    // (No GET verification challenge like Meta webhooks)
    if (req.method !== 'POST') {
        return new Response('Method not allowed', { status: 405, headers: corsHeaders })
    }

    const startTime = Date.now()

    try {
        // Step 1: Extract tenant_id from URL query parameter
        const url = new URL(req.url)
        const tenantId = url.searchParams.get('tenant_id')

        if (!tenantId) {
            console.error('Telegram: No tenant_id in URL query parameters')
            return new Response('Missing tenant_id', { status: 400, headers: corsHeaders })
        }

        // Step 2: Parse request body
        const rawBody = await req.text()
        let payload: unknown
        try {
            payload = JSON.parse(rawBody)
        } catch {
            console.error('Telegram: Invalid JSON payload')
            return new Response('Invalid JSON', { status: 400, headers: corsHeaders })
        }

        // Step 3: Initialize Supabase client
        const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)

        // Step 4: Get tenant channel config using tenant_id
        const tenantInfo = await getTenantConfig(supabase, tenantId)
        if (!tenantInfo) {
            console.error('Telegram: Tenant not found or Telegram not configured:', tenantId)
            return new Response('Tenant not found', { status: 404, headers: corsHeaders })
        }

        const { schemaName, channelConfig } = tenantInfo

        // Step 5: Create provider from channel config
        const provider = createTelegramProviderFromChannelConfig(channelConfig)
        if (!provider) {
            console.error('Telegram: Failed to create provider for tenant:', tenantId)
            return new Response('Provider not configured', { status: 500, headers: corsHeaders })
        }

        // Step 6: Verify webhook secret token
        const secretToken = req.headers.get('x-telegram-bot-api-secret-token')
        if (!provider.verifyWebhookSecret(secretToken)) {
            console.error('SECURITY: Invalid Telegram webhook secret', {
                tenantId,
                ip: req.headers.get('x-forwarded-for'),
            })
            return new Response('Unauthorized', { status: 401, headers: corsHeaders })
        }

        // Step 7: Parse webhook event
        const event = provider.parseWebhookPayload(payload)
        if (!event) {
            // Not a message event we care about, acknowledge and return
            return new Response(JSON.stringify({ status: 'ignored' }), {
                headers: { ...corsHeaders, 'Content-Type': 'application/json' },
            })
        }

        // Step 8: Handle different event types
        switch (event.type) {
            case 'message':
                await handleMessageEvent(supabase, provider, tenantId, schemaName, event, channelConfig)
                break

            case 'message.media':
                // Acknowledge media messages
                await handleMediaMessageEvent(provider, event)
                break

            case 'command':
                await handleCommandEvent(supabase, provider, tenantId, schemaName, event, channelConfig)
                break

            case 'callback_query':
                await handleCallbackQueryEvent(supabase, provider, tenantId, schemaName, event, channelConfig)
                break

            case 'edited_message':
                // Log but don't process edited messages
                console.log('Telegram: Edited message ignored:', event.message?.messageId)
                break

            default:
                console.log('Telegram: Unhandled event type:', event.type)
        }

        const duration = Date.now() - startTime
        console.log(`Telegram webhook processed in ${duration}ms`, { tenantId, eventType: event.type })

        return new Response(JSON.stringify({ status: 'ok', duration }), {
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        })

    } catch (error) {
        console.error('Telegram webhook handler error:', error)
        return new Response(
            JSON.stringify({ error: 'Internal server error' }),
            { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
    }
})

// =====================================================
// MESSAGE HANDLING
// =====================================================

async function handleMessageEvent(
    supabase: ReturnType<typeof createClient>,
    provider: TelegramProvider,
    tenantId: string,
    schemaName: string,
    event: TelegramWebhookEvent,
    channelConfig: ChannelConfig
): Promise<void> {
    const message = event.message!

    // Check if integration is enabled
    if (channelConfig.is_enabled === false) {
        console.log('Telegram: Integration disabled for tenant:', tenantId)
        return
    }

    // Check for duplicate message (dedup on update_id)
    const updateIdStr = message.updateId.toString()
    const isDuplicate = await checkMessageProcessed(supabase, tenantId, updateIdStr)
    if (isDuplicate) {
        console.log('Telegram: Duplicate update ignored:', updateIdStr)
        return
    }

    // Rate limiting check
    const isRateLimited = checkRateLimit(message.chatId)
    if (isRateLimited) {
        console.log('Telegram: Rate limit exceeded for chat:', message.chatId)
        await provider.sendTextMessage(
            message.chatId,
            'عذراً، أنت ترسل رسائل بسرعة كبيرة. يرجى الانتظار لحظة ثم المحاولة مرة أخرى.'
        )
        return
    }

    // Sanitize message content
    const sanitizedText = sanitizeTelegramContent(message.text)
    if (!sanitizedText.trim()) {
        console.log('Telegram: Empty message ignored after sanitization')
        return
    }

    // Build display name from Telegram user info
    const displayName = buildDisplayName(message.firstName, message.lastName, message.username)

    // Resolve contact
    const contact = await resolveTelegramContact(
        supabase, tenantId, message.chatId,
        message.username, message.firstName, message.lastName
    )
    if (!contact) {
        console.error('Telegram: Failed to resolve contact:', message.chatId)
        await sendFallbackMessage(provider, message.chatId, 'ai_error')
        return
    }

    // Mark message as processed (with contact_id for tracking)
    await markMessageProcessed(supabase, tenantId, updateIdStr, contact.contact_id)

    // Auto-add new contacts to configured broadcast lists
    if (contact.is_new_contact) {
        try {
            await supabase.rpc('auto_add_contact_to_lists', {
                p_tenant_id: tenantId,
                p_platform: 'telegram',
                p_contact_id: contact.contact_id,
                p_display_name: displayName || message.username || null,
            })
        } catch { /* non-critical - don't block message processing */ }
    }

    // Phase 7: Update last_user_message_at for messaging window tracking
    try {
        await supabase.rpc('execute_sql', {
            sql: `UPDATE ${schemaName}.telegram_contacts SET last_user_message_at = NOW() WHERE id = $1`,
            params: [contact.contact_id],
        })
    } catch { /* non-critical */ }

    // Get or create chat session
    const sessionTimeout = channelConfig.auth_settings?.session_timeout_minutes || SESSION_TIMEOUT_MINUTES
    const session = await getOrCreateSession(supabase, tenantId, contact.contact_id, sessionTimeout)
    if (!session) {
        console.error('Telegram: Failed to get/create session')
        await sendFallbackMessage(provider, message.chatId, 'ai_error')
        return
    }

    // Phase 7: Check session mode before AI
    const sessionMode = await getSessionMode(supabase, tenantId, session.session_id)
    if (sessionMode === 'human') {
        // Store user message only in human mode (AI won't store it)
        await storeMessage(supabase, schemaName, {
            sessionId: session.session_id, role: 'user', content: sanitizedText,
            externalMessageId: message.messageId.toString(), channel: 'telegram',
        })
        console.log('Telegram: Session in HUMAN mode, stored user msg, skipping AI for session:', session.session_id)
        return
    }
    if (sessionMode === 'paused') {
        await storeMessage(supabase, schemaName, {
            sessionId: session.session_id, role: 'user', content: sanitizedText,
            externalMessageId: message.messageId.toString(), channel: 'telegram',
        })
        console.log('Telegram: Session PAUSED, stored user msg, skipping AI for session:', session.session_id)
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
                p_platform: 'telegram',
                p_contact_id: contact.contact_id,
            })
            if (tierData?.[0]) {
                contactTier = 'recognized'
                recognizedTags = tierData[0].member_tags
                recognizedCustomFields = tierData[0].custom_fields
            }
        } catch (err) {
            console.warn('Telegram: Tier detection failed, defaulting to anonymous:', err)
        }
    }

    // Build context for AI
    const context = buildAIContext(contact, session, channelConfig)
    context.contact_tier = contactTier
    context.contact_id = contact.contact_id
    context.platform = 'telegram'
    if (recognizedTags) context.recognized_tags = recognizedTags
    if (recognizedCustomFields) context.recognized_custom_fields = recognizedCustomFields

    // Call AI chat RAG
    const effectiveUserId = contact.user_id || `telegram:${contact.contact_id}`

    // Send typing indicator while AI is processing
    await provider.sendAction(message.chatId, 'typing')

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
        console.error('Telegram: AI chat error:', error)
        await sendFallbackMessage(provider, message.chatId, 'ai_error')
        await createEscalationTicket(supabase, schemaName, contact, sanitizedText, error, tenantId)
        return
    }

    // Validate AI response
    const responseText = aiResponse.response || aiResponse.message || aiResponse.text || ''
    if (!responseText) {
        console.error('Telegram: AI response empty')
        await sendFallbackMessage(provider, message.chatId, 'ai_error')
        return
    }

    console.log('Telegram: Sending AI response:', { to: message.chatId, textLength: responseText.length })

    // Send AI response via Telegram
    const sendResult = await provider.sendTextMessage(message.chatId, responseText)

    // Note: ai-chat-rag already stored the assistant message — just update delivery status
    if (sendResult.messageId) {
        try {
            await supabase.rpc('execute_sql', {
                sql: `UPDATE ${schemaName}.chat_messages 
                      SET external_message_id = $1, delivery_status = $2
                      WHERE session_id = $3 AND role = 'assistant' 
                      AND external_message_id IS NULL
                      ORDER BY created_at DESC LIMIT 1`,
                params: [sendResult.messageId.toString(), sendResult.success ? 'sent' : 'failed', session.session_id],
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
            message.chatId,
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
                    p_platform: 'telegram',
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
                    p_platform: 'telegram',
                    p_contact_id: contact.contact_id,
                    p_config: autoRecognize,
                })
                if (recognized) {
                    console.log(`Telegram: Auto-recognized contact ${contact.contact_id}`)
                }
            } catch { /* non-critical */ }
        }
    }
}

// =====================================================
// MEDIA MESSAGE HANDLING
// =====================================================

async function handleMediaMessageEvent(
    provider: TelegramProvider,
    event: TelegramWebhookEvent
): Promise<void> {
    const message = event.message
    if (!message) return

    const mediaType = message.mediaType || 'document'
    console.log('[Telegram] Processing media message:', {
        chatId: message.chatId,
        mediaType,
        updateId: message.updateId
    })

    // Map media types to Arabic acknowledgments
    const mediaMessages: Record<string, string> = {
        photo: 'شكراً لإرسال الصورة. حالياً، أستطيع معالجة الرسائل النصية فقط. كيف يمكنني مساعدتك؟',
        video: 'شكراً لإرسال الفيديو. حالياً، أستطيع معالجة الرسائل النصية فقط. كيف يمكنني مساعدتك؟',
        audio: 'شكراً لإرسال الرسالة الصوتية. حالياً، أستطيع معالجة الرسائل النصية فقط. كيف يمكنني مساعدتك؟',
        document: 'شكراً لإرسال الملف. حالياً، أستطيع معالجة الرسائل النصية فقط. كيف يمكنني مساعدتك؟',
        sticker: 'شكراً لرسالتك. حالياً، أستطيع معالجة الرسائل النصية فقط. كيف يمكنني مساعدتك؟',
        voice: 'شكراً لإرسال الرسالة الصوتية. حالياً، أستطيع معالجة الرسائل النصية فقط. كيف يمكنني مساعدتك؟',
        video_note: 'شكراً لإرسال رسالة الفيديو. حالياً، أستطيع معالجة الرسائل النصية فقط. كيف يمكنني مساعدتك؟',
        location: 'شكراً لمشاركة موقعك. حالياً، أستطيع معالجة الرسائل النصية فقط. كيف يمكنني مساعدتك؟',
        fallback: 'شكراً لرسالتك. حالياً، أستطيع معالجة الرسائل النصية فقط. كيف يمكنني مساعدتك؟',
    }

    const responseMessage = mediaMessages[mediaType] || mediaMessages.fallback
    await provider.sendTextMessage(message.chatId, responseMessage)
}

// =====================================================
// COMMAND HANDLING (/start, /help, etc.)
// =====================================================

async function handleCommandEvent(
    supabase: ReturnType<typeof createClient>,
    provider: TelegramProvider,
    tenantId: string,
    schemaName: string,
    event: TelegramWebhookEvent,
    channelConfig: ChannelConfig
): Promise<void> {
    if (!event.command || !event.message) return

    const { command, args } = event.command
    const chatId = event.chatId
    const message = event.message

    console.log('Telegram: Command received:', { command, args, chatId })

    switch (command) {
        case 'start': {
            // Resolve or create contact
            const contact = await resolveTelegramContact(
                supabase, tenantId, chatId,
                message.username, message.firstName, message.lastName
            )
            if (!contact) {
                console.error('Telegram: Failed to resolve contact on /start')
                return
            }

            // Mark as processed
            await markMessageProcessed(supabase, tenantId, message.updateId.toString(), contact.contact_id)

            // Create session
            const sessionTimeout = channelConfig.auth_settings?.session_timeout_minutes || 30
            await getOrCreateSession(supabase, tenantId, contact.contact_id, sessionTimeout)

            // Send welcome message
            const welcomeMessage = channelConfig.auth_settings?.unauthenticated_greeting ||
                'مرحباً بك! كيف يمكنني مساعدتك اليوم؟'
            await provider.sendTextMessage(chatId, welcomeMessage)
            break
        }

        case 'help': {
            const helpMessage = 'يمكنك إرسال أي رسالة نصية وسأحاول مساعدتك.\n\n' +
                'الأوامر المتاحة:\n' +
                '/start - بدء محادثة جديدة\n' +
                '/help - عرض هذه المساعدة'
            await provider.sendTextMessage(chatId, helpMessage)
            break
        }

        default: {
            // Treat unknown commands as regular messages
            console.log('Telegram: Unknown command, treating as message:', command)
            await handleMessageEvent(supabase, provider, tenantId, schemaName, event, channelConfig)
        }
    }
}

// =====================================================
// CALLBACK QUERY HANDLING (Inline Keyboard Button Clicks)
// =====================================================

async function handleCallbackQueryEvent(
    supabase: ReturnType<typeof createClient>,
    provider: TelegramProvider,
    tenantId: string,
    schemaName: string,
    event: TelegramWebhookEvent,
    channelConfig: ChannelConfig
): Promise<void> {
    if (!event.callbackQuery) return

    const { id: callbackId, data: callbackData } = event.callbackQuery
    const chatId = event.chatId

    console.log('Telegram: Callback query received:', { callbackData, chatId })

    // Acknowledge the callback query immediately
    await provider.answerCallbackQuery(callbackId)

    // Handle specific callback data
    if (callbackData === 'CREATE_TICKET') {
        // Resolve contact
        const contact = await resolveTelegramContact(supabase, tenantId, chatId)
        if (!contact) {
            await provider.sendTextMessage(chatId, 'عذراً، حدث خطأ. يرجى المحاولة مرة أخرى.')
            return
        }

        await provider.sendTextMessage(
            chatId,
            'سيتم إنشاء تذكرة دعم لك. يرجى وصف مشكلتك بالتفصيل.'
        )
    } else {
        console.log('Telegram: Unhandled callback data:', callbackData)
    }
}

// =====================================================
// HELPER FUNCTIONS
// =====================================================

/**
 * Check if sender is rate limited
 */
function checkRateLimit(chatId: string): boolean {
    const now = Date.now()
    const entry = rateLimitMap.get(chatId)

    if (!entry) {
        rateLimitMap.set(chatId, { count: 1, windowStart: now })
        return false
    }

    if (now - entry.windowStart < RATE_LIMIT_WINDOW_MS) {
        entry.count++
        if (entry.count > RATE_LIMIT_MESSAGES) {
            return true
        }
        return false
    }

    rateLimitMap.set(chatId, { count: 1, windowStart: now })
    return false
}

function buildDisplayName(firstName?: string, lastName?: string, username?: string): string {
    const parts = [firstName, lastName].filter(Boolean)
    if (parts.length > 0) return parts.join(' ')
    return username || 'Unknown'
}

// =====================================================
// TYPES
// =====================================================

interface ChannelConfig {
    provider_type: string
    config: Record<string, unknown>
    webhook_secret?: string
    is_enabled?: boolean
    auth_settings?: {
        session_timeout_minutes?: number
        authenticated_greeting?: string
        unauthenticated_greeting?: string
        allow_guest_tickets?: boolean
    }
}

interface TenantInfo {
    schemaName: string
    channelConfig: ChannelConfig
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

interface ContactInfo {
    contact_id: string
    user_id: string | null
    auth_status: string
    display_name: string | null
}

interface SessionInfo {
    session_id: string
    is_new_session: boolean
    user_id: string | null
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

interface AIContext {
    channel: 'telegram'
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

// =====================================================
// DATABASE FUNCTIONS
// =====================================================

/**
 * Get tenant config using tenant_id (URL parameter approach)
 * Unlike Messenger which searches by page_id, we directly look up by tenant_id
 */
async function getTenantConfig(
    supabase: ReturnType<typeof createClient>,
    tenantId: string
): Promise<TenantInfo | null> {
    const { data, error } = await supabase.rpc('get_telegram_config', {
        p_tenant_id: tenantId,
    })

    if (error) {
        console.error('Error getting Telegram config:', error)
        return null
    }

    if (data && data.length > 0) {
        const channel = data[0]
        return {
            schemaName: channel.tenant_schema_name,
            channelConfig: {
                provider_type: channel.provider_type || 'telegram_bot',
                config: channel.config || {},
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
    const { data } = await supabase.rpc('check_telegram_processed', {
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
    await supabase.rpc('mark_telegram_processed', {
        p_tenant_id: tenantId,
        p_message_id: messageId,
        p_contact_id: contactId,
    })
}

async function resolveTelegramContact(
    supabase: ReturnType<typeof createClient>,
    tenantId: string,
    chatId: string,
    username?: string,
    firstName?: string,
    lastName?: string
): Promise<ContactInfo | null> {
    const { data, error } = await supabase.rpc('resolve_telegram_contact', {
        p_tenant_id: tenantId,
        p_chat_id: chatId,
        p_username: username || null,
        p_first_name: firstName || null,
        p_last_name: lastName || null,
    })

    if (error) {
        console.error('resolve_telegram_contact error:', error)
        return null
    }

    return data?.[0] || null
}

async function getOrCreateSession(
    supabase: ReturnType<typeof createClient>,
    tenantId: string,
    contactId: string,
    timeoutMinutes: number
): Promise<SessionInfo | null> {
    const { data, error } = await supabase.rpc('create_telegram_session', {
        p_tenant_id: tenantId,
        p_contact_id: contactId,
        p_session_timeout_minutes: timeoutMinutes,
    })

    if (error) {
        console.error('create_telegram_session error:', error)
        return null
    }

    return data?.[0] || null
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

function buildAIContext(
    contact: ContactInfo,
    session: SessionInfo,
    channelConfig: ChannelConfig
): AIContext {
    const context: AIContext = {
        channel: 'telegram',
        auth_status: contact.auth_status,
        is_new_session: session.is_new_session,
    }

    if (contact.display_name) {
        context.customer_name = contact.display_name
    }

    if (contact.auth_status === 'authenticated') {
        context.greeting = channelConfig.auth_settings?.authenticated_greeting
    } else {
        context.greeting = channelConfig.auth_settings?.unauthenticated_greeting
    }

    return context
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
            channel: 'telegram',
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
    provider: TelegramProvider,
    chatId: string,
    type: keyof typeof TELEGRAM_FALLBACK_MESSAGES.ar
): Promise<void> {
    const message = TELEGRAM_FALLBACK_MESSAGES.ar[type]
    await provider.sendTextMessage(chatId, message)
}

async function createEscalationTicket(
    supabase: ReturnType<typeof createClient>,
    schemaName: string,
    contact: ContactInfo,
    originalMessage: string,
    error: unknown,
    tenantId: string
): Promise<void> {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error'

    console.log('Telegram: Creating escalation ticket for AI failure', {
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
            subject: `[تليجرام] رسالة تحتاج تصعيد - فشل المساعد الذكي`,
            description: `تم استلام رسالة من عميل عبر تليجرام ولم يتمكن المساعد الذكي من معالجتها.

**رسالة العميل:**
${originalMessage}

**سبب الفشل:**
${errorMessage}

**معلومات التواصل:**
- معرف جهة الاتصال: ${contact.contact_id}
- حالة المصادقة: ${contact.auth_status}`,
            category_id,
            priority_id,
            source: 'telegram',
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
            console.log('Escalation ticket created for Telegram contact:', contact.contact_id)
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
    provider: TelegramProvider,
    chatId: string,
    sessionId: string,
    channelConfig: ChannelConfig
): Promise<void> {
    if (!suggestion?.should_create_ticket) return

    // F1: Check if guest tickets are allowed for unauthenticated contacts
    if (contact.auth_status === 'unauthenticated') {
        const authSettings = channelConfig.auth_settings as Record<string, unknown> || {}
        if (!authSettings.allow_guest_tickets) {
            console.log('Telegram: Guest tickets not allowed for this tenant')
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
            subject: suggestion.subject || 'تذكرة من تليجرام',
            description: suggestion.description || '',
            category_id: suggestion.category_id || categories[0].category_id,
            priority_id: categories[0].priority_id,
            source: 'telegram',
            requester_id: contact.user_id || null,
            telegram_contact_id: contact.contact_id,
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

            // F3: Update telegram_contact with linked ticket metadata
            await supabase.rpc('execute_sql', {
                sql: `UPDATE ${schemaName}.telegram_contacts SET metadata = COALESCE(metadata, '{}'::jsonb) || $1, updated_at = NOW() WHERE id = $2`,
                params: [JSON.stringify({ last_ticket_id: ticketId, last_ticket_number: ticketNumber }), contact.contact_id],
            })

            await provider.sendTextMessage(
                chatId,
                `✅ تم إنشاء تذكرة دعم برقم #${ticketNumber}. سيتواصل معك فريق الدعم قريباً.`
            )
        }
    } catch (err) {
        console.error('Error creating ticket from suggestion:', err)
    }
}
