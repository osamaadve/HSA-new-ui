/**
 * Broadcast Webhook Edge Function
 * 
 * Handles delivery status callbacks from messaging providers.
 * Updates broadcast_recipients status based on delivery confirmations.
 * 
 * Supported webhooks:
 * - WhatsApp: message status updates (sent, delivered, read, failed)
 * - Email: SendGrid/Resend delivery events
 * - Messenger/Instagram: delivery receipts
 * - Telegram: delivery confirmations
 * 
 * This function is called by external providers when message status changes.
 */

import { serve } from 'https://deno.land/std@0.208.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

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

interface DeliveryUpdate {
    channel: 'whatsapp' | 'messenger' | 'instagram' | 'telegram' | 'email'
    message_id: string
    status: 'sent' | 'delivered' | 'read' | 'failed'
    timestamp?: string
    error_code?: string
    error_message?: string
    recipient_id?: string
    tenant_id?: string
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
        const url = new URL(req.url)
        const channel = url.searchParams.get('channel') || 'unknown'
        const tenantId = url.searchParams.get('tenant_id')

        // Parse request body based on channel
        const body = await req.json()

        // Normalize the webhook payload to our standard format
        const updates = normalizeWebhookPayload(channel, body, tenantId)

        if (updates.length === 0) {
            return new Response(
                JSON.stringify({ success: true, message: 'No updates to process' }),
                { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
            )
        }

        // Initialize Supabase client
        const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)

        // Process each update
        let processed = 0
        let errors = 0

        for (const update of updates) {
            try {
                await processDeliveryUpdate(supabase, update)
                processed++
            } catch (err) {
                console.error('[Broadcast Webhook] Error processing update:', err)
                errors++
            }
        }

