/**
 * WhatsApp Webhook Edge Function
 * 
 * Receives incoming WhatsApp messages from the provider (WAHA, Meta, etc.),
 * processes them through the AI chatbot, and sends responses.
 * 
 * Features:
 * - Provider abstraction (supports WAHA, Meta Cloud, Twilio)
 * - Webhook signature verification
 * - Message deduplication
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

// =====================================================
// CONFIGURATION
// =====================================================

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
const AI_CHAT_RAG_URL = `${SUPABASE_URL}/functions/v1/ai-chat-rag`

// Session timeout in minutes
const SESSION_TIMEOUT_MINUTES = 30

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
    // Handle CORS preflight
    if (req.method === 'OPTIONS') {
        return new Response(null, { headers: corsHeaders })
    }

    // Only accept POST requests
    if (req.method !== 'POST') {
        return new Response('Method not allowed', { status: 405, headers: corsHeaders })
    }

    const startTime = Date.now()

    try {
        // Get raw body for signature verification
        const rawBody = await req.text()

        // Parse body
        let payload: unknown
        try {
            payload = JSON.parse(rawBody)
        } catch {
            console.error('Invalid JSON payload')
            return new Response('Invalid JSON', { status: 400, headers: corsHeaders })
        }

        // Extract session/tenant info from payload
        const sessionName = extractSessionName(payload)
        if (!sessionName) {
            console.warn('No session name in webhook payload')
            return new Response('Missing session', { status: 400, headers: corsHeaders })
        }

        // Initialize Supabase client
        const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)

        // Get tenant from session name (format: tenant_<name>)
        const tenantInfo = await getTenantFromSession(supabase, sessionName)
        if (!tenantInfo) {
            console.error('Tenant not found for session:', sessionName)
            return new Response('Tenant not found', { status: 404, headers: corsHeaders })
        }

        const { tenantId, schemaName, channelConfig } = tenantInfo

        // Create provider from channel config
        const provider = createProviderFromChannelConfig(channelConfig)
        if (!provider) {
            console.error('Failed to create provider for tenant:', tenantId)
            return new Response('Provider not configured', { status: 500, headers: corsHeaders })
        }

        // Verify webhook signature
        const signature = req.headers.get('x-waha-signature') ||
            req.headers.get('x-hub-signature-256') ||
            req.headers.get('x-twilio-signature')

        if (!provider.verifyWebhookSignature(signature, rawBody)) {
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
        switch (event.type) {
            case 'message':
                await handleMessageEvent(supabase, provider, tenantId, schemaName, event, channelConfig)
                break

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
// MESSAGE HANDLING
// =====================================================

async function handleMessageEvent(
    supabase: ReturnType<typeof createClient>,
    provider: WhatsAppProvider,
    tenantId: string,
    schemaName: string,
    event: WebhookEvent,
    channelConfig: ChannelConfig
): Promise<void> {
    const message = event.message!

    // Check for duplicate message
    const isDuplicate = await checkMessageProcessed(supabase, tenantId, message.messageId)
    if (isDuplicate) {
        console.log('Duplicate message ignored:', message.messageId)
        return
    }

    // Mark message as processed (deduplication)
    await markMessageProcessed(supabase, tenantId, message.messageId)

    // Sanitize message content
    const sanitizedText = sanitizeMessageContent(message.text)
    if (!sanitizedText.trim()) {
        console.log('Empty message ignored after sanitization')
        return
    }

    // Resolve contact (creates if new, returns auth status)
    const contact = await resolveContact(supabase, tenantId, message.from, message.contactName)
    if (!contact) {
        console.error('Failed to resolve contact:', message.from)
        await sendFallbackMessage(provider, message.from, 'ai_error')
        return
    }

    // Get or create chat session
    const sessionTimeout = channelConfig.auth_settings?.session_timeout_minutes || SESSION_TIMEOUT_MINUTES
    const session = await getOrCreateSession(supabase, tenantId, contact.contact_id, sessionTimeout)
    if (!session) {
        console.error('Failed to get/create session')
        await sendFallbackMessage(provider, message.from, 'ai_error')
        return
    }

    // Store incoming message
    await storeMessage(supabase, schemaName, {
        sessionId: session.session_id,
        role: 'user',
        content: sanitizedText,
        externalMessageId: message.messageId,
    })

    // Build context based on auth status
    const context = await buildAIContext(supabase, schemaName, contact, session, channelConfig)

    // Call AI chat RAG
    let aiResponse: AIResponse
    try {
        aiResponse = await callAIChatRag(
            tenantId,
            session.session_id,
            contact.user_id,
            sanitizedText,
            context
        )
    } catch (error) {
        console.error('AI chat error:', error)
        await sendFallbackMessage(provider, message.from, 'ai_error')

        // Create escalation ticket for failed AI
        await createEscalationTicket(supabase, schemaName, contact, sanitizedText, error)
        return
    }

    // Send AI response via WhatsApp
    const sendResult = await provider.sendTextMessage(message.from, aiResponse.response)

    // Store AI response
    await storeMessage(supabase, schemaName, {
        sessionId: session.session_id,
        role: 'assistant',
        content: aiResponse.response,
        externalMessageId: sendResult.messageId,
        deliveryStatus: sendResult.success ? 'sent' : 'failed',
        metadata: {
            sources: aiResponse.sources,
            ticket_suggestion: aiResponse.ticket_suggestion,
        },
    })

    // Handle ticket creation if suggested
    if (aiResponse.ticket_suggestion?.should_create_ticket) {
        await handleTicketSuggestion(
            supabase,
            schemaName,
            tenantId,
            contact,
            session.session_id,
            aiResponse.ticket_suggestion,
            channelConfig
        )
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
    // Session name format: tenant_<name> or custom name stored in config

    // First try to find by session_name in messaging_channels
    const { data: channels } = await supabase
        .from('tenants')
        .select('id, schema_name')

    if (!channels) return null

    for (const tenant of channels) {
        const { data: channel } = await supabase.rpc('execute_sql', {
            sql: `
        SELECT provider_type, config, session_name, webhook_secret, auth_settings
        FROM ${tenant.schema_name}.messaging_channels
        WHERE channel_type = 'whatsapp' 
          AND (session_name = $1 OR config->>'waha_session_name' = $1)
        LIMIT 1
      `,
            params: [sessionName],
        })

        if (channel?.[0]) {
            return {
                tenantId: tenant.id,
                schemaName: tenant.schema_name,
                channelConfig: channel[0],
            }
        }
    }

    // Fallback: try to parse tenant name from session name
    const match = sessionName.match(/^tenant_(.+)$/)
    if (match) {
        const { data: tenant } = await supabase
            .from('tenants')
            .select('id, schema_name')
            .eq('schema_name', `tenant_${match[1]}`)
            .single()

        if (tenant) {
            const { data: channel } = await supabase.rpc('execute_sql', {
                sql: `
          SELECT provider_type, config, session_name, webhook_secret, auth_settings
          FROM ${tenant.schema_name}.messaging_channels
          WHERE channel_type = 'whatsapp'
          LIMIT 1
        `,
                params: [],
            })

            if (channel?.[0]) {
                return {
                    tenantId: tenant.id,
                    schemaName: tenant.schema_name,
                    channelConfig: channel[0],
                }
            }
        }
    }

    return null
}

async function checkMessageProcessed(
    supabase: ReturnType<typeof createClient>,
    tenantId: string,
    messageId: string
): Promise<boolean> {
    const { data } = await supabase.rpc('check_message_processed', {
        p_tenant_id: tenantId,
        p_message_id: messageId,
    })
    return data === true
}

async function markMessageProcessed(
    supabase: ReturnType<typeof createClient>,
    tenantId: string,
    messageId: string,
    contactId?: string
): Promise<void> {
    await supabase.rpc('mark_message_processed', {
        p_tenant_id: tenantId,
        p_message_id: messageId,
        p_contact_id: contactId,
    })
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
        (session_id, role, content, external_message_id, delivery_status, agent_id, metadata)
      VALUES ($1, $2, $3, $4, $5, $6, $7)
    `,
        params: [
            data.sessionId,
            data.role,
            data.content,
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
    response: string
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
    error: unknown
): Promise<void> {
    // Create an escalation ticket when AI fails
    console.log('Creating escalation ticket for AI failure', {
        contactId: contact.contact_id,
        error: error instanceof Error ? error.message : 'Unknown error',
    })

    // TODO: Implement ticket creation via existing RPC
    // This will be connected to the existing create_ticket RPC
}

async function handleTicketSuggestion(
    supabase: ReturnType<typeof createClient>,
    schemaName: string,
    tenantId: string,
    contact: ContactInfo,
    sessionId: string,
    suggestion: AIResponse['ticket_suggestion'],
    channelConfig: ChannelConfig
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
        suggestion,
    })

    // TODO: Implement ticket creation
    // This will be completed in a follow-up phase
}
