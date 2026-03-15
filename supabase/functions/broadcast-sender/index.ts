/**
 * Broadcast Sender Edge Function
 * 
 * Processes broadcast queues and sends messages across multiple channels.
 * Designed to be called via:
 * - pg_cron (scheduled job every minute)
 * - Manual trigger from admin API (start broadcast)
 * - Supabase webhook on broadcast status change
 * 
 * Features:
 * - Multi-channel dispatch (WhatsApp, Messenger, Instagram, Telegram, Email)
 * - Rate limiting per channel
 * - Quiet hours respect
 * - Batch processing with configurable size
 * - Pause-aware (checks broadcast status before each batch)
 * - Automatic completion detection
 * - Error handling with retry tracking
 * 
 * Architecture:
 * - Fetches pending broadcasts with status='sending'
 * - Gets batches of pending recipients
 * - Dispatches to existing *-send edge functions
 * - Updates recipient status and broadcast counters
 */

import { serve } from 'https://deno.land/std@0.208.0/http/server.ts'
import { createClient, SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2'

// =====================================================
// CONFIGURATION
// =====================================================

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!

// Processing limits
const MAX_BROADCASTS_PER_RUN = 5
const DEFAULT_BATCH_SIZE = 50

// Edge function URLs (same Supabase project)
const EDGE_FUNCTION_BASE = `${SUPABASE_URL}/functions/v1`

// Channel configuration cache per broadcast run
// Avoids re-fetching config for every recipient
interface ChannelConfig {
    is_configured: boolean
    is_enabled: boolean
    provider_type: string | null
}

const channelConfigCache = new Map<string, ChannelConfig>()

/**
 * Pre-flight validation: check that all selected channels are configured and enabled.
 * Returns list of invalid channels with reasons.
 */
async function validateChannelConfigurations(
    supabase: SupabaseClient,
    tenantId: string,
    channels: string[]
): Promise<{ valid: boolean; errors: string[]; disabled: string[]; unconfigured: string[] }> {
    const errors: string[] = []
    const disabled: string[] = []
    const unconfigured: string[] = []

    for (const channel of channels) {
        const cacheKey = `${tenantId}:${channel}`
        let config: ChannelConfig | undefined = channelConfigCache.get(cacheKey)

        if (!config) {
            config = await fetchChannelConfig(supabase, tenantId, channel)
            channelConfigCache.set(cacheKey, config)
        }

        if (!config.is_configured) {
            unconfigured.push(channel)
            errors.push(`Channel '${channel}' is not configured for this tenant`)
        } else if (!config.is_enabled) {
            disabled.push(channel)
            errors.push(`Channel '${channel}' is configured but disabled`)
        }
    }

    return { valid: errors.length === 0, errors, disabled, unconfigured }
}

async function fetchChannelConfig(
    supabase: SupabaseClient,
    tenantId: string,
    channel: string
): Promise<ChannelConfig> {
    try {
        let rpcName: string
        switch (channel) {
            case 'whatsapp': rpcName = 'get_whatsapp_config'; break
            case 'messenger': rpcName = 'get_messenger_config'; break
            case 'instagram': rpcName = 'get_instagram_config'; break
            case 'telegram': rpcName = 'get_telegram_config'; break
            case 'email': rpcName = 'get_email_config'; break
            default: return { is_configured: false, is_enabled: false, provider_type: null }
        }

        const { data } = await supabase.rpc(rpcName, { p_tenant_id: tenantId })
        const row = Array.isArray(data) ? data[0] : data

        if (!row?.id) {
            return { is_configured: false, is_enabled: false, provider_type: null }
        }

        return {
            is_configured: true,
            is_enabled: row.is_enabled ?? false,
            provider_type: row.provider_type || row.provider || null,
        }
    } catch {
        return { is_configured: false, is_enabled: false, provider_type: null }
    }
}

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

interface BroadcastSenderRequest {
    tenant_id?: string           // Optional: process only this tenant
    broadcast_id?: string        // Optional: process only this broadcast
    batch_size?: number          // Optional: override default batch size
    dry_run?: boolean            // Optional: don't actually send, just log
}

interface Broadcast {
    id: string
    tenant_id: string
    schema_name: string
    name: string
    message_text: string
    subject: string | null
    channels: string[]
    message_template_id: string | null
    message_template_params: Record<string, string> | unknown[]
    message_template_language: string | null
    messages_per_second: number
    respect_quiet_hours: boolean
    quiet_start_time: string
    quiet_end_time: string
    timezone: string
    status: string
}

interface Recipient {
    id: string
    user_id: string | null
    phone_number: string | null
    email: string | null
    display_name: string | null
    whatsapp_contact_id: string | null
    messenger_contact_id: string | null
    instagram_contact_id: string | null
    telegram_contact_id: string | null
}

interface ChannelResult {
    channel: string
    success: boolean
    skipped?: boolean       // true when skipped due to window policy (not a real failure)
    message_id?: string
    error?: string
    message_type?: 'text' | 'template'  // Track message type for delivery warnings
}

interface ProcessingStats {
    broadcasts_processed: number
    recipients_processed: number
    messages_sent: number
    messages_failed: number
    messages_skipped: number
    // Track message types for delivery warnings
    text_messages_sent: number
    template_messages_sent: number
}

// =====================================================
// MAIN HANDLER
// =====================================================

serve(async (req) => {
    // Handle CORS preflight
    if (req.method === 'OPTIONS') {
        return new Response(null, { headers: corsHeaders })
    }

    // Accept both GET (for cron) and POST (for manual trigger)
    if (req.method !== 'POST' && req.method !== 'GET') {
        return new Response('Method not allowed', { status: 405, headers: corsHeaders })
    }

    const startTime = Date.now()
    const stats: ProcessingStats = {
        broadcasts_processed: 0,
        recipients_processed: 0,
        messages_sent: 0,
        messages_failed: 0,
        messages_skipped: 0,
        text_messages_sent: 0,
        template_messages_sent: 0,
    }

    console.log(`[Broadcast] ▶ Run started at ${new Date().toISOString()} | method=${req.method}`)

    try {
        // Parse request body (for POST) or use defaults (for GET/cron)
        let params: BroadcastSenderRequest = {}
        if (req.method === 'POST') {
            try {
                params = await req.json()
            } catch {
                // Empty body is OK
            }
        }

        const batchSize = params.batch_size || DEFAULT_BATCH_SIZE
        const dryRun = params.dry_run || false

        if (params.tenant_id || params.broadcast_id) {
            console.log(`[Broadcast] Manual trigger: tenant=${params.tenant_id || 'all'} broadcast=${params.broadcast_id || 'all'} batch=${batchSize} dry=${dryRun}`)
        }

        // Initialize Supabase client
        const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)

        // Get broadcasts ready to process
        const broadcasts = await getActiveBroadcasts(supabase, params.tenant_id, params.broadcast_id)

        if (broadcasts.length === 0) {
            console.log(`[Broadcast] ✓ No active broadcasts. Duration: ${Date.now() - startTime}ms`)
            return new Response(
                JSON.stringify({
                    success: true,
                    message: 'No active broadcasts to process',
                    stats,
                    duration_ms: Date.now() - startTime,
                }),
                { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
            )
        }

        console.log(`[Broadcast] Found ${broadcasts.length} active broadcast(s): ${broadcasts.map(b => `${b.id.substring(0,8)}[${b.schema_name}]`).join(', ')}`)

        // Process each broadcast
        for (const broadcast of broadcasts) {
            const bId = broadcast.id.substring(0, 8)
            console.log(`[Broadcast] ── ${bId} "${broadcast.name}" | schema=${broadcast.schema_name} channels=${JSON.stringify(broadcast.channels)} template=${broadcast.message_template_id || 'none'}`)

            // Check if we should pause for quiet hours
            if (broadcast.respect_quiet_hours && isQuietHours(
                broadcast.timezone,
                broadcast.quiet_start_time,
                broadcast.quiet_end_time
            )) {
                console.log(`[Broadcast] ── ${bId} ⏸ Skipping — quiet hours (${broadcast.quiet_start_time}-${broadcast.quiet_end_time} ${broadcast.timezone})`)
                continue
            }

            // Pre-flight: validate all selected channels are configured and enabled
            const channelValidation = await validateChannelConfigurations(
                supabase, broadcast.tenant_id, broadcast.channels
            )
            if (!channelValidation.valid) {
                // Filter out unconfigured/disabled channels — continue with valid ones
                const validChannels = broadcast.channels.filter(
                    ch => !channelValidation.unconfigured.includes(ch) && !channelValidation.disabled.includes(ch)
                )
                if (validChannels.length === 0) {
                    console.error(`[Broadcast] ── ${bId} ⛔ All channels invalid: ${channelValidation.errors.join('; ')}`)
                    // Mark broadcast as failed — no usable channels
                    await supabase.rpc('execute_sql', {
                        sql: `UPDATE ${broadcast.schema_name}.broadcasts SET status = 'failed', updated_at = NOW() WHERE id = $1 AND status = 'sending'`,
                        params: [broadcast.id],
                    })
                    continue
                }
                console.warn(`[Broadcast] ── ${bId} ⚠ Some channels invalid (${channelValidation.errors.join('; ')}), continuing with: ${validChannels.join(', ')}`)
                broadcast.channels = validChannels
            }

            // Get rate limit delay
            const delayMs = Math.ceil(1000 / broadcast.messages_per_second)

            // Get batch of pending recipients
            const recipients = await getNextBatch(supabase, broadcast.tenant_id, broadcast.id, batchSize)

            if (recipients.length === 0) {
                // Check if broadcast is complete
                const isComplete = await checkBroadcastComplete(supabase, broadcast.tenant_id, broadcast.id)
                if (isComplete) {
                    console.log(`[Broadcast] ── ${bId} ✅ Completed — all recipients processed`)
                } else {
                    console.log(`[Broadcast] ── ${bId} ⏳ No pending recipients in this batch`)
                }
                continue
            }

            console.log(`[Broadcast] ── ${bId} 📤 Processing ${recipients.length} recipients (rate: ${broadcast.messages_per_second}/s, delay: ${delayMs}ms)`)

            // Consecutive failure tracking for auto-pause
            const CONSECUTIVE_FAILURE_THRESHOLD = 10
            let consecutiveFailures = 0
            let autoPaused = false

            // Process each recipient
            for (const recipient of recipients) {
                // Check if broadcast was paused/cancelled
                const currentStatus = await getBroadcastStatus(supabase, broadcast.tenant_id, broadcast.id)
                if (currentStatus !== 'sending') {
                    console.log(`[Broadcast] ── ${bId} ⛔ Status changed to '${currentStatus}', stopping batch`)
                    break
                }

                const recipientLabel = recipient.display_name || recipient.phone_number || recipient.email || recipient.id.substring(0, 8)

                // Send to recipient across all channels
                const results = await sendToRecipient(
                    supabase,
                    broadcast,
                    recipient,
                    dryRun
                )

                // Detect rate limit errors and apply exponential backoff
                const rateLimited = results.some(r => r.error?.includes('429') || r.error?.toLowerCase().includes('rate limit') || r.error?.toLowerCase().includes('too many'))
                if (rateLimited) {
                    const backoffMs = Math.min(2000 * Math.pow(2, Math.min(consecutiveFailures, 5)), 60000) // Max 60s
                    console.warn(`[Broadcast] ── ${bId} ⏳ Rate limited — backing off ${backoffMs}ms`)
                    await sleep(backoffMs)
                }

                // Update recipient status
                const overallStatus = determineOverallStatus(results)
                const channelStatus = results.reduce((acc, r) => {
                    acc[r.channel] = r.success ? 'sent' : r.skipped ? 'skipped' : 'failed'
                    return acc
                }, {} as Record<string, string>)

                const errorMessage = results
                    .filter(r => !r.success && r.error)
                    .map(r => `${r.channel}: ${r.error}`)
                    .join('; ')

                // Log per-recipient result
                const resultEmoji = overallStatus === 'sent' || overallStatus === 'delivered' ? '✓' : overallStatus === 'skipped' ? '⊘' : '✗'
                const channelResults = results.map(r => `${r.channel}:${r.success ? 'ok' : r.skipped ? 'skip' : 'fail'}`).join(' ')
                console.log(`[Broadcast] ── ${bId}   ${resultEmoji} ${recipientLabel} → ${channelResults}${errorMessage ? ` | ${errorMessage}` : ''}`)

                await updateRecipientStatus(
                    supabase,
                    broadcast.tenant_id,
                    recipient.id,
                    overallStatus,
                    channelStatus,
                    errorMessage || null
                )

                // Update broadcast counters
                if (overallStatus === 'sent' || overallStatus === 'delivered') {
                    await incrementBroadcastCounter(supabase, broadcast.tenant_id, broadcast.id, 'sent_count')
                    stats.messages_sent++
                    consecutiveFailures = 0 // Reset on success
                    
                    // Track message types for delivery warnings
                    for (const r of results) {
                        if (r.channel === 'whatsapp' && r.success) {
                            if (r.message_type === 'template') {
                                stats.template_messages_sent++
                            } else {
                                stats.text_messages_sent++
                            }
                        }
                    }
                } else if (overallStatus === 'failed') {
                    await incrementBroadcastCounter(supabase, broadcast.tenant_id, broadcast.id, 'failed_count')
                    stats.messages_failed++
                    consecutiveFailures++
                } else if (overallStatus === 'skipped') {
                    await incrementBroadcastCounter(supabase, broadcast.tenant_id, broadcast.id, 'skipped_count')
                    stats.messages_skipped++
                    // Skipped due to window policy is expected, don't count as failure
                }

                stats.recipients_processed++

                // Auto-pause if too many consecutive hard failures
                if (consecutiveFailures >= CONSECUTIVE_FAILURE_THRESHOLD) {
                    console.error(`[Broadcast] ── ${bId} ⛔ Auto-pausing: ${consecutiveFailures} consecutive failures. Last error: ${errorMessage}`)
                    await supabase.rpc('execute_sql', {
                        sql: `UPDATE ${broadcast.schema_name}.broadcasts SET status = 'paused', paused_at = NOW(), updated_at = NOW() WHERE id = $1 AND status = 'sending'`,
                        params: [broadcast.id],
                    })
                    autoPaused = true
                    break
                }

                // Rate limiting delay
                if (delayMs > 0) {
                    await sleep(delayMs)
                }
            }

            if (autoPaused) {
                console.log(`[Broadcast] ── ${bId} 📊 Batch stopped (auto-paused): sent=${stats.messages_sent} failed=${stats.messages_failed} skipped=${stats.messages_skipped}`)
            }

            stats.broadcasts_processed++
            console.log(`[Broadcast] ── ${bId} 📊 Batch done: sent=${stats.messages_sent} failed=${stats.messages_failed} skipped=${stats.messages_skipped}`)

            // Check if broadcast is complete after processing batch
            await checkBroadcastComplete(supabase, broadcast.tenant_id, broadcast.id)
        }

        const duration = Date.now() - startTime
        console.log(`[Broadcast] ✓ Run complete: ${stats.broadcasts_processed} broadcasts, ${stats.recipients_processed} recipients (sent=${stats.messages_sent} failed=${stats.messages_failed} skipped=${stats.messages_skipped}) in ${duration}ms`)
        
        // Add delivery warning if template messages were sent
        if (stats.template_messages_sent > 0) {
            console.warn(`[Broadcast] ⚠️ IMPORTANT: ${stats.template_messages_sent} template message(s) were ACCEPTED but may not be DELIVERED.`)
            console.warn(`[Broadcast] 📊 Text messages: ${stats.text_messages_sent} (immediate delivery) | Template messages: ${stats.template_messages_sent} (check Meta Business Manager for actual delivery status)`)
            console.warn(`[Broadcast] 💡 Tip: Recipients with open windows (recent chat) receive text messages. Recipients with closed windows (no chat in 24h) require templates.`)
        }

        return new Response(
            JSON.stringify({
                success: true,
                message: `Processed ${stats.broadcasts_processed} broadcast(s)`,
                stats,
                duration_ms: duration,
            }),
            { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )

    } catch (error) {
        console.error('[Broadcast] Error:', error)
        return new Response(
            JSON.stringify({
                success: false,
                error: error instanceof Error ? error.message : 'Internal server error',
                stats,
                duration_ms: Date.now() - startTime,
            }),
            { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
    }
})

// =====================================================
// DATABASE FUNCTIONS
// =====================================================

async function getActiveBroadcasts(
    supabase: SupabaseClient,
    tenantId?: string,
    broadcastId?: string
): Promise<Broadcast[]> {
    // Iterate through active tenants and find broadcasts with status='sending'
    const { data: tenants, error: tenantsError } = await supabase
        .from('tenants')
        .select('id, schema_name')
        .eq('status', 'active')

    if (tenantsError || !tenants?.length) {
        console.error('[Broadcast] Failed to get tenants:', tenantsError)
        return []
    }

    console.log(`[Broadcast] Scanning ${tenants.length} active tenant(s)${tenantId ? ` (filtered: ${tenantId})` : ''}${broadcastId ? ` (broadcast: ${broadcastId})` : ''}`)
    const broadcasts: Broadcast[] = []

    for (const tenant of tenants) {
        if (tenantId && tenant.id !== tenantId) continue

        try {
            // Check if this tenant has the broadcasts table before querying.
            // Some tenants may not have the mass messaging migration applied.
            const { data: tableCheck } = await supabase.rpc('execute_sql', {
                sql: `
                    SELECT 1 FROM information_schema.tables
                    WHERE table_schema = '${tenant.schema_name}'
                    AND table_name = 'broadcasts'
                    LIMIT 1
                `,
                params: [],
            })
            if (!tableCheck?.length) {
                // Tenant doesn't have broadcasts table — skip silently
                continue
            }

            // Diagnostic: show all non-completed broadcasts in this tenant
            const { data: allBroadcasts } = await supabase.rpc('execute_sql', {
                sql: `
                    SELECT id, name, status, schedule_type, scheduled_at, created_at
                    FROM ${tenant.schema_name}.broadcasts
                    WHERE status NOT IN ('completed', 'cancelled')
                    ORDER BY created_at DESC
                    LIMIT 5
                `,
                params: [],
            })
            if (allBroadcasts?.length) {
                console.log(`[Broadcast] ${tenant.schema_name}: ${allBroadcasts.length} active broadcast(s):`)
                for (const b of allBroadcasts) {
                    console.log(`[Broadcast]   ${b.id?.substring(0,8)} status=${b.status} schedule=${b.schedule_type} scheduled_at=${b.scheduled_at} name="${b.name}"`)
                }
            } else {
                console.log(`[Broadcast] ${tenant.schema_name}: no active broadcasts`)
            }

            // First: auto-start any scheduled broadcasts whose time has arrived.
            // These have status='scheduled' and scheduled_at <= NOW() — transition
            // them to 'sending' by calling start_broadcast RPC (populates recipients).
            const { data: scheduledData } = await supabase.rpc('execute_sql', {
                sql: `
                    SELECT id FROM ${tenant.schema_name}.broadcasts
                    WHERE status = 'scheduled'
                    AND scheduled_at IS NOT NULL AND scheduled_at <= NOW()
                    ${broadcastId ? `AND id = '${broadcastId}'` : ''}
                    LIMIT ${MAX_BROADCASTS_PER_RUN}
                `,
                params: [],
            })

            if (scheduledData?.length) {
                console.log(`[Broadcast] ⏰ Found ${scheduledData.length} scheduled broadcast(s) ready in ${tenant.schema_name}`)
                for (const sb of scheduledData) {
                    try {
                        console.log(`[Broadcast] ⏰ Auto-starting scheduled broadcast ${sb.id} in ${tenant.schema_name}`)
                        await supabase.rpc('start_broadcast', {
                            p_tenant_id: tenant.id,
                            p_broadcast_id: sb.id,
                        })
                    } catch (startErr) {
                        console.error(`[Broadcast] Failed to auto-start scheduled ${sb.id}:`, startErr)
                    }
                }
            }

            // Now fetch all broadcasts ready to process (status='sending' and time OK)
            const { data, error } = await supabase.rpc('execute_sql', {
                sql: `
                    SELECT 
                        id,
                        name,
                        message_text,
                        subject,
                        channels,
                        message_template_id,
                        message_template_params,
                        message_template_language,
                        messages_per_second,
                        respect_quiet_hours,
                        quiet_start_time::text,
                        quiet_end_time::text,
                        timezone,
                        status
                    FROM ${tenant.schema_name}.broadcasts
                    WHERE status = 'sending'
                    AND (scheduled_at IS NULL OR scheduled_at <= NOW())
                    ${broadcastId ? `AND id = '${broadcastId}'` : ''}
                    LIMIT ${MAX_BROADCASTS_PER_RUN}
                `,
                params: [],
            })

            if (error) {
                console.error(`[Broadcast] Failed to get broadcasts for ${tenant.schema_name}:`, error)
                continue
            }

            if (data?.length) {
                for (const b of data) {
                    broadcasts.push({
                        ...b,
                        tenant_id: tenant.id,
                        schema_name: tenant.schema_name,
                        channels: typeof b.channels === 'string' ? JSON.parse(b.channels) : b.channels,
                    })
                }
            }
        } catch (err) {
            console.error(`[Broadcast] Error querying ${tenant.schema_name}:`, err)
        }
    }

    return broadcasts
}

async function getNextBatch(
    supabase: SupabaseClient,
    tenantId: string,
    broadcastId: string,
    batchSize: number
): Promise<Recipient[]> {
    const { data, error } = await supabase.rpc('get_next_broadcast_batch', {
        p_tenant_id: tenantId,
        p_broadcast_id: broadcastId,
        p_batch_size: batchSize,
    })

    if (error) {
        console.error('[Broadcast] Failed to get batch:', error)
        return []
    }

    return data || []
}

async function getBroadcastStatus(
    supabase: SupabaseClient,
    tenantId: string,
    broadcastId: string
): Promise<string> {
    const { data } = await supabase.rpc('get_broadcast_stats', {
        p_tenant_id: tenantId,
        p_broadcast_id: broadcastId,
    })

    return data?.[0]?.status || 'unknown'
}

async function updateRecipientStatus(
    supabase: SupabaseClient,
    tenantId: string,
    recipientId: string,
    status: string,
    channelStatus: Record<string, string>,
    errorMessage: string | null
): Promise<void> {
    await supabase.rpc('update_recipient_status', {
        p_tenant_id: tenantId,
        p_recipient_id: recipientId,
        p_status: status,
        p_channel_status: channelStatus,
        p_error_message: errorMessage,
    })
}

async function incrementBroadcastCounter(
    supabase: SupabaseClient,
    tenantId: string,
    broadcastId: string,
    counter: string
): Promise<void> {
    await supabase.rpc('increment_broadcast_counter', {
        p_tenant_id: tenantId,
        p_broadcast_id: broadcastId,
        p_counter: counter,
    })
}

async function checkBroadcastComplete(
    supabase: SupabaseClient,
    tenantId: string,
    broadcastId: string
): Promise<boolean> {
    const { data } = await supabase.rpc('check_broadcast_complete', {
        p_tenant_id: tenantId,
        p_broadcast_id: broadcastId,
    })

    return data === true
}

// =====================================================
// CHANNEL DISPATCH FUNCTIONS
// =====================================================

async function sendToRecipient(
    supabase: SupabaseClient,
    broadcast: Broadcast,
    recipient: Recipient,
    dryRun: boolean
): Promise<ChannelResult[]> {
    const results: ChannelResult[] = []
    const channels = broadcast.channels || ['whatsapp']

    for (const channel of channels) {
        try {
            if (dryRun) {
                console.log(`[Broadcast] DRY RUN - Would send to ${recipient.phone_number || recipient.email} via ${channel}`)
                results.push({ channel, success: true, message_id: 'dry_run' })
                continue
            }

            let result: ChannelResult

            switch (channel) {
                case 'whatsapp':
                    result = await sendViaWhatsApp(broadcast, recipient)
                    break
                case 'messenger':
                    result = await sendViaMessenger(broadcast, recipient)
                    break
                case 'instagram':
                    result = await sendViaInstagram(broadcast, recipient)
                    break
                case 'telegram':
                    result = await sendViaTelegram(broadcast, recipient)
                    break
                case 'email':
                    result = await sendViaEmail(supabase, broadcast, recipient)
                    break
                default:
                    result = { channel, success: false, error: `Unknown channel: ${channel}` }
            }

            results.push(result)

            // Store broadcast message in chat history on successful send
            if (result.success && channel !== 'email') {
                const contactId = channel === 'whatsapp' ? recipient.whatsapp_contact_id
                    : channel === 'messenger' ? recipient.messenger_contact_id
                    : channel === 'instagram' ? recipient.instagram_contact_id
                    : channel === 'telegram' ? recipient.telegram_contact_id
                    : null

                if (contactId) {
                    try {
                        await storeBroadcastMessage(
                            supabase,
                            broadcast.tenant_id,
                            broadcast.id,
                            broadcast.name,
                            channel,
                            contactId,
                            broadcast.message_text,
                            result.message_id || null
                        )
                    } catch (storeErr) {
                        // Non-critical: log but track failure on recipient
                        console.error(`[Broadcast] Failed to store chat message for ${channel}:`, storeErr)
                        try {
                            await supabase.rpc('execute_sql', {
                                sql: `UPDATE ${broadcast.schema_name}.broadcast_recipients SET chat_storage_failed = true WHERE id = $1`,
                                params: [recipient.id],
                            })
                        } catch { /* best effort */ }
                    }
                }

                // Mark session with template timestamp for session-reopen logic
                // When a customer replies after this template, the session reopens instead of creating new
                if (channel === 'whatsapp' && broadcast.message_template_id && result.success && contactId) {
                    try {
                        await supabase.rpc('execute_sql', {
                            sql: `UPDATE ${broadcast.schema_name}.chat_sessions
                                  SET last_template_sent_at = NOW(), last_message_at = NOW()
                                  WHERE whatsapp_contact_id = $1 AND ended_at IS NULL
                                  OR id = (SELECT current_session_id FROM ${broadcast.schema_name}.whatsapp_contacts WHERE id = $1)`,
                            params: [contactId],
                        })
                    } catch { /* non-critical */ }
                }

                // Record send for frequency capping
                const contactIdentifier = recipient.phone_number || recipient.email
                if (contactIdentifier) {
                    try {
                        await supabase.rpc('record_broadcast_send', {
                            p_tenant_id: broadcast.tenant_id,
                            p_broadcast_id: broadcast.id,
                            p_contact_identifier: contactIdentifier,
                            p_channel: channel,
                        })
                    } catch {
                        // Non-critical
                    }
                }

                // Log template message for contact tracking (WhatsApp only, when template used)
                if (channel === 'whatsapp' && broadcast.message_template_id) {
                    try {
                        // Resolve template category from DB for accurate logging
                        let tplCategory = 'MARKETING'
                        try {
                            const { data: tplCatData } = await supabase.rpc('get_whatsapp_template_by_name', {
                                p_tenant_id: broadcast.tenant_id,
                                p_name: broadcast.message_template_id,
                                p_language: broadcast.message_template_language || 'ar',
                            })
                            const tplCatRow = Array.isArray(tplCatData) ? tplCatData[0] : tplCatData
                            if (tplCatRow?.category) tplCategory = tplCatRow.category
                        } catch { /* fallback to MARKETING */ }

                        await logContactTemplateMessage(
                            supabase,
                            broadcast.tenant_id,
                            channel,
                            broadcast.message_template_id,
                            broadcast.message_template_language || 'ar',
                            tplCategory,
                            broadcast.message_template_params || {},
                            recipient.phone_number || null,
                            recipient.whatsapp_contact_id || null,
                            broadcast.id,
                            broadcast.name,
                            result.message_id || null,
                            result.success ? 'sent' : 'failed',
                            result.error || null
                        )
                    } catch (logErr) {
                        // Non-critical: log but don't fail
                        console.error(`[Broadcast] Failed to log template message:`, logErr)
                    }
                }
            }

        } catch (error) {
            console.error(`[Broadcast] Error sending via ${channel}:`, error)
            results.push({
                channel,
                success: false,
                error: error instanceof Error ? error.message : 'Unknown error',
            })
        }
    }

    return results
}

/**
 * Store a broadcast message in the conversation chat_messages table
 * so it appears in the manage AI conversations UI with a broadcast note.
 */
async function storeBroadcastMessage(
    supabase: SupabaseClient,
    tenantId: string,
    broadcastId: string,
    broadcastName: string,
    channel: string,
    contactId: string,
    messageText: string,
    externalMessageId: string | null
): Promise<void> {
    await supabase.rpc('store_broadcast_chat_message', {
        p_tenant_id: tenantId,
        p_broadcast_id: broadcastId,
        p_broadcast_name: broadcastName,
        p_channel: channel,
        p_contact_id: contactId,
        p_message_text: messageText,
        p_external_message_id: externalMessageId,
    })
}

/**
 * Log a template message sent to a contact for tracking purposes.
 * Enables managers to view communication history with each contact.
 */
async function logContactTemplateMessage(
    supabase: SupabaseClient,
    tenantId: string,
    channel: string,
    templateName: string,
    templateLanguage: string,
    templateCategory: string,
    templateParams: unknown,
    phoneNumber: string | null,
    whatsappContactId: string | null,
    broadcastId: string,
    broadcastName: string,
    externalMessageId: string | null,
    status: string,
    errorMessage: string | null
): Promise<void> {
    await supabase.rpc('log_contact_template_message', {
        p_tenant_id: tenantId,
        p_channel: channel,
        p_template_name: templateName,
        p_template_language: templateLanguage,
        p_template_category: templateCategory,
        p_template_params: typeof templateParams === 'object' ? templateParams : {},
        p_message_type: 'broadcast',
        p_phone_number: phoneNumber,
        p_whatsapp_contact_id: whatsappContactId,
        p_broadcast_id: broadcastId,
        p_broadcast_name: broadcastName,
        p_chat_session_id: null,
        p_external_message_id: externalMessageId,
        p_status: status,
        p_sent_by_user_id: null,
        p_sent_by_system: true,
        p_metadata: errorMessage ? { error: errorMessage } : {},
    })
}

async function sendViaWhatsApp(broadcast: Broadcast, recipient: Recipient): Promise<ChannelResult> {
    if (!recipient.phone_number) {
        return { channel: 'whatsapp', success: false, error: 'No phone number' }
    }

    // Check channel is configured and enabled (cached)
    const supabaseWa = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)
    const cacheKey = `${broadcast.tenant_id}:whatsapp`
    const chConfig = channelConfigCache.get(cacheKey) || await fetchChannelConfig(
        supabaseWa, broadcast.tenant_id, 'whatsapp'
    )
    if (!chConfig.is_configured) {
        return { channel: 'whatsapp', success: false, error: 'WhatsApp not configured for this tenant' }
    }
    if (!chConfig.is_enabled) {
        return { channel: 'whatsapp', success: false, skipped: true, error: 'WhatsApp channel is disabled' }
    }

    // Check messaging window for this contact
    const windowOpen = recipient.whatsapp_contact_id
        ? await checkContactWindowOpen(
              supabaseWa,
              broadcast.schema_name, 'whatsapp', recipient.whatsapp_contact_id
          )
        : false

    // Log window status for debugging delivery issues
    const recipientLabel = recipient.display_name || recipient.phone_number
    console.log(`[Broadcast] 📱 ${recipientLabel}: window=${windowOpen ? 'OPEN (text)' : 'CLOSED (template)'} contact_id=${recipient.whatsapp_contact_id || 'none'}`)

    // Determine message type based on window state
    let messageType: 'text' | 'template' = 'text'
    if (!windowOpen) {
        // Window closed — must use template
        if (broadcast.message_template_id) {
            messageType = 'template'
            
            // Pre-flight: validate template is approved before sending
            const templateStatus = await validateTemplateStatus(
                supabaseWa,
                broadcast.tenant_id,
                broadcast.message_template_id,
                broadcast.message_template_language || 'ar'
            )
            
            if (!templateStatus.valid) {
                console.error(`[Broadcast] ⛔ Template '${broadcast.message_template_id}' not valid: ${templateStatus.error}`)
                return {
                    channel: 'whatsapp',
                    success: false,
                    error: `Template not valid: ${templateStatus.error}. Check Meta Business Manager.`,
                }
            }
            
            if (templateStatus.warning) {
                console.warn(`[Broadcast] ⚠️ Template warning: ${templateStatus.warning}`)
            }
        } else {
            // No template configured — skip this recipient
            return {
                channel: 'whatsapp',
                success: false,
                skipped: true,
                error: 'Messaging window closed and no WhatsApp template configured. Template required for outside-window messages.',
            }
        }
    }

    // Build payload — include template fields when sending as template
    const sendPayload: Record<string, unknown> = {
        tenant_id: broadcast.tenant_id,
        phone_number: recipient.phone_number,
        message: broadcast.message_text,
        message_type: messageType,
        store_message: false,
        broadcast_id: broadcast.id,
    }

    if (messageType === 'template' && broadcast.message_template_id) {
        sendPayload.template_name = broadcast.message_template_id
        const rawParams = typeof broadcast.message_template_params === 'string'
            ? JSON.parse(broadcast.message_template_params)
            : (broadcast.message_template_params || {})
        // Resolve template parameter values.
        // Parameters can contain special source markers (set by the UI) that get
        // resolved to actual per-recipient values at send time. This lets the manager
        // assign any data source to any parameter number.
        //
        // Source markers:
        //   __auto_customer_name__  → recipient.display_name
        //   __auto_catalog_text__   → broadcast.message_text (catalog-generated)
        //   __auto_broadcast_text__ → broadcast.message_text
        //   (any other string)      → used as-is (static value)
        //   (empty)                 → fallback auto-fill for backward compat
        const params: Record<string, string> = {}
        const hasAnyMarker = Object.values(rawParams).some(
            (v: unknown) => typeof v === 'string' && (v as string).startsWith('__auto_')
        )

        // Sanitize text for WhatsApp template params:
        // - Remove WhatsApp formatting markers (*bold*, _italic_, ~strike~)
        // - Convert multiple newlines to single space for compact display
        // - Trim excess whitespace
        // - IMPORTANT: Truncate to 1024 chars (WhatsApp template param limit)
        //   Messages with params >1024 chars are accepted but silently not delivered
        const WHATSAPP_PARAM_LIMIT = 1024
        const sanitizeForTemplate = (text: string): string => {
            let result = text
                .replace(/\*([^*]+)\*/g, '$1')  // Remove *bold*
                .replace(/_([^_]+)_/g, '$1')    // Remove _italic_
                .replace(/~([^~]+)~/g, '$1')    // Remove ~strikethrough~
                .replace(/\n+/g, ' ')           // Convert newlines to spaces
                .replace(/\s+/g, ' ')           // Collapse multiple spaces
                .trim()
            
            // Truncate if exceeds WhatsApp limit (leave room for ellipsis)
            if (result.length > WHATSAPP_PARAM_LIMIT) {
                result = result.substring(0, WHATSAPP_PARAM_LIMIT - 3) + '...'
                console.warn(`[Broadcast] Template param truncated from ${text.length} to ${WHATSAPP_PARAM_LIMIT} chars`)
            }
            return result
        }

        for (const [key, val] of Object.entries(rawParams)) {
            const strVal = typeof val === 'string' ? val : String(val || '')
            if (strVal === '__auto_customer_name__') {
                params[key] = recipient.display_name || ''
            } else if (strVal === '__auto_catalog_text__' || strVal === '__auto_broadcast_text__') {
                params[key] = sanitizeForTemplate(broadcast.message_text || '')
            } else {
                params[key] = strVal
            }
        }

        // Backward compatibility: if no source markers were used (old-style broadcasts),
        // auto-fill {{1}} with customer name and {{2}} with message_text if not set.
        // IMPORTANT: Always set params in order even if empty to maintain correct
        // parameter positions for the WhatsApp API (fixes #132018 error).
        if (!hasAnyMarker) {
            if (!params['1']) {
                params['1'] = recipient.display_name || ''
            }
            if (!params['2']) {
                params['2'] = sanitizeForTemplate(broadcast.message_text || '')
            }
        }
        sendPayload.template_params = params
        
        // Log template params for debugging
        console.log(`[Broadcast] Template params for ${recipient.phone_number}: ${JSON.stringify(params)}`)

        // Use cached template language from broadcast record (set at creation time).
        // Falls back to DB lookup only if not cached (legacy broadcasts).
        let templateLang = broadcast.message_template_language || ''
        if (!templateLang) {
            templateLang = 'ar'
            try {
                const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)
                const { data: tplData } = await supabase.rpc('get_whatsapp_template_by_name', {
                    p_tenant_id: broadcast.tenant_id,
                    p_name: broadcast.message_template_id,
                    p_language: 'ar',
                })
                const tpl = Array.isArray(tplData) ? tplData[0] : tplData
                if (tpl?.language) {
                    templateLang = tpl.language
                } else {
                    // Template not found with 'ar' — try finding any language version
                    const { data: allTpls } = await supabase.rpc('get_whatsapp_templates', {
                        p_tenant_id: broadcast.tenant_id,
                        p_status: null,
                        p_category: null,
                        p_search: broadcast.message_template_id,
                        p_active_only: false,
                    })
                    const match = Array.isArray(allTpls) ? allTpls.find((t: { name: string }) => t.name === broadcast.message_template_id) : null
                    if (match?.language) {
                        templateLang = match.language
                    }
                }
                // Cache it on the broadcast object so subsequent recipients skip this lookup
                broadcast.message_template_language = templateLang
            } catch {
                // Fall back to 'ar' if lookup fails
            }
        }
        sendPayload.template_language = templateLang
    }

    const response = await fetch(`${EDGE_FUNCTION_BASE}/whatsapp-send`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
        },
        body: JSON.stringify(sendPayload),
    })

    const data = await response.json()

    // Enhanced logging for delivery tracking
    const sendLabel = recipient.display_name || recipient.phone_number
    if (data.success) {
        if (messageType === 'template') {
            // IMPORTANT: WhatsApp "accepted" status doesn't mean delivered!
            // Template messages are queued by WhatsApp and may fail silently if:
            // - Template is not approved for the region
            // - Template quality score is low
            // - Recipient hasn't opted in to marketing messages
            // - Phone number is invalid or not on WhatsApp
            console.log(`[Broadcast] 📨 ${sendLabel}: Template ACCEPTED (msg_id=${data.message_id}). Note: 'accepted' ≠ 'delivered'. Check Meta Business Manager for actual delivery status.`)
        } else {
            console.log(`[Broadcast] ✅ ${sendLabel}: Text message sent (msg_id=${data.message_id})`)
        }
    } else {
        console.error(`[Broadcast] ❌ ${sendLabel}: Send failed - ${data.error}`)
    }

    return {
        channel: 'whatsapp',
        success: data.success === true,
        message_id: data.message_id,
        error: data.error,
        message_type: messageType,
    }
}

