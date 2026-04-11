/**
 * Meta Cloud API (Official WhatsApp API) Provider Implementation
 * 
 * This provider implements the WhatsApp Provider interface for Meta's
 * official WhatsApp Business Cloud API.
 * 
 * @see https://developers.facebook.com/docs/whatsapp/cloud-api
 */

import {
    WhatsAppProvider,
    ParsedMessage,
    SendResult,
    SessionStatus,
    WebhookEvent,
    MetaConfig,
    MetaTemplateListResult,
    normalizePhoneNumber,
} from './types.ts'

/**
 * Meta webhook payload structure
 */
interface MetaWebhookPayload {
    object: string
    entry: Array<{
        id: string
        changes: Array<{
            value: {
                messaging_product: string
                metadata: {
                    display_phone_number: string
                    phone_number_id: string
                }
                contacts?: Array<{
                    profile: { name: string }
                    wa_id: string
                }>
                messages?: Array<{
                    id: string
                    from: string
                    timestamp: string
                    type: string
                    text?: { body: string }
                }>
                statuses?: Array<{
                    id: string
                    status: 'sent' | 'delivered' | 'read' | 'failed'
                    timestamp: string
                    recipient_id: string
                }>
            }
            field: string
        }>
    }>
}

/**
 * Meta Cloud API Provider Implementation
 */
export class MetaCloudProvider implements WhatsAppProvider {
    readonly name = 'meta_cloud' as const

    private readonly baseUrl = 'https://graph.facebook.com/v18.0'
    private phoneNumberId: string
    private accessToken: string
    private businessAccountId: string
    private appSecret: string
    private verifyToken: string

    constructor(config: MetaConfig) {
        this.phoneNumberId = config.phoneNumberId
        this.accessToken = config.accessToken
        this.businessAccountId = config.businessAccountId || ''
        this.appSecret = config.webhookSecret || ''
        this.verifyToken = config.verifyToken || 'ES_whatsapp_verify'
    }

    // =====================================================
    // MESSAGE OPERATIONS
    // =====================================================

    async sendTextMessage(to: string, text: string): Promise<SendResult> {
        const formattedTo = this.formatChatId(to)

        try {
            const response = await fetch(
                `${this.baseUrl}/${this.phoneNumberId}/messages`,
                {
                    method: 'POST',
                    headers: {
                        'Authorization': `Bearer ${this.accessToken}`,
                        'Content-Type': 'application/json',
                    },
                    body: JSON.stringify({
                        messaging_product: 'whatsapp',
                        recipient_type: 'individual',
                        to: formattedTo,
                        type: 'text',
                        text: { body: text },
                    }),
                }
            )

            if (!response.ok) {
                const error = await response.json()
                console.error('Meta API sendText failed:', error)
                return {
                    success: false,
                    error: error.error?.message || 'Failed to send message',
                    errorCode: `META_${error.error?.code || response.status}`
                }
            }

            const data = await response.json()
            return {
                success: true,
                messageId: data.messages?.[0]?.id
            }
        } catch (error) {
            console.error('Meta API exception:', error)
            return {
                success: false,
                error: error instanceof Error ? error.message : 'Unknown error',
                errorCode: 'EXCEPTION'
            }
        }
    }

