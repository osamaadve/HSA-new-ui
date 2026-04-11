/**
 * Telegram Send Edge Function
 * 
 * API endpoint for sending messages via Telegram Bot API.
 * Used by agents and the system to send messages to customers.
 * 
 * Following the same patterns as messenger-send
 */

import { serve } from 'https://deno.land/std@0.208.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import {
    createTelegramProviderFromChannelConfig,
    sanitizeTelegramContent,
} from '../_shared/telegram-providers/mod.ts'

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
    chat_id: string              // Telegram chat ID of recipient
    message: string
    message_type?: 'text' | 'reply_keyboard' | 'inline_keyboard'
    reply_keyboard?: Array<Array<{ text: string }>>
    inline_keyboard?: Array<Array<{ text: string; callback_data?: string; url?: string }>>
    parse_mode?: 'HTML' | 'Markdown' | 'MarkdownV2'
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

        // Validate required fields
        if (!body.tenant_id || !body.chat_id || !body.message) {
            return new Response(
                JSON.stringify({ error: 'Missing required fields: tenant_id, chat_id, message' }),
                { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
            )
        }

        // Initialize Supabase client
        const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)

        // Get Telegram channel config for tenant
        const { data: channelData, error: channelError } = await supabase.rpc('get_telegram_config', {
            p_tenant_id: body.tenant_id
        })

        if (channelError || !channelData?.length) {
            console.error('Failed to get Telegram config:', channelError)
            return new Response(
                JSON.stringify({ error: 'Telegram not configured for this tenant' }),
                { status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
            )
        }

        const channelConfig = channelData[0]

        // Check if channel is enabled
        if (!channelConfig.is_enabled) {
            return new Response(
                JSON.stringify({ error: 'Telegram channel is disabled' }),
                { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
            )
        }

        // Create provider
        const provider = createTelegramProviderFromChannelConfig({
            provider_type: channelConfig.provider_type,
            config: channelConfig.config,
            webhook_secret: channelConfig.webhook_secret,
        })

        if (!provider) {
            return new Response(
                JSON.stringify({ error: 'Failed to create Telegram provider' }),
                { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
            )
        }

        // Sanitize message
        const sanitizedMessage = sanitizeTelegramContent(body.message)

        // Send message based on type
        let result
        const messageType = body.message_type || 'text'

        switch (messageType) {
            case 'reply_keyboard':
                if (!body.reply_keyboard?.length) {
                    return new Response(
                        JSON.stringify({ error: 'reply_keyboard required for reply_keyboard type' }),
                        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
                    )
                }
                result = await provider.sendReplyKeyboard(
                    body.chat_id,
                    sanitizedMessage,
                    body.reply_keyboard
                )
                break

            case 'inline_keyboard':
                if (!body.inline_keyboard?.length) {
                    return new Response(
                        JSON.stringify({ error: 'inline_keyboard required for inline_keyboard type' }),
                        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
                    )
                }
                result = await provider.sendInlineKeyboard(
                    body.chat_id,
                    sanitizedMessage,
                    body.inline_keyboard
                )
                break

            default:
                result = await provider.sendTextMessage(
                    body.chat_id,
                    sanitizedMessage,
                    body.parse_mode ? { parseMode: body.parse_mode } : undefined
                )
        }

        if (!result) {
            return new Response(
                JSON.stringify({ error: 'Message type not supported by provider' }),
                { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
            )
        }

        // Store message in database if session_id provided
        if (body.session_id && result.success) {
            const schemaName = channelConfig.tenant_schema_name

            await supabase.rpc('execute_sql', {
                sql: `
                    INSERT INTO ${schemaName}.chat_messages 
                        (session_id, role, content, external_message_id, delivery_status, channel, agent_id)
                    VALUES ($1, $2, $3, $4, $5, 'telegram', $6)
                `,
                params: [
                    body.session_id,
                    body.agent_id ? 'agent' : 'assistant',
                    sanitizedMessage,
                    result.messageId?.toString(),
                    'sent',
                    body.agent_id || null,
                ],
            })
        }

        // Return result
        return new Response(
            JSON.stringify({
                success: result.success,
                message_id: result.messageId,
                chat_id: result.chatId,
                error: result.error,
            }),
            {
                status: result.success ? 200 : 400,
                headers: { ...corsHeaders, 'Content-Type': 'application/json' }
            }
        )

    } catch (error) {
        console.error('Telegram send error:', error)
        return new Response(
            JSON.stringify({
                error: error instanceof Error ? error.message : 'Internal server error'
            }),
            { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
    }
})