async function sendViaMessenger(broadcast: Broadcast, recipient: Recipient): Promise<ChannelResult> {
    // messenger_contact_id is a UUID reference to messenger_contacts table
    // We need to resolve it to the actual PSID (platform_user_id)
    if (!recipient.messenger_contact_id) {
        return { channel: 'messenger', success: false, error: 'No Messenger contact' }
    }

    // Check channel is configured and enabled (cached)
    const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)
    const cacheKey = `${broadcast.tenant_id}:messenger`
    const chConfig = channelConfigCache.get(cacheKey) || await fetchChannelConfig(supabase, broadcast.tenant_id, 'messenger')
    if (!chConfig.is_configured) {
        return { channel: 'messenger', success: false, error: 'Messenger not configured for this tenant' }
    }
    if (!chConfig.is_enabled) {
        return { channel: 'messenger', success: false, skipped: true, error: 'Messenger channel is disabled' }
    }

    // Check messaging window — Meta does not allow promotional messages outside 24h window
    const windowOpen = await checkContactWindowOpen(
        supabase, broadcast.schema_name, 'messenger', recipient.messenger_contact_id
    )

    if (!windowOpen) {
        // Messenger does not support paid templates for broadcasts.
        // HUMAN_AGENT tag is for support only, not promotional broadcasts.
        return {
            channel: 'messenger',
            success: false,
            skipped: true,
            error: 'Messaging window closed (24h). Messenger does not allow promotional messages outside the window.',
        }
    }

    // Resolve platform ID via direct SQL lookup
    const { data: contactData } = await supabase.rpc('execute_sql', {
        sql: `SELECT platform_user_id FROM ${broadcast.schema_name}.messenger_contacts WHERE id = $1 LIMIT 1`,
        params: [recipient.messenger_contact_id],
    })

    const psid = contactData?.[0]?.platform_user_id
    if (!psid) {
        return { channel: 'messenger', success: false, error: 'Could not resolve Messenger PSID' }
    }

    const response = await fetch(`${EDGE_FUNCTION_BASE}/messenger-send`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
        },
        body: JSON.stringify({
            tenant_id: broadcast.tenant_id,
            recipient_id: psid,
            message: broadcast.message_text,
            message_type: 'text',
            broadcast_id: broadcast.id,
        }),
    })

    const data = await response.json()

    return {
        channel: 'messenger',
        success: data.success === true,
        message_id: data.message_id,
        error: data.error,
    }
}

