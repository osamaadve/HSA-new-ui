/**
 * Instagram Send Edge Function
 * 
 * API endpoint for sending messages via Instagram DM.
 * Used by agents and the system to send messages to customers.
 * 
 * Features:
 * - Text messages
 * - Quick replies
 * - Generic templates (carousels)
 * - Private replies to comments
 * - Human agent tag for extended messaging window
 * 
 * Following the same patterns as messenger-send
 */

import { serve } from 'https://deno.land/std@0.208.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import {
    createInstagramProviderFromChannelConfig,
    sanitizeInstagramContent,
} from '../_shared/instagram-providers/mod.ts'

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
// REQUEST TYPES
// =====================================================

interface SendMessageRequest {
    tenant_id: string
    recipient_id: string                  // IGSID of recipient
    message: string
    message_type?: 'text' | 'quick_reply' | 'generic_template' | 'private_reply' | 'media'
    quick_replies?: Array<{ title: string; payload: string }>
    elements?: Array<{                    // For generic_template
        title: string
        subtitle?: string
        image_url?: string
        buttons?: Array<{ type: string; title: string; payload?: string; url?: string }>
    }>
    comment_id?: string                   // For private_reply
    media_url?: string                    // For media messages
    media_type?: 'image' | 'video' | 'audio'
    human_agent_tag?: boolean             // Use extended 7-day window
    session_id?: string
    agent_id?: string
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
        // Parse request body
        const body: SendMessageRequest = await req.json()

        // Validate required fields based on message type
        if (!body.tenant_id) {
            return new Response(
                JSON.stringify({ error: 'Missing required field: tenant_id' }),
                { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
            )
        }

        // Private replies don't need recipient_id (uses comment_id)
        if (body.message_type !== 'private_reply' && !body.recipient_id) {
            return new Response(
                JSON.stringify({ error: 'Missing required field: recipient_id' }),
                { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
            )
        }

        if (!body.message && body.message_type !== 'media') {
            return new Response(
                JSON.stringify({ error: 'Missing required field: message' }),
                { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
            )
        }

        // Initialize Supabase client
        const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)

        // Get Instagram channel config for tenant
        const { data: channelData, error: channelError } = await supabase.rpc('get_instagram_config', {
            p_tenant_id: body.tenant_id
        })

        if (channelError || !channelData?.length) {
            console.error('[Instagram] Failed to get config:', channelError)
            return new Response(
                JSON.stringify({ error: 'Instagram not configured for this tenant' }),
                { status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
            )
        }

        const channelConfig = channelData[0]

        // Check if channel is enabled
        if (!channelConfig.is_enabled) {
            return new Response(
                JSON.stringify({ error: 'Instagram channel is disabled' }),
                { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
            )
        }

        // Create provider
        const provider = createInstagramProviderFromChannelConfig({
            provider_type: channelConfig.provider_type,
            config: channelConfig.config,
            webhook_secret: channelConfig.webhook_secret,
        })

        if (!provider) {
            return new Response(
                JSON.stringify({ error: 'Failed to create Instagram provider' }),
                { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
            )
        }

        // Sanitize message
        const sanitizedMessage = sanitizeInstagramContent(body.message)

        // Send message based on type
        let result
        const messageType = body.message_type || 'text'

        switch (messageType) {
            case 'quick_reply':
                if (!body.quick_replies?.length) {
                    return new Response(
                        JSON.stringify({ error: 'quick_replies required for quick_reply type' }),
                        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
                    )
                }
                result = await provider.sendQuickReplies?.(
                    body.recipient_id,
                    sanitizedMessage,
                    body.quick_replies
                )
                break

            case 'generic_template':
                if (!body.elements?.length) {
                    return new Response(
                        JSON.stringify({ error: 'elements required for generic_template type' }),
                        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
                    )
                }
                result = await provider.sendGenericTemplate?.(
                    body.recipient_id,
                    body.elements.map(el => ({
                        title: el.title,
                        subtitle: el.subtitle,
                        imageUrl: el.image_url,
                        buttons: el.buttons,
                    }))
                )
                break

            case 'private_reply':
                if (!body.comment_id) {
                    return new Response(
                        JSON.stringify({ error: 'comment_id required for private_reply type' }),
                        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
                    )
                }
                result = await provider.sendPrivateReply?.(
                    body.comment_id,
                    sanitizedMessage
                )
                break

            case 'media':
                if (!body.media_url || !body.media_type) {
                    return new Response(
                        JSON.stringify({ error: 'media_url and media_type required for media type' }),
                        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
                    )
                }
                result = await provider.sendMedia?.(
                    body.recipient_id,
                    body.media_url,
                    body.media_type
                )
                break

            default:
                // Text message with optional human_agent tag
                result = await provider.sendTextMessage(
                    body.recipient_id,
                    sanitizedMessage,
                    { humanAgentTag: body.human_agent_tag }
                )
        }

        if (!result) {
            return new Response(
                JSON.stringify({ error: 'Message type not supported by provider' }),
                { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
            )
        }

        // Store message in database if session_id provided
        if (body.session_id && result.success && messageType !== 'private_reply') {
            try {
                const schemaName = channelConfig.tenant_schema_name

                await supabase.rpc('execute_sql', {
                    sql: `
                        INSERT INTO ${schemaName}.chat_messages 
                            (session_id, role, content, external_message_id, delivery_status, channel, agent_id)
                        VALUES ($1, $2, $3, $4, $5, 'instagram', $6)
                    `,
                    params: [
                        body.session_id,
                        body.agent_id ? 'agent' : 'assistant',
                        sanitizedMessage,
                        result.messageId,
                        'sent',
                        body.agent_id || null,
                    ],
                })
            } catch (err) {
                console.error('[Instagram] Failed to store message:', err)
                // Don't fail the request - message was sent successfully
            }
        }

        // If it's a private reply, mark it in the tracking table
        if (messageType === 'private_reply' && result.success && body.comment_id) {
            try {
                await supabase.rpc('mark_private_reply_sent', {
                    p_tenant_id: body.tenant_id,
                    p_comment_id: body.comment_id,
                    p_media_id: '', // Unknown at this point
                    p_contact_id: '', // Unknown at this point
                    p_message_id: result.messageId,
                })
            } catch (err) {
                console.error('[Instagram] Failed to mark private reply:', err)
            }
        }

        // Return result
        return new Response(
            JSON.stringify({
                success: result.success,
                message_id: result.messageId,
                recipient_id: result.recipientId,
                error: result.error,
            }),
            {
                status: result.success ? 200 : 400,
                headers: { ...corsHeaders, 'Content-Type': 'application/json' }
            }
        )

    } catch (error) {
        console.error('[Instagram] Send error:', error)
        return new Response(
            JSON.stringify({
                error: error instanceof Error ? error.message : 'Internal server error'
            }),
            { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
    }
})