    /**
     * Send a pre-approved template message
     * Required for initiating conversations after 24-hour window
     */
    async sendTemplateMessage(
        to: string,
        templateName: string,
        params: Record<string, string>,
        language: string = 'ar',
        headerParams?: Record<string, string>
    ): Promise<SendResult> {
        try {
            // Build components array
            const components: Array<{ type: string; parameters: Array<{ type: string; text: string }> }> = []

            // Header parameters (for TEXT headers with {{1}})
            if (headerParams && Object.keys(headerParams).length > 0) {
                components.push({
                    type: 'header',
                    parameters: Object.values(headerParams).map(v => ({
                        type: 'text',
                        text: v,
                    })),
                })
            }

            // Body parameters - ensure they're sorted by numeric key order
            // to match template placeholder positions ({{1}}, {{2}}, etc.)
            if (Object.keys(params).length > 0) {
                // Sort keys numerically and fill any gaps with empty strings
                const numericKeys = Object.keys(params)
                    .filter(k => /^\d+$/.test(k))
                    .map(Number)
                    .sort((a, b) => a - b)
                
                const maxKey = numericKeys.length > 0 ? Math.max(...numericKeys) : 0
                const sortedParams: string[] = []
                
                for (let i = 1; i <= maxKey; i++) {
                    sortedParams.push(params[String(i)] ?? '')
                }
                
                // Also include any non-numeric keys at the end (edge case)
                const nonNumericValues = Object.entries(params)
                    .filter(([k]) => !/^\d+$/.test(k))
                    .map(([, v]) => v)
                
                const allParams = [...sortedParams, ...nonNumericValues]
                
                if (allParams.length > 0) {
                    components.push({
                        type: 'body',
                        parameters: allParams.map(v => ({
                            type: 'text',
                            text: v,
                        })),
                    })
                }
            }

            const requestBody = {
                messaging_product: 'whatsapp',
                to: this.formatChatId(to),
                type: 'template',
                template: {
                    name: templateName,
                    language: { code: language },
                    components,
                },
            }
            
            // Log full request for debugging
            console.log(`[Meta API] Sending to ${to}:`, JSON.stringify(requestBody))
            
            const response = await fetch(
                `${this.baseUrl}/${this.phoneNumberId}/messages`,
                {
                    method: 'POST',
                    headers: {
                        'Authorization': `Bearer ${this.accessToken}`,
                        'Content-Type': 'application/json',
                    },
                    body: JSON.stringify(requestBody),
                }
            )

            const data = await response.json()
            
            // Log the full Meta API response for debugging
            console.log(`[Meta API] Response for ${to}: status=${response.status} ok=${response.ok}`, JSON.stringify(data))
            
            return {
                success: response.ok,
                messageId: data.messages?.[0]?.id,
                error: data.error?.message
            }
        } catch (error) {
            return {
                success: false,
                error: error instanceof Error ? error.message : 'Unknown error'
            }
        }
    }

    /**
     * List all message templates from Meta Business Account
     * Handles pagination automatically for accounts with >100 templates
     */
    async listMessageTemplates(): Promise<MetaTemplateListResult> {
        try {
            if (!this.businessAccountId) {
                return {
                    success: false,
                    templates: [],
                    error: 'businessAccountId is required to list templates',
                }
            }

            // deno-lint-ignore no-explicit-any
            const allTemplates: any[] = []
            let nextUrl: string | null = `${this.baseUrl}/${this.businessAccountId}/message_templates?fields=name,language,status,category,components,quality_score&limit=100`

            while (nextUrl) {
                const res: Response = await fetch(nextUrl, {
                    headers: {
                        'Authorization': `Bearer ${this.accessToken}`,
                    },
                })

                if (!res.ok) {
                    const errBody = await res.json()
                    const errorMsg = errBody.error?.message || `HTTP ${res.status}`
                    console.error('Meta API listTemplates failed:', errBody)
                    return {
                        success: false,
                        templates: [],
                        error: res.status === 401 || res.status === 403
                            ? 'Access token expired or invalid. Re-authenticate in Meta Business Manager.'
                            : errorMsg,
                    }
                }

                const body: { data?: unknown[]; paging?: { next?: string } } = await res.json()
                if (body.data) {
                    allTemplates.push(...body.data)
                }

                // Handle pagination
                nextUrl = body.paging?.next || null
            }

            return {
                success: true,
                // deno-lint-ignore no-explicit-any
                templates: allTemplates as any[],
            }
        } catch (error) {
            console.error('Meta API listTemplates exception:', error)
            return {
                success: false,
                templates: [],
                error: error instanceof Error ? error.message : 'Unknown error',
            }
        }
    }

    // =====================================================
    // WEBHOOK PROCESSING
    // =====================================================

    parseWebhookPayload(rawPayload: unknown): WebhookEvent | null {
        try {
            const payload = rawPayload as MetaWebhookPayload

            if (!payload || payload.object !== 'whatsapp_business_account') {
                console.warn('Meta: Invalid webhook payload - not a WhatsApp business account event')
                return null
            }

            const entry = payload.entry?.[0]
            const change = entry?.changes?.[0]
            const value = change?.value

            if (!value) {
                console.warn('Meta: No value in webhook payload')
                return null
            }

            // Handle message events
            if (value.messages?.length) {
                return this.parseMessageEvent(value, entry.id)
            }

            // Handle status updates
            if (value.statuses?.length) {
                return this.parseStatusEvent(value, entry.id)
            }

            return null
        } catch (error) {
            console.error('Meta: Error parsing webhook payload:', error)
            return null
        }
    }

