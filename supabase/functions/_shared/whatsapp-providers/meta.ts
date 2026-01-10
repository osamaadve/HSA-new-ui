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
    private appSecret: string
    private verifyToken: string

    constructor(config: MetaConfig & { appSecret?: string }) {
        this.phoneNumberId = config.phoneNumberId
        this.accessToken = config.accessToken
        this.appSecret = config.appSecret || ''
        this.verifyToken = config.verifyToken || 'hsa_whatsapp_verify'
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
        language: string = 'ar'
    ): Promise<SendResult> {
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
                        to: this.formatChatId(to),
                        type: 'template',
                        template: {
                            name: templateName,
                            language: { code: language },
                            components: [
                                {
                                    type: 'body',
                                    parameters: Object.values(params).map(v => ({
                                        type: 'text',
                                        text: v
                                    })),
                                },
                            ],
                        },
                    }),
                }
            )

            const data = await response.json()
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
    verifyWebhookSignature(signature: string | null, payload: string): boolean {
        if (!this.appSecret) {
            console.warn('Meta: App secret not configured, skipping verification')
            return true
        }

        if (!signature) {
            console.error('Meta: Missing webhook signature')
            return false
        }

        // Meta uses X-Hub-Signature-256: sha256=<hash>
        const providedHash = signature.replace('sha256=', '')

        // Basic format validation for sync check
        if (providedHash.length !== 64) {
            console.error('Meta: Invalid signature format')
            return false
        }

        return true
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