        return new Response(
            JSON.stringify({
                success: true,
                processed,
                errors,
                total: updates.length,
            }),
            { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )

    } catch (error) {
        console.error('[Broadcast Webhook] Error:', error)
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
// WEBHOOK NORMALIZATION
// =====================================================

function normalizeWebhookPayload(
    channel: string,
    body: unknown,
    tenantId: string | null
): DeliveryUpdate[] {
    const updates: DeliveryUpdate[] = []

    switch (channel) {
        case 'whatsapp':
            updates.push(...normalizeWhatsAppWebhook(body, tenantId))
            break
        case 'email':
        case 'sendgrid':
            updates.push(...normalizeSendGridWebhook(body, tenantId))
            break
        case 'resend':
            updates.push(...normalizeResendWebhook(body, tenantId))
            break
        case 'messenger':
        case 'instagram':
            updates.push(...normalizeMetaWebhook(body, channel as 'messenger' | 'instagram', tenantId))
            break
        case 'telegram':
            updates.push(...normalizeTelegramWebhook(body, tenantId))
            break
        default:
            // Try to parse as generic format
            if (isDeliveryUpdate(body)) {
                updates.push(body as DeliveryUpdate)
            }
    }

    return updates
}

function normalizeWhatsAppWebhook(body: unknown, tenantId: string | null): DeliveryUpdate[] {
    const updates: DeliveryUpdate[] = []
    const data = body as Record<string, unknown>

    // WhatsApp Cloud API format
    const entries = (data.entry as Array<Record<string, unknown>>) || []
    
    for (const entry of entries) {
        const changes = (entry.changes as Array<Record<string, unknown>>) || []
        
        for (const change of changes) {
            const value = change.value as Record<string, unknown>
            const statuses = (value?.statuses as Array<Record<string, unknown>>) || []
            
            for (const status of statuses) {
                const waStatus = status.status as string
                let normalizedStatus: DeliveryUpdate['status'] = 'sent'
                
                switch (waStatus) {
                    case 'sent':
                        normalizedStatus = 'sent'
                        break
                    case 'delivered':
                        normalizedStatus = 'delivered'
                        break
                    case 'read':
                        normalizedStatus = 'read'
                        break
                    case 'failed':
                        normalizedStatus = 'failed'
                        break
                }

                updates.push({
                    channel: 'whatsapp',
                    message_id: status.id as string,
                    status: normalizedStatus,
                    timestamp: status.timestamp as string,
                    recipient_id: status.recipient_id as string,
                    tenant_id: tenantId || undefined,
                    error_code: (status.errors as Array<Record<string, unknown>>)?.[0]?.code as string,
                    error_message: (status.errors as Array<Record<string, unknown>>)?.[0]?.title as string,
                })
            }
        }
    }

    return updates
}

function normalizeSendGridWebhook(body: unknown, tenantId: string | null): DeliveryUpdate[] {
    const updates: DeliveryUpdate[] = []
    const events = Array.isArray(body) ? body : [body]

    for (const event of events) {
        const sgEvent = event as Record<string, unknown>
        let status: DeliveryUpdate['status'] = 'sent'

        switch (sgEvent.event) {
            case 'processed':
            case 'sent':
                status = 'sent'
                break
            case 'delivered':
                status = 'delivered'
                break
            case 'open':
                status = 'read'
                break
            case 'bounce':
            case 'dropped':
            case 'deferred':
                status = 'failed'
                break
            default:
                continue // Skip unknown events
        }

        updates.push({
            channel: 'email',
            message_id: sgEvent.sg_message_id as string || sgEvent['smtp-id'] as string,
            status,
            timestamp: sgEvent.timestamp?.toString(),
            recipient_id: sgEvent.email as string,
            tenant_id: tenantId || undefined,
            error_message: sgEvent.reason as string,
        })
    }

    return updates
}

function normalizeResendWebhook(body: unknown, tenantId: string | null): DeliveryUpdate[] {
    const updates: DeliveryUpdate[] = []
    const data = body as Record<string, unknown>

    let status: DeliveryUpdate['status'] = 'sent'

    switch (data.type) {
        case 'email.sent':
            status = 'sent'
            break
        case 'email.delivered':
            status = 'delivered'
            break
        case 'email.opened':
            status = 'read'
            break
        case 'email.bounced':
        case 'email.complained':
            status = 'failed'
            break
        default:
            return updates // Skip unknown events
    }

    const emailData = data.data as Record<string, unknown>

    updates.push({
        channel: 'email',
        message_id: emailData?.email_id as string || data.id as string,
        status,
        timestamp: data.created_at as string,
        recipient_id: emailData?.to as string,
        tenant_id: tenantId || undefined,
    })

    return updates
}

function normalizeMetaWebhook(
    body: unknown,
    channel: 'messenger' | 'instagram',
    tenantId: string | null
): DeliveryUpdate[] {
    const updates: DeliveryUpdate[] = []
    const data = body as Record<string, unknown>

    // Meta webhook format for delivery receipts
    const entries = (data.entry as Array<Record<string, unknown>>) || []

    for (const entry of entries) {
        const messaging = (entry.messaging as Array<Record<string, unknown>>) || []

        for (const msg of messaging) {
            // Check for delivery receipt
            const delivery = msg.delivery as Record<string, unknown>
            if (delivery) {
                const mids = (delivery.mids as string[]) || []
                for (const mid of mids) {
                    updates.push({
                        channel,
                        message_id: mid,
                        status: 'delivered',
                        timestamp: delivery.watermark?.toString(),
                        recipient_id: (msg.sender as Record<string, unknown>)?.id as string,
                        tenant_id: tenantId || undefined,
                    })
                }
            }

            // Check for read receipt
            const read = msg.read as Record<string, unknown>
            if (read) {
                updates.push({
                    channel,
                    message_id: read.mid as string || 'unknown',
                    status: 'read',
                    timestamp: read.watermark?.toString(),
                    recipient_id: (msg.sender as Record<string, unknown>)?.id as string,
                    tenant_id: tenantId || undefined,
                })
            }
        }
    }

    return updates
}

function normalizeTelegramWebhook(body: unknown, tenantId: string | null): DeliveryUpdate[] {
    // Telegram doesn't have delivery receipts by default
    // This is a placeholder for custom implementations
    return []
}

function isDeliveryUpdate(body: unknown): boolean {
    if (!body || typeof body !== 'object') return false
    const obj = body as Record<string, unknown>
    return 'message_id' in obj && 'status' in obj && 'channel' in obj
}

// =====================================================
// DATABASE UPDATE
// =====================================================

async function processDeliveryUpdate(
    supabase: ReturnType<typeof createClient>,
    update: DeliveryUpdate
): Promise<void> {
    // Find the recipient by message_id
    // We need to search across all tenant schemas if tenant_id not provided
    
    if (update.tenant_id) {
        // Direct update for known tenant
        await updateRecipientByMessageId(supabase, update.tenant_id, update)
    } else {
        // Search across tenants (less efficient but necessary for some webhooks)
        const { data: tenants } = await supabase
            .from('tenants')
            .select('id, schema_name')
            .eq('is_active', true)

        if (!tenants) return

        for (const tenant of tenants) {
            const found = await updateRecipientByMessageId(supabase, tenant.id, update)
            if (found) break
        }
    }
}

async function updateRecipientByMessageId(
    supabase: ReturnType<typeof createClient>,
    tenantId: string,
    update: DeliveryUpdate
): Promise<boolean> {
    // Get tenant schema
    const { data: tenant } = await supabase
        .from('tenants')
        .select('schema_name')
        .eq('id', tenantId)
        .single()

    if (!tenant) return false

    // Find recipient with this message_id in channel_status
    const { data: recipients } = await supabase.rpc('execute_sql', {
        sql: `
            SELECT id, broadcast_id, status, channel_status
            FROM ${tenant.schema_name}.broadcast_recipients
            WHERE channel_status->>'${update.channel}_message_id' = $1
            OR channel_status @> $2::jsonb
            LIMIT 1
        `,
        params: [
            update.message_id,
            JSON.stringify({ [`${update.channel}_message_id`]: update.message_id })
        ]
    })

    if (!recipients?.length) return false

    const recipient = recipients[0]

    // Update the recipient status
    const statusField = update.status === 'delivered' ? 'delivered_at' :
                       update.status === 'read' ? 'read_at' :
                       update.status === 'failed' ? 'failed_at' : null

    const channelStatus = {
        ...(recipient.channel_status || {}),
        [update.channel]: update.status,
    }

    let updateSql = `
        UPDATE ${tenant.schema_name}.broadcast_recipients
        SET 
            channel_status = $1::jsonb,
            status = CASE 
                WHEN $2 = 'failed' AND status != 'delivered' AND status != 'read' THEN 'failed'
                WHEN $2 = 'read' THEN 'read'
                WHEN $2 = 'delivered' AND status != 'read' THEN 'delivered'
                ELSE status
            END
    `

    const params: unknown[] = [JSON.stringify(channelStatus), update.status]
    let paramIndex = 3

    if (statusField && update.timestamp) {
        updateSql += `, ${statusField} = $${paramIndex}`
        params.push(update.timestamp)
        paramIndex++
    }

    if (update.error_message) {
        updateSql += `, error_message = $${paramIndex}`
        params.push(update.error_message)
        paramIndex++
    }

    updateSql += ` WHERE id = $${paramIndex}`
    params.push(recipient.id)

    await supabase.rpc('execute_sql', { sql: updateSql, params })

    // Update broadcast counters
    if (update.status === 'delivered') {
        await supabase.rpc('increment_broadcast_counter', {
            p_tenant_id: tenantId,
            p_broadcast_id: recipient.broadcast_id,
            p_counter: 'delivered_count'
        })
    } else if (update.status === 'read') {
        await supabase.rpc('increment_broadcast_counter', {
            p_tenant_id: tenantId,
            p_broadcast_id: recipient.broadcast_id,
            p_counter: 'read_count'
        })
    }

    return true
}
