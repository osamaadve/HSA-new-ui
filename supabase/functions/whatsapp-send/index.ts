/**
 * WhatsApp Send Edge Function
 * 
 * Sends messages to WhatsApp contacts. Used by:
 * - Agents replying to customers from the admin panel
 * - Status notifications when tickets are updated
 * - System messages (OTP, confirmations, etc.)
 * 
 * Features:
 * - Provider abstraction
 * - Rate limiting
 * - Message queuing for reliability
 * - Delivery status tracking
 * - Audit logging
 */

import { serve } from 'https://deno.land/std@0.208.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import {
    createProviderFromChannelConfig,
    sanitizeMessageContent,
} from '../_shared/whatsapp-providers/mod.ts'

// =====================================================
// CONFIGURATION
// =====================================================

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!

// =====================================================
// CORS HEADERS
// =====================================================

const corsHeaders = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

// =====================================================
// TYPES
// =====================================================

interface SendRequest {
    tenant_id: string
    contact_id?: string      // WhatsApp contact ID
    phone_number?: string    // Or direct phone number
    message: string
    message_type?: 'text' | 'template' | 'status_notification'

    // For template messages (WhatsApp Business API templates)
    template_name?: string                    // Meta-approved template name
    template_params?: Record<string, string>  // Template variable values
    template_language?: string                // Template language code (default: 'ar')
    template_header_params?: Record<string, string> // Header variable values (for TEXT headers with {{1}})

    // For agent replies
    ticket_id?: string
    agent_id?: string
    session_id?: string

    // For status notifications
    ticket_number?: number
    status?: string

    // Broadcast context (passed by broadcast-sender)
    broadcast_id?: string

    // Options
    add_to_queue?: boolean   // Queue for later if provider unavailable
    store_message?: boolean  // Store in chat_messages (default: true)
}

interface SendResponse {
    success: boolean
    message_id?: string
    error?: string
    queued?: boolean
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