async function sendViaInstagram(broadcast: Broadcast, recipient: Recipient): Promise<ChannelResult> {
    // instagram_contact_id is a UUID reference to instagram_contacts table
    // We need to resolve it to the actual IGSID (platform_user_id)
    if (!recipient.instagram_contact_id) {
        return { channel: 'instagram', success: false, error: 'No Instagram contact' }
    }

    // Check channel is configured and enabled (cached)
    const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)
    const cacheKey = `${broadcast.tenant_id}:instagram`
    const chConfig = channelConfigCache.get(cacheKey) || await fetchChannelConfig(supabase, broadcast.tenant_id, 'instagram')
    if (!chConfig.is_configured) {
        return { channel: 'instagram', success: false, error: 'Instagram not configured for this tenant' }
    }
    if (!chConfig.is_enabled) {
        return { channel: 'instagram', success: false, skipped: true, error: 'Instagram channel is disabled' }
    }

    // Check messaging window — Meta does not allow promotional messages outside 24h window
    const windowOpen = await checkContactWindowOpen(
        supabase, broadcast.schema_name, 'instagram', recipient.instagram_contact_id
    )

    if (!windowOpen) {
        // Instagram does not support paid templates for broadcasts.
        // human_agent tag is for support only, not promotional broadcasts.
        return {
            channel: 'instagram',
            success: false,
            skipped: true,
            error: 'Messaging window closed (24h). Instagram does not allow promotional messages outside the window.',
        }
    }

    const { data: contactData } = await supabase.rpc('execute_sql', {
        sql: `SELECT platform_user_id FROM ${broadcast.schema_name}.instagram_contacts WHERE id = $1 LIMIT 1`,
        params: [recipient.instagram_contact_id],
    })

    const igsid = contactData?.[0]?.platform_user_id
    if (!igsid) {
        return { channel: 'instagram', success: false, error: 'Could not resolve Instagram IGSID' }
    }

    const response = await fetch(`${EDGE_FUNCTION_BASE}/instagram-send`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
        },
        body: JSON.stringify({
            tenant_id: broadcast.tenant_id,
            recipient_id: igsid,
            message: broadcast.message_text,
            message_type: 'text',
            broadcast_id: broadcast.id,
        }),
    })

    const data = await response.json()

    return {
        channel: 'instagram',
        success: data.success === true,
        message_id: data.message_id,
        error: data.error,
    }
}