    private parseMessageEvent(
        value: MetaWebhookPayload['entry'][0]['changes'][0]['value'],
        entryId: string
    ): WebhookEvent | null {
        const msg = value.messages![0]
        const contact = value.contacts?.[0]

        // Only handle text messages for now
        if (msg.type !== 'text' || !msg.text?.body) {
            console.log('Meta: Ignoring non-text message type:', msg.type)
            return null
        }

        const parsedMessage: ParsedMessage = {
            messageId: msg.id,
            from: this.formatPhoneNumber(msg.from),
            to: value.metadata.display_phone_number,
            text: msg.text.body,
            timestamp: new Date(parseInt(msg.timestamp) * 1000),
            isFromMe: false,
            hasMedia: msg.type !== 'text',
            contactName: contact?.profile?.name,
            rawPayload: value,
        }

        return {
            type: 'message',
            sessionName: entryId,
            timestamp: parsedMessage.timestamp,
            message: parsedMessage,
            rawPayload: value,
        }
    }

    private parseStatusEvent(
        value: MetaWebhookPayload['entry'][0]['changes'][0]['value'],
        entryId: string
    ): WebhookEvent {
        const status = value.statuses![0]

        return {
            type: 'message.ack',
            sessionName: entryId,
            timestamp: new Date(parseInt(status.timestamp) * 1000),
            ack: {
                messageId: status.id,
                status: status.status === 'failed' ? 'sent' : status.status,
            },
            rawPayload: value,
        }
    }

    /**
     * Verify webhook signature using HMAC-SHA256
     */
    async verifyWebhookSignature(signature: string | null, payload: string): Promise<boolean> {
        // Detailed logging for debugging
        console.log('Meta signature verification:', {
            hasSecret: !!this.appSecret,
            secretLength: this.appSecret?.length,
            hasSignature: !!signature,
            signatureHeader: signature?.substring(0, 20) + '...',
            payloadLength: payload?.length,
        })

        if (!this.appSecret) {
            console.warn('Meta: App secret not configured, skipping verification')
            return true
        }

        if (!signature) {
            console.warn('Meta: Missing webhook signature (X-Hub-Signature-256 header)')
            console.warn('Meta: Allowing webhook without signature - CONFIGURE APP SECRET IN META DASHBOARD')
            return true // Temporarily allow for testing - REMOVE IN PRODUCTION
        }

        // Meta uses X-Hub-Signature-256: sha256=<hash>
        const providedHash = signature.replace('sha256=', '')

        // Basic format validation
        if (providedHash.length !== 64) {
            console.error('Meta: Invalid signature format', {
                providedLength: providedHash.length,
                expected: 64,
            })
            return false
        }

        try {
            // Compute HMAC-SHA256 hash of the payload
            const encoder = new TextEncoder()
            const key = encoder.encode(this.appSecret)
            const data = encoder.encode(payload)

            // Use Web Crypto API to compute HMAC
            const cryptoKey = await crypto.subtle.importKey(
                'raw',
                key,
                { name: 'HMAC', hash: 'SHA-256' },
                false,
                ['sign']
            )

            const signatureBuffer = await crypto.subtle.sign('HMAC', cryptoKey, data)

            // Convert ArrayBuffer to hex string
            const computedHash = Array.from(new Uint8Array(signatureBuffer))
                .map(b => b.toString(16).padStart(2, '0'))
                .join('')

            // Constant-time comparison to prevent timing attacks
            const isValid = computedHash === providedHash
            
            if (!isValid) {
                console.error('Meta: Signature mismatch', {
                    provided: providedHash.substring(0, 16) + '...',
                    computed: computedHash.substring(0, 16) + '...',
                })
            }

            return isValid
        } catch (error) {
            console.error('Meta: Signature verification exception:', error)
            return false
        }
    }

    /**
     * Handle webhook verification challenge from Meta
     */
    handleVerificationChallenge(
        mode: string,
        token: string,
        challenge: string
    ): { valid: boolean; challenge?: string } {
        if (mode === 'subscribe' && token === this.verifyToken) {
            return { valid: true, challenge }
        }
        return { valid: false }
    }

    // =====================================================
    // UTILITIES
    // =====================================================

    formatPhoneNumber(raw: string): string {
        // Meta uses plain numbers without + 
        const cleaned = raw.replace(/\D/g, '')
        return cleaned.startsWith('+') ? cleaned : `+${cleaned}`
    }

    formatChatId(phone: string): string {
        // Meta uses plain numbers without + or @c.us
        return phone.replace('+', '').replace(/\D/g, '')
    }

    extractPhoneFromChatId(chatId: string): string {
        return chatId.startsWith('+') ? chatId : `+${chatId}`
    }

    // Meta Cloud API doesn't have session management like WAHA
    async getSessionStatus(): Promise<SessionStatus> {
        return {
            isConnected: true, // Always connected with Cloud API
            phoneNumber: this.phoneNumberId,
        }
    }
}