    try {
        // Verify authorization
        const authHeader = req.headers.get('Authorization')
        if (!authHeader?.startsWith('Bearer ')) {
            return new Response('Unauthorized', { status: 401, headers: corsHeaders })
        }

        // Parse request body
        const body: SendRequest = await req.json()

        // Validate required fields
        if (!body.tenant_id) {
            return new Response(
                JSON.stringify({ success: false, error: 'tenant_id is required' }),
                { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
            )
        }

        if (!body.contact_id && !body.phone_number) {
            return new Response(
                JSON.stringify({ success: false, error: 'contact_id or phone_number is required' }),
                { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
            )
        }

        if (!body.message?.trim()) {
            return new Response(
                JSON.stringify({ success: false, error: 'message is required' }),
                { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
            )
        }

        // Initialize Supabase client
        const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)

        // Get tenant info
        const { data: tenant, error: tenantError } = await supabase
            .from('tenants')
            .select('id, schema_name')
            .eq('id', body.tenant_id)
            .single()

        if (tenantError || !tenant) {
            return new Response(
                JSON.stringify({ success: false, error: 'Tenant not found' }),
                { status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
            )
        }

        // Get WhatsApp channel configuration using the same RPC the webhook uses
        const { data: channelData, error: channelError } = await supabase.rpc('get_whatsapp_config', {
            p_tenant_id: body.tenant_id
        })

        const channelConfig = channelData?.[0]
        if (channelError || !channelConfig) {
            console.error('Channel config lookup failed:', channelError || 'No config found')
            return new Response(
                JSON.stringify({ success: false, error: 'WhatsApp not configured for this tenant' }),
                { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
            )
        }

        // Resolve phone number if only contact_id provided
        let phoneNumber = body.phone_number
        let contactId = body.contact_id

        if (!phoneNumber && contactId) {
            // Resolve contact phone number via the same RPC webhook uses
            const { data: contactData, error: contactError } = await supabase.rpc('resolve_whatsapp_contact', {
                p_tenant_id: body.tenant_id,
                p_phone_number: '', // Will match by contact_id in the function
                p_whatsapp_name: null,
            })

            // If resolve doesn't work with empty phone, try a direct approach
            if (contactError || !contactData?.[0]?.contact_id) {
                console.error('Contact lookup failed:', contactError || 'Not found')
                return new Response(
                    JSON.stringify({ success: false, error: 'Contact not found. Provide phone_number directly.' }),
                    { status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
                )
            }

            // The resolve function returns the contact info
            phoneNumber = contactData[0].phone_number || body.phone_number
        }

        // Check rate limits
        const rateLimitOk = await checkRateLimit(supabase, tenant.schema_name, channelConfig.rate_limits)
        if (!rateLimitOk) {
            if (body.add_to_queue) {
                // Queue for later
                await queueMessage(supabase, tenant.schema_name, {
                    contactId,
                    phoneNumber: phoneNumber!,
                    message: body.message,
                    messageType: body.message_type || 'text',
                    metadata: {
                        agent_id: body.agent_id,
                        ticket_id: body.ticket_id,
                        session_id: body.session_id,
                    },
                })

                return new Response(
                    JSON.stringify({ success: true, queued: true }),
                    { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
                )
            }

            return new Response(
                JSON.stringify({ success: false, error: 'Rate limit exceeded' }),
                { status: 429, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
            )
        }

        // Create provider
        const provider = createProviderFromChannelConfig(channelConfig)
        if (!provider) {
            return new Response(
                JSON.stringify({ success: false, error: 'Failed to initialize provider' }),
                { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
            )
        }

        // Sanitize message
        const sanitizedMessage = sanitizeMessageContent(body.message)

        // Send message based on type
        let result
        const messageType = body.message_type || 'text'

        if (messageType === 'template') {
            // Template message — required for outside-window conversations
            if (!body.template_name) {
                return new Response(
                    JSON.stringify({ success: false, error: 'template_name is required for template messages' }),
                    { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
                )
            }

            if (!provider.sendTemplateMessage) {
                return new Response(
                    JSON.stringify({ success: false, error: `Template messages not supported by this WhatsApp provider (${channelConfig.provider_type}). Use Meta Cloud API for template support.` }),
                    { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
                )
            }

            console.log(`[WhatsApp] Sending template: ${body.template_name} to ${phoneNumber}${body.template_header_params ? ' (with header params)' : ''}`)
            result = await provider.sendTemplateMessage(
                phoneNumber!,
                body.template_name,
                body.template_params || {},
                body.template_language || 'ar',
                body.template_header_params || undefined
            )
        } else {
            // Regular text message
            result = await provider.sendTextMessage(phoneNumber!, sanitizedMessage)
        }

        // Store message in chat history if requested (default: true)
        if (body.store_message !== false && body.session_id) {
            // For template sends, include template metadata so the UI can render distinctly
            const messageMetadata: Record<string, unknown> = {}
            if (messageType === 'template' && body.template_name) {
                messageMetadata.type = 'whatsapp_template'
                messageMetadata.template_name = body.template_name
                messageMetadata.template_language = body.template_language || 'ar'
                messageMetadata.template_params = body.template_params || {}
                messageMetadata.is_template = true
            }

            await storeAgentMessage(supabase, tenant.schema_name, {
                sessionId: body.session_id,
                content: sanitizedMessage,
                agentId: body.agent_id,
                externalMessageId: result.messageId,
                deliveryStatus: result.success ? 'sent' : 'failed',
                metadata: Object.keys(messageMetadata).length > 0 ? messageMetadata : undefined,
            })

            // Mark session with template send timestamp so it can be reopened
            // when the customer replies (even after session timeout expires).
            // ALSO update the contact's current_session_id to point back to this session,
            // because the send API uses the session the agent is viewing (which may differ
            // from current_session_id if another session was created in between).
            if (messageType === 'template' && body.template_name && result.success) {
                try {
                    await supabase.rpc('execute_sql', {
                        sql: `
                            UPDATE ${tenant.schema_name}.chat_sessions 
                            SET last_template_sent_at = NOW(), last_message_at = NOW() 
                            WHERE id = $1;
                            
                            UPDATE ${tenant.schema_name}.whatsapp_contacts 
                            SET current_session_id = $1, updated_at = NOW() 
                            WHERE id = (
                                SELECT whatsapp_contact_id FROM ${tenant.schema_name}.chat_sessions WHERE id = $1
                            );
                        `,
                        params: [body.session_id],
                    })
                } catch {
                    // Non-critical
                }
            }
        }

        // Track template usage after successful template send
        if (messageType === 'template' && body.template_name && result.success) {
            try {
                // Resolve template UUID from name
                const { data: tplData } = await supabase.rpc('get_whatsapp_template_by_name', {
                    p_tenant_id: body.tenant_id,
                    p_name: body.template_name,
                    p_language: body.template_language || 'ar',
                })
                const tplId = Array.isArray(tplData) ? tplData[0]?.id : tplData?.id
                if (tplId) {
                    await supabase.rpc('track_whatsapp_template_usage', {
                        p_tenant_id: body.tenant_id,
                        p_template_id: tplId,
                        p_broadcast_id: body.broadcast_id || null,
                        p_session_id: body.session_id || null,
                        p_phone: phoneNumber || null,
                        p_status: 'sent',
                    })
                }
            } catch (trackErr) {
                // Don't fail the send if tracking fails
                console.warn('[WhatsApp] Template usage tracking failed:', trackErr)
            }
        }

        // Log contact template message for tracking (non-broadcast sends only)
        // Broadcast sends are logged by broadcast-sender
        if (messageType === 'template' && body.template_name && !body.broadcast_id) {
            try {
                // Resolve actual template category from DB instead of hardcoding
                let resolvedCategory = 'UTILITY'
                try {
                    const { data: catData } = await supabase.rpc('get_whatsapp_template_by_name', {
                        p_tenant_id: body.tenant_id,
                        p_name: body.template_name,
                        p_language: body.template_language || 'ar',
                    })
                    const catRow = Array.isArray(catData) ? catData[0] : catData
                    if (catRow?.category) resolvedCategory = catRow.category
                } catch {
                    // Fall back to UTILITY if lookup fails
                }

                const messageType = body.session_id ? 'ai_chat_reopen' : 'manual_send'
                await supabase.rpc('log_contact_template_message', {
                    p_tenant_id: body.tenant_id,
                    p_channel: 'whatsapp',
                    p_template_name: body.template_name,
                    p_template_language: body.template_language || 'ar',
                    p_template_category: resolvedCategory,
                    p_template_params: body.template_params || {},
                    p_message_type: messageType,
                    p_phone_number: phoneNumber || null,
                    p_whatsapp_contact_id: null, // Could be resolved from phone if needed
                    p_broadcast_id: null,
                    p_broadcast_name: null,
                    p_chat_session_id: body.session_id || null,
                    p_external_message_id: result.messageId || null,
                    p_status: result.success ? 'sent' : 'failed',
                    p_sent_by_user_id: body.agent_id || null,
                    p_sent_by_system: !body.agent_id,
                    p_metadata: result.error ? { error: result.error } : {},
                })
            } catch (logErr) {
                // Don't fail the send if logging fails
                console.warn('[WhatsApp] Contact template message logging failed:', logErr)
            }
        }

        // Update rate limit counter
        await incrementRateLimit(supabase, tenant.schema_name)

        // Add ticket comment if this is a ticket-related message
        if (body.ticket_id && body.agent_id && result.success) {
            await addTicketComment(supabase, tenant.schema_name, {
                ticketId: body.ticket_id,
                agentId: body.agent_id,
                content: sanitizedMessage,
            })
        }

        const response: SendResponse = {
            success: result.success,
            message_id: result.messageId,
            error: result.error,
        }

        return new Response(
            JSON.stringify(response),
            { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )

    } catch (error) {
        console.error('WhatsApp send error:', error)
        return new Response(
            JSON.stringify({
                success: false,
                error: error instanceof Error ? error.message : 'Internal server error'
            }),
            { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
    }
})

// =====================================================
// HELPER FUNCTIONS
// =====================================================

interface RateLimits {
    messages_per_minute?: number
    messages_per_hour?: number
    messages_per_day?: number
}

async function checkRateLimit(
    supabase: ReturnType<typeof createClient>,
    schemaName: string,
    limits: RateLimits
): Promise<boolean> {
    // Simple rate limiting - can be enhanced with Redis in production
    // For now, we'll use a basic count check

    if (!limits) return true

    const now = new Date()
    const minuteAgo = new Date(now.getTime() - 60 * 1000)
    const hourAgo = new Date(now.getTime() - 60 * 60 * 1000)
    const dayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000)

    // Check message queue counts
    const { data: counts } = await supabase.rpc('execute_sql', {
        sql: `
      SELECT 
        COUNT(*) FILTER (WHERE created_at > $1) as minute_count,
        COUNT(*) FILTER (WHERE created_at > $2) as hour_count,
        COUNT(*) FILTER (WHERE created_at > $3) as day_count
      FROM ${schemaName}.whatsapp_message_queue
      WHERE status = 'sent'
    `,
        params: [minuteAgo.toISOString(), hourAgo.toISOString(), dayAgo.toISOString()],
    })

    const c = counts?.[0] || { minute_count: 0, hour_count: 0, day_count: 0 }

    if (limits.messages_per_minute && c.minute_count >= limits.messages_per_minute) {
        return false
    }
    if (limits.messages_per_hour && c.hour_count >= limits.messages_per_hour) {
        return false
    }
    if (limits.messages_per_day && c.day_count >= limits.messages_per_day) {
        return false
    }

    return true
}

async function incrementRateLimit(
    supabase: ReturnType<typeof createClient>,
    schemaName: string
): Promise<void> {
    // Insert a record for rate tracking
    await supabase.rpc('execute_sql', {
        sql: `
      INSERT INTO ${schemaName}.whatsapp_message_queue 
        (contact_id, phone_number, message_text, status, sent_at)
      VALUES (NULL, 'rate_track', 'rate_track', 'sent', NOW())
    `,
        params: [],
    })
}

interface QueueData {
    contactId?: string
    phoneNumber: string
    message: string
    messageType: string
    metadata?: Record<string, unknown>
}

async function queueMessage(
    supabase: ReturnType<typeof createClient>,
    schemaName: string,
    data: QueueData
): Promise<void> {
    await supabase.rpc('execute_sql', {
        sql: `
      INSERT INTO ${schemaName}.whatsapp_message_queue 
        (contact_id, phone_number, message_text, message_type, status, metadata)
      VALUES ($1, $2, $3, $4, 'pending', $5)
    `,
        params: [
            data.contactId,
            data.phoneNumber,
            data.message,
            data.messageType,
            JSON.stringify(data.metadata || {}),
        ],
    })
}

interface AgentMessageData {
    sessionId: string
    content: string
    agentId?: string
    externalMessageId?: string
    deliveryStatus?: string
    metadata?: Record<string, unknown>
}

async function storeAgentMessage(
    supabase: ReturnType<typeof createClient>,
    schemaName: string,
    data: AgentMessageData
): Promise<void> {
    await supabase.rpc('execute_sql', {
        sql: `
      INSERT INTO ${schemaName}.chat_messages 
        (session_id, role, content, agent_id, external_message_id, delivery_status, metadata)
      VALUES ($1, 'agent', $2, $3, $4, $5, $6)
    `,
        params: [
            data.sessionId,
            data.content,
            data.agentId,
            data.externalMessageId,
            data.deliveryStatus,
            JSON.stringify(data.metadata || {}),
        ],
    })
}

interface TicketCommentData {
    ticketId: string
    agentId: string
    content: string
}

async function addTicketComment(
    supabase: ReturnType<typeof createClient>,
    schemaName: string,
    data: TicketCommentData
): Promise<void> {
    // Add as ticket message with WhatsApp indicator
    await supabase.rpc('execute_sql', {
        sql: `
      INSERT INTO ${schemaName}.ticket_messages 
        (ticket_id, user_id, content, is_internal, metadata)
      VALUES ($1, $2, $3, false, $4)
    `,
        params: [
            data.ticketId,
            data.agentId,
            `[واتساب] ${data.content}`,
            JSON.stringify({ source: 'whatsapp', sent_via: 'agent_panel' }),
        ],
    })
}