async function sendViaTelegram(broadcast: Broadcast, recipient: Recipient): Promise<ChannelResult> {
    // telegram_contact_id is a UUID reference to telegram_contacts table
    // We need to resolve it to the actual Telegram chat_id (numeric)
    if (!recipient.telegram_contact_id) {
        return { channel: 'telegram', success: false, error: 'No Telegram contact' }
    }

    // Check channel is configured and enabled (cached)
    const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)
    const cacheKey = `${broadcast.tenant_id}:telegram`
    const chConfig = channelConfigCache.get(cacheKey) || await fetchChannelConfig(supabase, broadcast.tenant_id, 'telegram')
    if (!chConfig.is_configured) {
        return { channel: 'telegram', success: false, error: 'Telegram not configured for this tenant' }
    }
    if (!chConfig.is_enabled) {
        return { channel: 'telegram', success: false, skipped: true, error: 'Telegram channel is disabled' }
    }
    const { data: contactData } = await supabase.rpc('execute_sql', {
        sql: `SELECT telegram_chat_id FROM ${broadcast.schema_name}.telegram_contacts WHERE id = $1 LIMIT 1`,
        params: [recipient.telegram_contact_id],
    })

    const chatId = contactData?.[0]?.telegram_chat_id
    if (!chatId) {
        return { channel: 'telegram', success: false, error: 'Could not resolve Telegram chat ID' }
    }

    const response = await fetch(`${EDGE_FUNCTION_BASE}/telegram-send`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
        },
        body: JSON.stringify({
            tenant_id: broadcast.tenant_id,
            chat_id: chatId,
            message: broadcast.message_text,
            message_type: 'text',
            broadcast_id: broadcast.id,
        }),
    })

    const data = await response.json()

    return {
        channel: 'telegram',
        success: data.success === true,
        message_id: data.message_id,
        error: data.error,
    }
}

