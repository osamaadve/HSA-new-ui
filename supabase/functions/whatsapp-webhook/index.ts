/**
 * WhatsApp Webhook Edge Function
 * 
 * Receives incoming WhatsApp messages from the provider (WAHA, Meta, etc.),
 * processes them through the AI chatbot, and sends responses.
 * 
 * Features:
 * - Provider abstraction (supports WAHA, Meta Cloud, Twilio)
 * - Webhook signature verification
 * - Message deduplication (atomic claim)
 * - FAST ACKNOWLEDGMENT: Returns 200 OK immediately to prevent Meta retries
 * - Async processing via EdgeRuntime.waitUntil()
 * - Contact resolution with auth modes
 * - Session management (30-min timeout)
 * - AI chat integration via ai-chat-rag
 * - Graceful degradation with fallback messages
 * - Ticket creation support
 */

import { serve } from 'https://deno.land/std@0.208.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import {
    createProviderFromChannelConfig,
    sanitizeMessageContent,
    FALLBACK_MESSAGES,
    type WhatsAppProvider,
    type WebhookEvent,
} from '../_shared/whatsapp-providers/mod.ts'

// Declare EdgeRuntime for Supabase Edge Functions async processing
declare const EdgeRuntime: { waitUntil: (promise: Promise<unknown>) => void } | undefined

// =====================================================
// CONFIGURATION
// =====================================================

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
const AI_CHAT_RAG_URL = `${SUPABASE_URL}/functions/v1/ai-chat-rag`

// Session timeout in minutes (24h = matches WhatsApp free messaging window)
const SESSION_TIMEOUT_MINUTES = 1440

// =====================================================
// CORS HEADERS
// =====================================================

const corsHeaders = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-waha-signature, x-hub-signature-256',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

// =====================================================
// MAIN HANDLER
// =====================================================

