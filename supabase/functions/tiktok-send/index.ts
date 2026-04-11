/**
 * TikTok Send Message Handler
 * 
 * Handles sending messages to TikTok users:
 * - Reply to comments on videos
 * - Send direct messages (when API approved)
 * - Queue messages for reliable delivery
 * 
 * Follows the same pattern as messenger-send and telegram-send.
 */

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.39.3'
import { corsHeaders } from '../_shared/cors.ts'
import {
    createTikTokProviderFromChannelConfig,
    TikTokSendResult,
    sanitizeTikTokContent,
} from '../_shared/tiktok-providers/mod.ts'

// Environment variables
const SUPABASE_URL = Deno.env.get('SUPABASE_URL') || ''
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || ''

// Initialize Supabase client
const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)

/**
 * Request body interface
 */
interface SendRequest {
    tenant_id: string
    contact_id?: string
    open_id?: string
    message: string
    message_type?: 'comment_reply' | 'direct_message'
    video_id?: string          // Required for comment replies
    comment_id?: string        // Required for comment replies
    session_id?: string
    agent_id?: string
    metadata?: Record<string, unknown>
}

/**
 * Main handler for TikTok send
 */
Deno.serve(async (req: Request) => {
    // Handle CORS preflight
    if (req.method === 'OPTIONS') {
        return new Response('ok', { headers: corsHeaders })
    }

    if (req.method !== 'POST') {
        return new Response(
            JSON.stringify({ error: 'Method not allowed' }),
            { status: 405, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
    }

    const startTime = Date.now()

    try {
        const body: SendRequest = await req.json()

        // Validate required fields
        if (!body.tenant_id) {
            return new Response(
                JSON.stringify({ error: 'Missing tenant_id' }),
                { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
            )
        }

        if (!body.message) {
            return new Response(
                JSON.stringify({ error: 'Missing message' }),
                { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
            )
        }

        // Determine message type
        const messageType = body.message_type || 'comment_reply'

        // For comment replies, video_id and comment_id are required
        if (messageType === 'comment_reply' && (!body.video_id || !body.comment_id)) {
            return new Response(
                JSON.stringify({ error: 'Missing video_id or comment_id for comment reply' }),
                { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
            )
        }

        // For direct messages, we need contact_id or open_id
        if (messageType === 'direct_message' && !body.contact_id && !body.open_id) {
            return new Response(
                JSON.stringify({ error: 'Missing contact_id or open_id for direct message' }),
                { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
            )
        }

        // Get TikTok configuration
        const { data: config, error: configError } = await supabase
            .rpc('get_tiktok_config', { p_tenant_id: body.tenant_id })
            .single()

        if (configError || !config) {
            console.error('[TikTok Send] Config not found:', configError)
            return new Response(
                JSON.stringify({ error: 'TikTok not configured for this tenant' }),
                { status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
            )
        }

        if (!config.is_enabled) {
            return new Response(
                JSON.stringify({ error: 'TikTok channel is disabled' }),
                { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
            )
        }

        // Create provider instance
        const provider = createTikTokProviderFromChannelConfig({
            provider_type: config.provider_type || 'tiktok_business',
            config: config.config || {},
            webhook_secret: config.webhook_secret,
        })

        if (!provider) {
            console.error('[TikTok Send] Failed to create provider')
            return new Response(
                JSON.stringify({ error: 'Provider configuration invalid' }),
                { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
            )
        }

        // Resolve open_id from contact if needed
        let openId = body.open_id
        let contactId = body.contact_id

        if (!openId && contactId) {
            const { data: contact } = await supabase
                .rpc('get_tiktok_contact_by_id', {
                    p_tenant_id: body.tenant_id,
                    p_contact_id: contactId,
                })
                .single()

            if (contact) {
                openId = contact.open_id
            }
        }

        // Send message based on type
        let result: TikTokSendResult

        if (messageType === 'comment_reply') {
            result = await provider.replyToComment(
                body.video_id!,
                body.comment_id!,
                sanitizeTikTokContent(body.message, 150)
            )

            // Update comment record with reply
            if (result.success) {
                await supabase.rpc('update_tiktok_comment_reply', {
                    p_tenant_id: body.tenant_id,
                    p_comment_id: body.comment_id,
                    p_reply_message: body.message,
                    p_reply_comment_id: result.messageId || null,
                })
            }
        } else {
            // Direct message
            if (!openId) {
                return new Response(
                    JSON.stringify({ error: 'Could not resolve open_id for contact' }),
                    { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
                )
            }

            result = await provider.sendDirectMessage(
                openId,
                sanitizeTikTokContent(body.message, 500)
            )

            // Queue message for tracking
            if (openId) {
                const schemaName = config.tenant_schema_name as string
                if (schemaName) {
                    await supabase.rpc('execute_sql', {
                        sql: `
                            INSERT INTO ${schemaName}.tiktok_message_queue 
                                (contact_id, open_id, message_text, message_type, status, external_message_id, last_error, sent_at, metadata)
                            VALUES ($1, $2, $3, 'text', $4, $5, $6, $7, $8)
                        `,
                        params: [
                            contactId || null,
                            openId,
                            body.message,
                            result.success ? 'sent' : 'failed',
                            result.messageId || null,
                            result.error || null,
                            result.success ? new Date().toISOString() : null,
                            JSON.stringify(body.metadata || {}),
                        ],
                    })
                }
            }
        }

        // Store in chat_messages if session provided
        if (body.session_id && result.success) {
            const schemaName = config.tenant_schema_name as string
            if (schemaName) {
                await supabase.rpc('execute_sql', {
                    sql: `
                        INSERT INTO ${schemaName}.chat_messages 
                            (session_id, role, content, channel, delivery_status, agent_id, metadata)
                        VALUES ($1, $2, $3, 'tiktok', 'sent', $4, $5)
                    `,
                    params: [
                        body.session_id,
                        body.agent_id ? 'agent' : 'assistant',
                        body.message,
                        body.agent_id || null,
                        JSON.stringify({
                            message_type: messageType,
                            external_message_id: result.messageId,
                            video_id: body.video_id,
                            comment_id: body.comment_id,
                            ...body.metadata,
                        }),
                    ],
                })
            }
        }

        const duration = Date.now() - startTime
        console.log(`[TikTok Send] ${messageType} completed in ${duration}ms, success: ${result.success}`)

        if (!result.success) {
            return new Response(
                JSON.stringify({
                    success: false,
                    error: result.error,
                    errorCode: result.errorCode,
                }),
                { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
            )
        }

        return new Response(
            JSON.stringify({
                success: true,
                messageId: result.messageId,
                messageType,
            }),
            { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )

    } catch (error) {
        console.error('[TikTok Send] Unhandled error:', error)
        return new Response(
            JSON.stringify({ error: 'Internal server error' }),
            { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
    }
})

/**
 * Process pending messages from queue (can be called by a cron job)
 */
export async function processMessageQueue(tenantId: string): Promise<{
    processed: number
    succeeded: number
    failed: number
}> {
    const stats = { processed: 0, succeeded: 0, failed: 0 }

    try {
        // Get TikTok configuration
        const { data: config } = await supabase
            .rpc('get_tiktok_config', { p_tenant_id: tenantId })
            .single()

        if (!config?.is_enabled) {
            console.log('[TikTok Queue] Channel not enabled')
            return stats
        }

        const schemaName = config.tenant_schema_name as string
        if (!schemaName) {
            console.error('[TikTok Queue] No schema name for tenant')
            return stats
        }

        const provider = createTikTokProviderFromChannelConfig({
            provider_type: config.provider_type || 'tiktok_business',
            config: config.config || {},
            webhook_secret: config.webhook_secret,
        })

        if (!provider) {
            console.error('[TikTok Queue] Failed to create provider')
            return stats
        }

        // Get pending messages
        const { data: pendingMessages } = await supabase.rpc('execute_sql', {
            sql: `
                SELECT * FROM ${schemaName}.tiktok_message_queue
                WHERE status = 'pending'
                AND scheduled_at <= NOW()
                AND retry_count < 5
                ORDER BY scheduled_at ASC
                LIMIT 10
            `,
            params: [],
        })

        if (!pendingMessages?.length) {
            return stats
        }

        for (const msg of pendingMessages) {
            stats.processed++

            try {
                const result = await provider.sendDirectMessage(msg.open_id, msg.message_text)

                if (result.success) {
                    await supabase.rpc('execute_sql', {
                        sql: `
                            UPDATE ${schemaName}.tiktok_message_queue
                            SET status = 'sent', external_message_id = $1, sent_at = NOW()
                            WHERE id = $2
                        `,
                        params: [result.messageId, msg.id],
                    })

                    stats.succeeded++
                } else {
                    const newRetryCount = (msg.retry_count || 0) + 1
                    await supabase.rpc('execute_sql', {
                        sql: `
                            UPDATE ${schemaName}.tiktok_message_queue
                            SET status = $1, retry_count = $2, last_error = $3
                            WHERE id = $4
                        `,
                        params: [
                            newRetryCount >= (msg.max_retries || 5) ? 'failed' : 'pending',
                            newRetryCount,
                            result.error,
                            msg.id,
                        ],
                    })

                    stats.failed++
                }
            } catch (error) {
                console.error('[TikTok Queue] Message send error:', error)
                await supabase.rpc('execute_sql', {
                    sql: `
                        UPDATE ${schemaName}.tiktok_message_queue
                        SET retry_count = retry_count + 1, last_error = $1
                        WHERE id = $2
                    `,
                    params: [
                        error instanceof Error ? error.message : 'Unknown error',
                        msg.id,
                    ],
                })

                stats.failed++
            }
        }

        return stats
    } catch (error) {
        console.error('[TikTok Queue] Process error:', error)
        return stats
    }
}