async function sendViaEmail(
    supabase: SupabaseClient,
    broadcast: Broadcast,
    recipient: Recipient
): Promise<ChannelResult> {
    if (!recipient.email) {
        return { channel: 'email', success: false, error: 'No email address' }
    }

    // Get email config for tenant to check if enabled and within daily limit
    const { data: emailConfig } = await supabase.rpc('get_email_config', {
        p_tenant_id: broadcast.tenant_id,
    })

    if (!emailConfig?.length || !emailConfig[0].is_enabled) {
        return { channel: 'email', success: false, error: 'Email not configured' }
    }

    const config = emailConfig[0]

    // Check daily limit (don't increment here — email-send handles incrementing)
    if (config.sent_today >= config.daily_limit) {
        return { channel: 'email', success: false, error: 'Daily email limit reached' }
    }

    // Call email-send edge function
    try {
        const response = await fetch(`${EDGE_FUNCTION_BASE}/email-send`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
            },
            body: JSON.stringify({
                tenant_id: broadcast.tenant_id,
                to: recipient.email,
                subject: broadcast.subject || broadcast.name,
                body: broadcast.message_text,
                recipient_name: recipient.display_name,
            }),
        })

        const data = await response.json()

        return {
            channel: 'email',
            success: data.success === true,
            message_id: data.message_id,
            error: data.error,
        }
    } catch (error) {
        // email-send function may not exist yet
        return {
            channel: 'email',
            success: false,
            error: error instanceof Error ? error.message : 'Email send failed',
        }
    }
}