serve(async (req) => {
    // Handle CORS preflight - no auth required
    if (req.method === 'OPTIONS') {
        return new Response(null, { headers: corsHeaders })
    }

    // Handle Meta Cloud webhook verification (GET request) - MUST BE PUBLIC
    // Meta doesn't send auth headers during verification
    if (req.method === 'GET') {
        const url = new URL(req.url)
        const mode = url.searchParams.get('hub.mode')
        const token = url.searchParams.get('hub.verify_token')
        const challenge = url.searchParams.get('hub.challenge')

        console.log('Webhook GET request:', { mode, token: token ? 'provided' : 'missing', hasChallenge: !!challenge })

        // Meta sends hub.mode=subscribe, hub.verify_token=<your token>, hub.challenge=<random>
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
                        // Get WhatsApp config directly for this tenant
                        const { data: configs } = await supabase.rpc('get_whatsapp_config', {
                            p_tenant_id: tenant.id
                        })

                        if (configs && configs.length > 0) {
                            const config = configs[0]
                            const configuredToken = config.config?.verify_token || 
                                                   config.config?.verifyToken ||
                                                   config.webhook_secret

                            console.log('Checking tenant:', tenant.schema_name, 'Token match:', configuredToken === token)

                            if (configuredToken && configuredToken === token) {
                                console.log('✓ Webhook verified successfully for tenant:', tenant.schema_name)
                                return new Response(challenge, {
                                    status: 200,
                                    headers: { 'Content-Type': 'text/plain' }
                                })
                            }
                        }
                    } catch (error) {
                        console.error('Error checking tenant:', tenant.schema_name, error)
                    }
                }
            }

            console.error('✗ Webhook verification failed: token mismatch')
            return new Response('Forbidden', { status: 403 })
        }

        // Non-Meta GET (e.g. WAHA health check or browser ping) — just acknowledge
        return new Response('OK', { status: 200 })
    }

    // Only accept POST requests for webhook events
    if (req.method !== 'POST') {
        return new Response('Method not allowed', { status: 405, headers: corsHeaders })
    }

    const startTime = Date.now()
    
    console.log('=== Webhook POST Request Received ===')
    console.log('Headers:', {
        'x-hub-signature-256': req.headers.get('x-hub-signature-256'),
        'x-waha-signature': req.headers.get('x-waha-signature'),
        'user-agent': req.headers.get('user-agent'),
        'content-type': req.headers.get('content-type'),
    })

    try {
        // Get raw body for signature verification
        const rawBody = await req.text()
        console.log('Raw body received, length:', rawBody.length)

        // Parse body
        let payload: unknown
        try {
            payload = JSON.parse(rawBody)
            console.log('Payload parsed successfully')
        } catch {
            console.error('Invalid JSON payload')
            return new Response('Invalid JSON', { status: 400, headers: corsHeaders })
        }

        // Extract session/tenant info from payload
        const sessionName = extractSessionName(payload)
        console.log('Session name extracted:', sessionName)
        
        if (!sessionName) {
            console.warn('No session name in webhook payload')
            return new Response('Missing session', { status: 400, headers: corsHeaders })
        }

        // Initialize Supabase client
        const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)

        // Get tenant from session name (format: tenant_<name>)
        const tenantInfo = await getTenantFromSession(supabase, sessionName)
        console.log('Tenant lookup result:', tenantInfo ? 'Found' : 'Not found')
        
        if (!tenantInfo) {
            console.error('Tenant not found for session:', sessionName)
            return new Response('Tenant not found', { status: 404, headers: corsHeaders })
        }

        const { tenantId, schemaName, channelConfig } = tenantInfo
        console.log('Tenant info:', {
            tenantId,
            schemaName,
            providerType: channelConfig.provider_type,
            hasWebhookSecret: !!channelConfig.webhook_secret,
        })

        // Create provider from channel config
        const provider = createProviderFromChannelConfig(channelConfig)
        console.log('Provider created:', provider ? provider.name : 'Failed')
        
        if (!provider) {
            console.error('Failed to create provider for tenant:', tenantId)
            return new Response('Provider not configured', { status: 500, headers: corsHeaders })
        }

        // Verify webhook signature
        const signature = req.headers.get('x-waha-signature') ||
            req.headers.get('x-hub-signature-256') ||
            req.headers.get('x-twilio-signature')

        const isValidSignature = await provider.verifyWebhookSignature(signature, rawBody)
        if (!isValidSignature) {
            console.error('SECURITY: Invalid webhook signature', {
                tenantId,
                sessionName,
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
        // For MESSAGE events: Claim message first, return 200 immediately, process async
        // This prevents Meta from timing out (30s) and retrying, which causes duplicates
        if (event.type === 'message') {
            const message = event.message!
            
            // Check if integration is enabled (fast check)
            if (channelConfig.is_enabled === false) {
                console.log('WhatsApp integration disabled for tenant:', tenantId)
                return new Response(JSON.stringify({ status: 'disabled' }), {
                    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
                })
            }
            
            // CRITICAL: Atomic deduplication BEFORE returning 200
            // This prevents race conditions even with async processing
            const claimed = await tryClaimMessage(supabase, tenantId, message.messageId)
            if (!claimed) {
                console.log('Message already being processed (dedup):', message.messageId)
                return new Response(JSON.stringify({ status: 'duplicate' }), {
                    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
                })
            }
            
            // Return 200 OK immediately to Meta to prevent retry
            // Then process the message asynchronously
            const processingPromise = handleMessageEventAsync(
                supabase, provider, tenantId, schemaName, event, channelConfig, startTime
            )
            
            // Use EdgeRuntime.waitUntil if available (Supabase Edge Functions)
            // This allows the response to return while processing continues
            if (typeof EdgeRuntime !== 'undefined' && EdgeRuntime.waitUntil) {
                EdgeRuntime.waitUntil(processingPromise)
                console.log('Message processing started async, returning 200 OK immediately')
                return new Response(JSON.stringify({ status: 'accepted', async: true }), {
                    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
                })
            } else {
                // Fallback: process synchronously (for local dev or environments without waitUntil)
                await processingPromise
                const duration = Date.now() - startTime
                console.log(`Webhook processed in ${duration}ms`, { tenantId, eventType: event.type })
                return new Response(JSON.stringify({ status: 'ok', duration }), {
                    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
                })
            }
        }
        
        // For non-message events (ack, status): process synchronously (they're fast)
        switch (event.type) {
            case 'message.ack':
                await handleAckEvent(supabase, schemaName, event)
                break

            case 'session.status':
                await handleSessionStatusEvent(supabase, schemaName, event)
                break

            default:
                console.log('Unhandled event type:', event.type)
        }

        const duration = Date.now() - startTime
        console.log(`Webhook processed in ${duration}ms`, { tenantId, eventType: event.type })

        return new Response(JSON.stringify({ status: 'ok', duration }), {
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        })

    } catch (error) {
        console.error('Webhook handler error:', error)
        return new Response(
            JSON.stringify({ error: 'Internal server error' }),
            { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
    }
})

// =====================================================
// MESSAGE HANDLING (ASYNC)
// =====================================================

/**
 * Async message handler - called AFTER dedup claim and 200 OK response.
 * This function handles the actual message processing (AI, sending response, etc.)
 * The dedup check and enabled check are done BEFORE this is called.
 */
async function handleMessageEventAsync(
    supabase: ReturnType<typeof createClient>,
    provider: WhatsAppProvider,
    tenantId: string,
    schemaName: string,
    event: WebhookEvent,
    channelConfig: ChannelConfig,
    startTime: number
): Promise<void> {
    try {
        const message = event.message!

        // Sanitize message content
        const sanitizedText = sanitizeMessageContent(message.text)
        if (!sanitizedText.trim()) {
            console.log('Empty message ignored after sanitization')
            return
        }

        // Resolve contact (creates if new, returns auth status)
        // Determine reply address (use rawChatId for NOWEB @lid format)
        const replyAddress = message.rawChatId || message.from

        const contact = await resolveContact(supabase, tenantId, message.from, message.contactName)
        if (!contact) {
            console.error('Failed to resolve contact:', message.from)
            await sendFallbackMessage(provider, replyAddress, 'ai_error')
            return
        }

        // Auto-add new contacts to configured broadcast lists
        if (contact.is_new_contact) {
            try {
                await supabase.rpc('auto_add_contact_to_lists', {
                    p_tenant_id: tenantId,
                    p_platform: 'whatsapp',
                    p_contact_id: contact.contact_id,
                    p_phone_number: message.from,
                    p_display_name: contact.customer_name || message.contactName || null,
                })
            } catch { /* non-critical - don't block message processing */ }
        }

        // Phase 7: Update last_user_message_at for messaging window tracking
        try {
            await supabase.rpc('execute_sql', {
                sql: `UPDATE ${schemaName}.whatsapp_contacts SET last_user_message_at = NOW() WHERE id = $1`,
                params: [contact.contact_id],
            })
        } catch { /* non-critical */ }

        // Get or create chat session
        const sessionTimeout = channelConfig.auth_settings?.session_timeout_minutes || SESSION_TIMEOUT_MINUTES
        const session = await getOrCreateSession(supabase, tenantId, contact.contact_id, sessionTimeout)
        if (!session) {
            console.error('Failed to get/create session')
            await sendFallbackMessage(provider, replyAddress, 'ai_error')
            return
        }

        // Phase 7: Check session mode before AI
        const sessionMode = await getSessionMode(supabase, tenantId, session.session_id)
        if (sessionMode === 'human') {
            // In human mode: store user message (AI won't store it since AI is skipped)
            await storeMessage(supabase, schemaName, {
                sessionId: session.session_id,
                role: 'user',
                content: sanitizedText,
                channel: 'whatsapp',
                externalMessageId: message.messageId,
            })
            console.log('WhatsApp: Session in HUMAN mode, stored user msg, skipping AI for session:', session.session_id)
            return
        }
        if (sessionMode === 'paused') {
            await storeMessage(supabase, schemaName, {
                sessionId: session.session_id,
                role: 'user',
                content: sanitizedText,
                channel: 'whatsapp',
                externalMessageId: message.messageId,
            })
            console.log('WhatsApp: Session PAUSED, stored user msg, skipping AI for session:', session.session_id)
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
                    p_platform: 'whatsapp',
                    p_contact_id: contact.contact_id,
                })
                if (tierData?.[0]) {
                    contactTier = 'recognized'
                    recognizedTags = tierData[0].member_tags
                    recognizedCustomFields = tierData[0].custom_fields
                }
            } catch (err) {
                console.warn('Tier detection failed, defaulting to anonymous:', err)
            }
        }

        // Build context based on auth status
        const context = await buildAIContext(supabase, schemaName, contact, session, channelConfig)
        context.contact_tier = contactTier
        context.contact_id = contact.contact_id
        context.platform = 'whatsapp'
        if (recognizedTags) context.recognized_tags = recognizedTags
        if (recognizedCustomFields) context.recognized_custom_fields = recognizedCustomFields

        // Call AI chat RAG
        const effectiveUserId = contact.user_id || `whatsapp:${contact.contact_id}`
        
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
            console.error('AI chat error:', error)
            await sendFallbackMessage(provider, replyAddress, 'ai_error')
            await createEscalationTicket(supabase, schemaName, contact, sanitizedText, error, tenantId)
            return
        }

        // Validate AI response
        const responseText = aiResponse.message || aiResponse.response || aiResponse.text || ''
        if (!responseText) {
            console.error('AI response empty or missing:', JSON.stringify(aiResponse))
            await sendFallbackMessage(provider, replyAddress, 'ai_error')
            return
        }

        // Use rawChatId for replying (preserves @lid format for NOWEB engine)
        const replyTo = replyAddress
        console.log('Sending AI response:', { to: message.from, rawChatId: message.rawChatId, replyTo, textLength: responseText.length })

        // Send AI response via WhatsApp
        const sendResult = await provider.sendTextMessage(replyTo, responseText)

        // Note: ai-chat-rag already stored the assistant message
        // Only update delivery status + external_message_id on the existing record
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
                session.session_id,
                aiResponse.ticket_suggestion,
                channelConfig,
                provider
            )
        }

        // Auto-tag contact interests from AI response (if AI detected topics)
        if (aiResponse.detected_interests && Array.isArray(aiResponse.detected_interests)) {
            for (const interest of aiResponse.detected_interests) {
                try {
                    await supabase.rpc('tag_contact_interest', {
                        p_tenant_id: tenantId,
                        p_platform: 'whatsapp',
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
        if (contactTier === 'anonymous' && channelConfig.auth_settings?.auto_conversion?.auto_recognize?.enabled) {
            try {
                const { data: recognized } = await supabase.rpc('evaluate_auto_recognize', {
                    p_tenant_id: tenantId,
                    p_platform: 'whatsapp',
                    p_contact_id: contact.contact_id,
                    p_config: channelConfig.auth_settings.auto_conversion.auto_recognize,
                })
                if (recognized) {
                    console.log(`WhatsApp: Auto-recognized contact ${contact.contact_id}`)
                }
            } catch { /* non-critical */ }
        }

        const duration = Date.now() - startTime
        console.log(`Async message processing completed in ${duration}ms`, { tenantId })
    } catch (error) {
        console.error('Async message handler error:', error)
        // Error is logged but not thrown - we already returned 200 to Meta
    }
}

// =====================================================
// ACK EVENT HANDLING (Delivery Status)
// =====================================================

async function handleAckEvent(
    supabase: ReturnType<typeof createClient>,
    schemaName: string,
    event: WebhookEvent
): Promise<void> {
    if (!event.ack) return

    const { messageId, status } = event.ack

    // Update message delivery status
    await supabase.rpc('execute_sql', {
        sql: `
      UPDATE ${schemaName}.chat_messages
      SET delivery_status = $1, updated_at = NOW()
      WHERE external_message_id = $2
    `,
        params: [status, messageId],
    })

    // #5: Update template usage status + denormalized counters when delivery status changes
    if (status === 'delivered' || status === 'read' || status === 'failed') {
        try {
            // Update usage record status (match by the message's external_message_id)
            // The chat_message with this external_message_id was stored with template metadata
            const { data: msgData } = await supabase.rpc('execute_sql', {
                sql: `SELECT metadata FROM ${schemaName}.chat_messages WHERE external_message_id = $1 AND metadata->>'is_template' = 'true' LIMIT 1`,
                params: [messageId],
            })
            if (msgData?.[0]?.metadata) {
                const templateName = msgData[0].metadata.template_name
                if (templateName) {
                    // Update denormalized counter on the template
                    const counterCol = status === 'delivered' ? 'total_delivered'
                        : status === 'read' ? 'total_read'
                        : 'total_failed'
                    await supabase.rpc('execute_sql', {
                        sql: `UPDATE ${schemaName}.whatsapp_templates SET ${counterCol} = ${counterCol} + 1 WHERE name = $1`,
                        params: [templateName],
                    })
                }
            }
        } catch {
            // Non-critical — don't fail the ack handler
        }
    }
}

// =====================================================
// SESSION STATUS HANDLING
// =====================================================

async function handleSessionStatusEvent(
    supabase: ReturnType<typeof createClient>,
    schemaName: string,
    event: WebhookEvent
): Promise<void> {
    if (!event.sessionStatus) return

    const status = event.sessionStatus.isConnected ? 'connected' :
        event.sessionStatus.qrCodeNeeded ? 'qr_needed' : 'disconnected'

    // Update channel status
    await supabase.rpc('execute_sql', {
        sql: `
      UPDATE ${schemaName}.messaging_channels
      SET session_status = $1,
          last_connected_at = CASE WHEN $1 = 'connected' THEN NOW() ELSE last_connected_at END,
          updated_at = NOW()
      WHERE channel_type = 'whatsapp'
    `,
        params: [status],
    })
}

// =====================================================
// HELPER FUNCTIONS
// =====================================================

function extractSessionName(payload: unknown): string | null {
    const p = payload as Record<string, unknown>
    return (p.session as string) || (p.entry?.[0]?.id as string) || null
}

interface TenantInfo {
    tenantId: string
    schemaName: string
    channelConfig: ChannelConfig
}

interface ChannelConfig {
    provider_type: string
    config: Record<string, unknown>
    session_name?: string
    webhook_secret?: string
    is_enabled?: boolean
    auth_settings?: {
        allow_guest_tickets?: boolean
        require_name_for_guest?: boolean
        session_timeout_minutes?: number
        authenticated_greeting?: string
        unauthenticated_greeting?: string
    }
}

async function getTenantFromSession(
    supabase: ReturnType<typeof createClient>,
    sessionName: string
): Promise<TenantInfo | null> {
    // Use the dedicated RPC to find tenant by session name
    const { data, error } = await supabase.rpc('get_whatsapp_channel_by_session', {
        p_session_name: sessionName,
    })

    if (error) {
        console.error('Error getting tenant from session:', error)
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
                session_name: channel.session_name,
                webhook_secret: channel.webhook_secret,
                auth_settings: channel.auth_settings,
                is_enabled: channel.is_enabled,
            },
        }
    }

    // Fallback: try to parse tenant name from session name (for backward compatibility)
    const match = sessionName.match(/^tenant_(.+)$/)
    if (match) {
        const { data: tenant } = await supabase
            .from('tenants')
            .select('id, schema_name')
            .eq('schema_name', `tenant_${match[1]}`)
            .single()

        if (tenant) {
            // Use another RPC call to get the channel for this specific tenant
            const { data: channelData } = await supabase.rpc('get_whatsapp_channel_by_session', {
                p_session_name: 'default',  // Try default session
            })

            if (channelData && channelData.length > 0 && channelData[0].tenant_id === tenant.id) {
                const channel = channelData[0]
                return {
                    tenantId: channel.tenant_id,
                    schemaName: channel.tenant_schema_name,
                    channelConfig: {
                        provider_type: channel.provider_type,
                        config: channel.config,
                        session_name: channel.session_name,
                        webhook_secret: channel.webhook_secret,
                        auth_settings: channel.auth_settings,
                        is_enabled: channel.is_enabled,
                    },
                }
            }
        }
    }

    return null
}


/**
 * Atomic message deduplication - tries to claim the message for processing.
 * Returns TRUE only if this request successfully claimed the message.
 * Uses INSERT ON CONFLICT to prevent race conditions between parallel webhook calls.
 */
async function tryClaimMessage(
    supabase: ReturnType<typeof createClient>,
    tenantId: string,
    messageId: string,
    contactId?: string
): Promise<boolean> {
    const { data, error } = await supabase.rpc('try_claim_message', {
        p_tenant_id: tenantId,
        p_message_id: messageId,
        p_contact_id: contactId || null,
    })
    
    if (error) {
        console.error('try_claim_message error:', error)
        // On error, allow processing to continue (fail-open for reliability)
        // but log for monitoring
        return true
    }
    
    return data === true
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
    customer_name: string | null
    customer_email: string | null
    recent_tickets: Array<{
        id: string
        number: number
        subject: string
        status: string
    }>
    is_new_contact: boolean
}

async function resolveContact(
    supabase: ReturnType<typeof createClient>,
    tenantId: string,
    phoneNumber: string,
    displayName?: string
): Promise<ContactInfo | null> {
    const { data, error } = await supabase.rpc('resolve_whatsapp_contact', {
        p_tenant_id: tenantId,
        p_phone_number: phoneNumber,
        p_whatsapp_name: displayName,
    })

    if (error) {
        console.error('resolve_whatsapp_contact error:', error)
        return null
    }

    return data?.[0] || null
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
    timeoutMinutes: number
): Promise<SessionInfo | null> {
    const { data, error } = await supabase.rpc('create_whatsapp_session', {
        p_tenant_id: tenantId,
        p_contact_id: contactId,
        p_session_timeout_minutes: timeoutMinutes,
    })

    if (error) {
        console.error('create_whatsapp_session error:', error)
        return null
    }

    return data?.[0] || null
}

interface MessageData {
    sessionId: string
    role: 'user' | 'assistant' | 'agent' | 'system'
    content: string
    channel?: string
    externalMessageId?: string
    deliveryStatus?: string
    agentId?: string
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
        (session_id, role, content, channel, external_message_id, delivery_status, agent_id, metadata)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
    `,
        params: [
            data.sessionId,
            data.role,
            data.content,
            data.channel || 'web',
            data.externalMessageId,
            data.deliveryStatus,
            data.agentId,
            JSON.stringify(data.metadata || {}),
        ],
    })
}

interface AIContext {
    channel: 'whatsapp'
    auth_status: string
    customer_name?: string
    customer_email?: string
    recent_tickets?: unknown[]
    is_new_session: boolean
    greeting?: string
    contact_tier?: string
    contact_id?: string
    platform?: string
    recognized_tags?: unknown
    recognized_custom_fields?: unknown
}

async function buildAIContext(
    supabase: ReturnType<typeof createClient>,
    schemaName: string,
    contact: ContactInfo,
    session: SessionInfo,
    channelConfig: ChannelConfig
): Promise<AIContext> {
    const context: AIContext = {
        channel: 'whatsapp',
        auth_status: contact.auth_status,
        is_new_session: session.is_new_session,
    }

    if (contact.auth_status === 'authenticated') {
        context.customer_name = contact.customer_name || undefined
        context.customer_email = contact.customer_email || undefined
        context.recent_tickets = contact.recent_tickets
        context.greeting = channelConfig.auth_settings?.authenticated_greeting
    } else {
        context.greeting = channelConfig.auth_settings?.unauthenticated_greeting
    }

    return context
}

interface AIResponse {
    message: string
    response?: string
    text?: string
    sources?: Array<{ title: string; url?: string }>
    ticket_suggestion?: {
        should_create_ticket: boolean
        subject?: string
        description?: string
        category_id?: string
        priority?: string
        problem_summary?: string
    }
    detected_interests?: Array<{
        type: 'product' | 'service' | 'category' | 'topic'
        reference_id?: string
        name?: string
        confidence?: number
    }>
}

async function callAIChatRag(
    tenantId: string,
    sessionId: string,
    userId: string | null,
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
            channel: 'whatsapp',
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
    provider: WhatsAppProvider,
    to: string,
    type: keyof typeof FALLBACK_MESSAGES.ar
): Promise<void> {
    const message = FALLBACK_MESSAGES.ar[type]
    await provider.sendTextMessage(to, message)
}

async function createEscalationTicket(
    supabase: ReturnType<typeof createClient>,
    schemaName: string,
    contact: ContactInfo,
    originalMessage: string,
    error: unknown,
    tenantId?: string
): Promise<void> {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error'
    
    console.log('Creating escalation ticket for AI failure', {
        contactId: contact.contact_id,
        error: errorMessage,
    })

    try {
        // Get first available category and priority for escalation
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
            console.error('No categories/priorities found for escalation ticket')
            return
        }

        const { category_id, priority_id } = categories[0]

        // Build ticket data
        const ticketData = {
            subject: `[واتساب] رسالة تحتاج تصعيد - فشل المساعد الذكي`,
            description: `تم استلام رسالة من عميل عبر واتساب ولم يتمكن المساعد الذكي من معالجتها.

**رسالة العميل:**
${originalMessage}

**سبب الفشل:**
${errorMessage}

**معلومات التواصل:**
- رقم الهاتف: ${contact.customer_name ? `${contact.customer_name} - ` : ''}معرف جهة الاتصال: ${contact.contact_id}
- حالة المصادقة: ${contact.auth_status}`,
            category_id,
            priority_id,
            source: 'whatsapp',
            requester_id: contact.user_id || null,
            metadata: {
                whatsapp_contact_id: contact.contact_id,
                ai_failure: true,
                original_message: originalMessage.substring(0, 500),
            },
        }

        // Call create_ticket RPC if tenant_id is provided
        if (tenantId) {
            const { error: ticketError } = await supabase.rpc('create_ticket', {
                p_tenant_id: tenantId,
                p_ticket_data: ticketData,
                p_user_id: contact.user_id || null,
            })

            if (ticketError) {
                console.error('Failed to create escalation ticket:', ticketError)
            } else {
                console.log('Escalation ticket created successfully for contact:', contact.contact_id)
            }
        } else {
            // Fallback: Insert directly if no tenant_id
            await supabase.rpc('execute_sql', {
                sql: `
                    INSERT INTO ${schemaName}.tickets (
                        subject, description, category_id, priority_id, 
                        source, requester_id, whatsapp_contact_id, metadata, status
                    ) VALUES ($1, $2, $3, $4, 'whatsapp', $5, $6, $7, 'open')
                `,
                params: [
                    ticketData.subject,
                    ticketData.description,
                    category_id,
                    priority_id,
                    contact.user_id,
                    contact.contact_id,
                    JSON.stringify(ticketData.metadata),
                ],
            })
            console.log('Escalation ticket created via direct insert for contact:', contact.contact_id)
        }
    } catch (err) {
        console.error('Error creating escalation ticket:', err)
    }
}

async function handleTicketSuggestion(
    supabase: ReturnType<typeof createClient>,
    schemaName: string,
    tenantId: string,
    contact: ContactInfo,
    sessionId: string,
    suggestion: AIResponse['ticket_suggestion'],
    channelConfig: ChannelConfig,
    provider?: WhatsAppProvider
): Promise<void> {
    if (!suggestion?.should_create_ticket) return

    // Check if auto-creation is allowed for this contact type
    if (contact.auth_status === 'unauthenticated') {
        if (!channelConfig.auth_settings?.allow_guest_tickets) {
            console.log('Guest tickets not allowed for this tenant')
            return
        }
    }

    console.log('Ticket suggestion received', {
        contactId: contact.contact_id,
        subject: suggestion.subject,
        category_id: suggestion.category_id,
        priority: suggestion.priority,
    })

    try {
        // Validate required fields
        if (!suggestion.subject || !suggestion.description) {
            console.warn('Ticket suggestion missing required fields')
            return
        }

        // Get priority_id - either from suggestion or default
        let priorityId = suggestion.priority ? null : null
        let categoryId = suggestion.category_id || null

        // If no category, get the first available one
        if (!categoryId || !priorityId) {
            const { data: defaults } = await supabase.rpc('execute_sql', {
                sql: `
                    SELECT 
                        c.id as category_id,
                        p.id as priority_id
                    FROM ${schemaName}.ticket_categories c
                    CROSS JOIN ${schemaName}.ticket_priorities p
                    WHERE c.is_active = true
                    ${categoryId ? 'AND c.id = $1' : ''}
                    ORDER BY p.level ASC
                    LIMIT 1
                `,
                params: categoryId ? [categoryId] : [],
            })

            if (defaults?.[0]) {
                categoryId = categoryId || defaults[0].category_id
                priorityId = priorityId || defaults[0].priority_id
            }
        }

        if (!categoryId || !priorityId) {
            console.error('Could not determine category or priority for ticket')
            return
        }

        // Build ticket data
        const ticketData = {
            subject: suggestion.subject.substring(0, 255),
            description: `${suggestion.description}\n\n---\n_تم إنشاء هذه التذكرة تلقائياً من محادثة واتساب_`,
            category_id: categoryId,
            priority_id: priorityId,
            source: 'whatsapp',
            requester_id: contact.user_id || null,
            whatsapp_contact_id: contact.contact_id,
            chat_session_id: sessionId,
            metadata: {
                ai_suggested: true,
                problem_summary: suggestion.problem_summary || null,
            },
        }

        // Create ticket via RPC
        const { data: ticketResult, error: ticketError } = await supabase.rpc('create_ticket', {
            p_tenant_id: tenantId,
            p_ticket_data: ticketData,
            p_user_id: contact.user_id || null,
        })

        if (ticketError) {
            console.error('Failed to create ticket from suggestion:', ticketError)
            return
        }

        const ticketNumber = ticketResult?.ticket_number || 'N/A'
        console.log('Ticket created from AI suggestion:', {
            ticketId: ticketResult?.id,
            ticketNumber,
            contactId: contact.contact_id,
        })

        // Update chat session with ticket reference
        await supabase.rpc('execute_sql', {
            sql: `
                UPDATE ${schemaName}.chat_sessions
                SET ticket_id = $1, updated_at = NOW()
                WHERE id = $2
            `,
            params: [ticketResult?.id, sessionId],
        })

        // Update whatsapp_contact with linked ticket (optional tracking)
        await supabase.rpc('execute_sql', {
            sql: `
                UPDATE ${schemaName}.whatsapp_contacts
                SET metadata = metadata || $1, updated_at = NOW()
                WHERE id = $2
            `,
            params: [
                JSON.stringify({ last_ticket_id: ticketResult?.id, last_ticket_number: ticketNumber }),
                contact.contact_id,
            ],
        })

        // Send confirmation message to customer via WhatsApp
        if (provider) {
            const confirmationMessage = contact.auth_status === 'authenticated'
                ? `✅ تم إنشاء تذكرة دعم برقم: ${ticketNumber}\n\nسيتواصل معك أحد ممثلي الدعم قريباً. يمكنك متابعة حالة التذكرة من حسابك.`
                : `✅ تم إنشاء تذكرة دعم برقم: ${ticketNumber}\n\nسنتواصل معك قريباً على هذا الرقم. شكراً لتواصلك معنا.`

            try {
                // Get phone number from contact
                const { data: contactData } = await supabase.rpc('execute_sql', {
                    sql: `SELECT phone_number FROM ${schemaName}.whatsapp_contacts WHERE id = $1`,
                    params: [contact.contact_id],
                })

                if (contactData?.[0]?.phone_number) {
                    await provider.sendTextMessage(contactData[0].phone_number, confirmationMessage)
                    console.log('Ticket confirmation sent to customer')
                }
            } catch (sendError) {
                console.warn('Failed to send ticket confirmation:', sendError)
            }
        }

    } catch (err) {
        console.error('Error handling ticket suggestion:', err)
    }
}