// =====================================================
// UTILITY FUNCTIONS
// =====================================================

/**
 * Check if the messaging window is open for a contact on a given channel.
 * Window is 24h from last_user_message_at (except Telegram which has no window).
 * Returns true if window is open (free message), false if closed (template required).
 */
async function checkContactWindowOpen(
    supabase: SupabaseClient,
    schemaName: string,
    channel: string,
    contactId: string
): Promise<boolean> {
    // Telegram has no window restrictions
    if (channel === 'telegram') return true

    const contactTable = channel === 'whatsapp' ? 'whatsapp_contacts'
        : channel === 'messenger' ? 'messenger_contacts'
        : channel === 'instagram' ? 'instagram_contacts'
        : null

    if (!contactTable) return false

    try {
        const { data } = await supabase.rpc('execute_sql', {
            sql: `SELECT last_user_message_at FROM ${schemaName}.${contactTable} WHERE id = $1 LIMIT 1`,
            params: [contactId],
        })

        const lastUserMsg = data?.[0]?.last_user_message_at
        if (!lastUserMsg) return false // No user message ever → window closed

        const lastMsgTime = new Date(lastUserMsg).getTime()
        const windowMs = 24 * 60 * 60 * 1000 // 24 hours
        return (Date.now() - lastMsgTime) < windowMs
    } catch (err) {
        console.error(`[Broadcast] Error checking window for ${channel}:`, err)
        return false // Default to closed on error (safer — avoids sending without template)
    }
}

/**
 * Validate that a WhatsApp template is approved and ready to use.
 * Returns { valid: true } if template can be used, or { valid: false, error } if not.
 * Also returns warnings for quality issues that may affect delivery.
 */
interface TemplateValidationResult {
    valid: boolean
    error?: string
    warning?: string
    status?: string
    qualityScore?: string
}

// Cache template validation to avoid repeated lookups for same broadcast
const templateValidationCache = new Map<string, TemplateValidationResult>()

async function validateTemplateStatus(
    supabase: SupabaseClient,
    tenantId: string,
    templateName: string,
    language: string
): Promise<TemplateValidationResult> {
    const cacheKey = `${tenantId}:${templateName}:${language}`
    const cached = templateValidationCache.get(cacheKey)
    if (cached) return cached

    try {
        // Look up template in local DB first (synced from Meta)
        const { data: tplData } = await supabase.rpc('get_whatsapp_template_by_name', {
            p_tenant_id: tenantId,
            p_name: templateName,
            p_language: language,
        })

        const template = Array.isArray(tplData) ? tplData[0] : tplData

        if (!template) {
            const result: TemplateValidationResult = {
                valid: false,
                error: `Template '${templateName}' (${language}) not found in database. Sync templates from Meta Business Manager.`,
            }
            templateValidationCache.set(cacheKey, result)
            return result
        }

        // Check template status
        const status = template.status?.toUpperCase()
        if (status !== 'APPROVED') {
            const result: TemplateValidationResult = {
                valid: false,
                error: `Template status is '${status}' (must be APPROVED)`,
                status,
            }
            templateValidationCache.set(cacheKey, result)
            return result
        }

        // Check quality score if available
        const qualityScore = template.quality_score?.toUpperCase()
        let warning: string | undefined
        if (qualityScore === 'RED' || qualityScore === 'LOW') {
            warning = `Template quality is ${qualityScore}. Messages may have reduced delivery. Consider improving template quality in Meta Business Manager.`
        } else if (qualityScore === 'YELLOW' || qualityScore === 'MEDIUM') {
            warning = `Template quality is ${qualityScore}. Monitor delivery rates.`
        }

        const result: TemplateValidationResult = {
            valid: true,
            status,
            qualityScore,
            warning,
        }
        templateValidationCache.set(cacheKey, result)
        return result

    } catch (err) {
        console.error(`[Broadcast] Error validating template ${templateName}:`, err)
        // On error, allow sending but warn — don't block broadcast due to validation failure
        return {
            valid: true,
            warning: 'Could not validate template status. Proceeding with send.',
        }
    }
}

function isQuietHours(timezone: string, quietStart: string, quietEnd: string): boolean {
    try {
        // Get current time in the specified timezone
        const now = new Date()
        const formatter = new Intl.DateTimeFormat('en-US', {
            timeZone: timezone,
            hour: '2-digit',
            minute: '2-digit',
            hour12: false,
        })

        const parts = formatter.formatToParts(now)
        const hour = parseInt(parts.find(p => p.type === 'hour')?.value || '0')
        const minute = parseInt(parts.find(p => p.type === 'minute')?.value || '0')
        const currentMinutes = hour * 60 + minute

        // Parse quiet hours (format: "HH:MM:SS" or "HH:MM")
        const parseTime = (timeStr: string): number => {
            const [h, m] = timeStr.split(':').map(Number)
            return h * 60 + m
        }

        const startMinutes = parseTime(quietStart)
        const endMinutes = parseTime(quietEnd)

        // Handle overnight quiet hours (e.g., 21:00 - 08:00)
        if (startMinutes > endMinutes) {
            // Quiet hours span midnight
            return currentMinutes >= startMinutes || currentMinutes < endMinutes
        } else {
            // Normal range (e.g., 22:00 - 06:00 where start < end wouldn't make sense, but handle anyway)
            return currentMinutes >= startMinutes && currentMinutes < endMinutes
        }
    } catch (error) {
        console.error('[Broadcast] Error checking quiet hours:', error)
        return false // Default to not quiet hours on error
    }
}

function determineOverallStatus(results: ChannelResult[]): string {
    if (results.length === 0) {
        return 'skipped'
    }

    const successCount = results.filter(r => r.success).length
    const skippedCount = results.filter(r => r.skipped).length
    const failCount = results.filter(r => !r.success && !r.skipped).length

    if (successCount === results.length) {
        return 'sent'
    } else if (successCount > 0) {
        // Partial success - at least one channel worked
        return 'sent'
    } else if (skippedCount === results.length) {
        // All channels were skipped due to window policy
        return 'skipped'
    } else if (failCount > 0) {
        return 'failed'
    } else {
        return 'skipped'
    }
}

function sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms))
}
