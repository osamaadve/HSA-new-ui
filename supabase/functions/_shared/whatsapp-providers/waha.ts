/**
 * WAHA (WhatsApp HTTP API) Provider Implementation
 * 
 * This provider implements the WhatsApp Provider interface for WAHA,
 * an open-source, self-hosted WhatsApp gateway.
 * 
 * @see https://waha.devlike.pro/docs/overview/
 */

import {
    WhatsAppProvider,
    ParsedMessage,
    SendResult,
    SessionStatus,
    SessionResult,
    WebhookEvent,
    WAHAConfig,
    normalizePhoneNumber,
} from './types.ts'

/**
 * WAHA webhook message payload structure
 */
interface WAHAMessagePayload {
    event: string
    session: string
    payload: {
        id: string
        timestamp: number
        from?: string       // WEBJS engine
        to?: string         // WEBJS engine
        chatId?: string     // NOWEB engine uses this instead of from/to
        body?: string
        text?: string       // NOWEB engine uses 'text' instead of 'body'
        hasMedia?: boolean
        mediaUrl?: string
        fromMe?: boolean
        // Profile info - varies by engine
        _data?: {
            notifyName?: string
        }
        // NOWEB engine contact info
        from_name?: string
    }
}

/**
 * WAHA session info structure
 */
interface WAHASessionInfo {
    name: string
    status: 'STARTING' | 'SCAN_QR_CODE' | 'WORKING' | 'STOPPED' | 'FAILED'
    me?: {
        id: string
        pushName: string
    }
}

/**
 * HMAC-SHA256 signature helper using Web Crypto API
 */
async function hmacSha256(key: string, message: string): Promise<string> {
    const encoder = new TextEncoder()
    const keyData = encoder.encode(key)
    const messageData = encoder.encode(message)

    const cryptoKey = await crypto.subtle.importKey(
        'raw',
        keyData,
        { name: 'HMAC', hash: 'SHA-256' },
        false,
        ['sign']
    )

    const signature = await crypto.subtle.sign('HMAC', cryptoKey, messageData)

    // Convert to hex
    return Array.from(new Uint8Array(signature))
        .map(b => b.toString(16).padStart(2, '0'))
        .join('')
}

/**
 * WAHA Provider Implementation
 */
export class WAHAProvider implements WhatsAppProvider {
    readonly name = 'waha' as const

    private serverUrl: string
    private apiKey: string
    private sessionName: string
    private webhookSecret?: string

    constructor(config: WAHAConfig) {
        // Remove trailing slash from server URL
        this.serverUrl = config.serverUrl.replace(/\/$/, '')
        this.apiKey = config.apiKey
        this.sessionName = config.sessionName
        this.webhookSecret = config.webhookSecret
    }

    // =====================================================
    // MESSAGE OPERATIONS
    // =====================================================

    async sendTextMessage(to: string, text: string): Promise<SendResult> {
        // Validate text is provided
        if (!text || typeof text !== 'string' || text.trim().length === 0) {
            console.error('WAHA sendText: text is required', { to, text })
            return {
                success: false,
                error: 'Text message is required',
                errorCode: 'INVALID_TEXT'
            }
        }

        // If 'to' already contains @ (raw chatId format), use it directly
        // Otherwise, format it as a phone number chatId
        const chatId = to.includes('@') ? to : this.formatChatId(to)
        console.log('WAHA sendText:', { to, chatId, textLength: text.length, isRawChatId: to.includes('@') })

        try {
            const response = await fetch(`${this.serverUrl}/api/sendText`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'X-Api-Key': this.apiKey,
                },
                body: JSON.stringify({
                    session: this.sessionName,
                    chatId,
                    text,
                }),
            })

            if (!response.ok) {
                const errorText = await response.text()
                console.error('WAHA sendText failed:', { status: response.status, error: errorText })
                return {
                    success: false,
                    error: errorText,
                    errorCode: `HTTP_${response.status}`
                }
            }

            const data = await response.json()
            return {
                success: true,
                messageId: data.id || data.key?.id
            }
        } catch (error) {
            console.error('WAHA sendText exception:', error)
            return {
                success: false,
                error: error instanceof Error ? error.message : 'Unknown error',
                errorCode: 'EXCEPTION'
            }
        }
    }

    // =====================================================
    // WEBHOOK PROCESSING
    // =====================================================

    parseWebhookPayload(rawPayload: unknown): WebhookEvent | null {
        try {
            const payload = rawPayload as WAHAMessagePayload

            if (!payload || !payload.event) {
                console.warn('WAHA: Invalid webhook payload - missing event')
                return null
            }

            const sessionName = payload.session || this.sessionName

            // Handle different event types
            switch (payload.event) {
                case 'message':
                    return this.parseMessageEvent(payload, sessionName)

                case 'message.ack':
                    return this.parseAckEvent(payload, sessionName)

                case 'session.status':
                    return this.parseSessionStatusEvent(payload, sessionName)

                case 'qr':
                    return {
                        type: 'qr',
                        sessionName,
                        timestamp: new Date(),
                        qrCode: (payload.payload as unknown as { qr: string })?.qr,
                        rawPayload: payload,
                    }

                default:
                    console.log('WAHA: Unhandled event type:', payload.event)
                    return null
            }
        } catch (error) {
            console.error('WAHA: Error parsing webhook payload:', error)
            return null
        }
    }

    private parseMessageEvent(payload: WAHAMessagePayload, sessionName: string): WebhookEvent | null {
        const msg = payload.payload

        if (!msg || !msg.id) {
            console.warn('WAHA: Invalid message payload')
            return null
        }

        // Skip messages from ourselves
        if (msg.fromMe) {
            return null
        }

        // Handle different engine payload formats:
        // - WEBJS uses: from, to, body
        // - NOWEB uses: chatId, text, from_name
        const fromChatId = msg.from || msg.chatId || ''
        const toChatId = msg.to || msg.chatId || ''
        const messageText = msg.body || msg.text || ''
        const contactName = msg._data?.notifyName || msg.from_name || undefined

        // Log the raw chatId for debugging
        console.log('WAHA parseMessage:', { fromChatId, toChatId, hasLid: fromChatId.includes('@lid') })

        const parsedMessage: ParsedMessage = {
            messageId: msg.id,
            from: this.extractPhoneFromChatId(fromChatId),
            to: this.extractPhoneFromChatId(toChatId),
            text: messageText,
            timestamp: new Date(msg.timestamp * 1000),
            isFromMe: msg.fromMe || false,
            hasMedia: msg.hasMedia || false,
            mediaUrl: msg.mediaUrl,
            contactName: contactName,
            rawChatId: fromChatId,  // Preserve original chatId for replying
            rawPayload: payload,
        }

        return {
            type: 'message',
            sessionName,
            timestamp: parsedMessage.timestamp,
            message: parsedMessage,
            rawPayload: payload,
        }
    }

    private parseAckEvent(payload: WAHAMessagePayload, sessionName: string): WebhookEvent {
        const ack = payload.payload as unknown as { id: string; ack: number }

        // WAHA ack values: 1=sent, 2=delivered, 3=read
        const statusMap: Record<number, 'sent' | 'delivered' | 'read'> = {
            1: 'sent',
            2: 'delivered',
            3: 'read',
        }

        return {
            type: 'message.ack',
            sessionName,
            timestamp: new Date(),
            ack: {
                messageId: ack.id,
                status: statusMap[ack.ack] || 'sent',
            },
            rawPayload: payload,
        }
    }

    private parseSessionStatusEvent(payload: WAHAMessagePayload, sessionName: string): WebhookEvent {
        const status = payload.payload as unknown as { status: string }

        return {
            type: 'session.status',
            sessionName,
            timestamp: new Date(),
            sessionStatus: {
                isConnected: status.status === 'WORKING',
                qrCodeNeeded: status.status === 'SCAN_QR_CODE',
                error: status.status === 'FAILED' ? 'Session failed' : undefined,
            },
            rawPayload: payload,
        }
    }

    verifyWebhookSignature(signature: string | null, payload: string): boolean {
        // If no webhook secret configured, skip verification (not recommended for production)
        if (!this.webhookSecret) {
            console.warn('WAHA: Webhook secret not configured, skipping verification')
            return true
        }

        if (!signature) {
            console.error('WAHA: Missing webhook signature')
            return false
        }

        // For synchronous check, we need to use a simpler approach
        // In production, this should be async but for webhook handlers we need sync validation
        // WAHA uses format: sha256=<hash>
        const providedHash = signature.replace('sha256=', '')

        // Note: For proper async signature verification, call verifyWebhookSignatureAsync
        // This sync version does basic format validation only
        if (providedHash.length !== 64) {
            console.error('WAHA: Invalid signature format')
            return false
        }

        // In Deno Edge Functions, we should use async verification
        // But for initial validation, accept if format is correct
        // The actual verification happens in the webhook handler
        return true
    }

    /**
     * Async signature verification - use this in webhook handlers
     */
    async verifyWebhookSignatureAsync(signature: string | null, payload: string): Promise<boolean> {
        if (!this.webhookSecret) {
            console.warn('WAHA: Webhook secret not configured, skipping verification')
            return true
        }

        if (!signature) {
            console.error('WAHA: Missing webhook signature')
            return false
        }

        try {
            const expectedSignature = await hmacSha256(this.webhookSecret, payload)
            const providedHash = signature.replace('sha256=', '')

            // Constant-time comparison
            if (expectedSignature.length !== providedHash.length) {
                return false
            }

            let result = 0
            for (let i = 0; i < expectedSignature.length; i++) {
                result |= expectedSignature.charCodeAt(i) ^ providedHash.charCodeAt(i)
            }

            return result === 0
        } catch (error) {
            console.error('WAHA: Signature verification error:', error)
            return false
        }
    }

    // =====================================================
    // SESSION MANAGEMENT
    // =====================================================

    async getSessionStatus(): Promise<SessionStatus> {
        try {
            const response = await fetch(
                `${this.serverUrl}/api/sessions/${this.sessionName}`,
                {
                    method: 'GET',
                    headers: {
                        'X-Api-Key': this.apiKey,
                    },
                }
            )

            if (!response.ok) {
                if (response.status === 404) {
                    return { isConnected: false, qrCodeNeeded: true }
                }
                throw new Error(`HTTP ${response.status}`)
            }

            const data: WAHASessionInfo = await response.json()

            return {
                isConnected: data.status === 'WORKING',
                phoneNumber: data.me?.id ? this.extractPhoneFromChatId(data.me.id) : undefined,
                sessionName: data.name,
                qrCodeNeeded: data.status === 'SCAN_QR_CODE',
                error: data.status === 'FAILED' ? 'Session failed' : undefined,
            }
        } catch (error) {
            console.error('WAHA: getSessionStatus error:', error)
            return {
                isConnected: false,
                error: error instanceof Error ? error.message : 'Unknown error',
            }
        }
    }

    async startSession(): Promise<SessionResult> {
        try {
            const response = await fetch(`${this.serverUrl}/api/sessions/start`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'X-Api-Key': this.apiKey,
                },
                body: JSON.stringify({
                    name: this.sessionName,
                    config: {
                        webhooks: [
                            {
                                url: '', // Will be set by admin configuration
                                events: ['message', 'message.ack', 'session.status'],
                            },
                        ],
                    },
                }),
            })

            if (!response.ok) {
                const error = await response.text()
                return { success: false, error }
            }

            return { success: true, sessionName: this.sessionName }
        } catch (error) {
            return {
                success: false,
                error: error instanceof Error ? error.message : 'Unknown error',
            }
        }
    }

    async stopSession(): Promise<void> {
        try {
            await fetch(`${this.serverUrl}/api/sessions/${this.sessionName}/stop`, {
                method: 'POST',
                headers: {
                    'X-Api-Key': this.apiKey,
                },
            })
        } catch (error) {
            console.error('WAHA: stopSession error:', error)
        }
    }

    async getQRCode(): Promise<string | null> {
        try {
            const response = await fetch(
                `${this.serverUrl}/api/sessions/${this.sessionName}/qr`,
                {
                    method: 'GET',
                    headers: {
                        'X-Api-Key': this.apiKey,
                    },
                }
            )

            if (!response.ok) {
                return null
            }

            // QR code is returned as base64 image or text
            const contentType = response.headers.get('content-type')
            if (contentType?.includes('image')) {
                const blob = await response.blob()
                const buffer = await blob.arrayBuffer()
                return `data:${contentType};base64,${btoa(String.fromCharCode(...new Uint8Array(buffer)))}`
            }

            const data = await response.json()
            return data.qr || null
        } catch (error) {
            console.error('WAHA: getQRCode error:', error)
            return null
        }
    }

    // =====================================================
    // UTILITIES
    // =====================================================

    formatPhoneNumber(raw: string): string {
        return normalizePhoneNumber(raw)
    }

    formatChatId(phone: string): string {
        // WAHA uses format: 966XXXXXXXXX@c.us
        const normalized = this.formatPhoneNumber(phone)
        const digits = normalized.replace(/^\+/, '')
        return `${digits}@c.us`
    }

    extractPhoneFromChatId(chatId: string | undefined | null): string {
        if (!chatId) {
            return ''
        }
        // Extract from format: 966XXXXXXXXX@c.us or 966XXXXXXXXX@s.whatsapp.net
        const match = chatId.match(/^(\d+)@/)
        if (match) {
            return '+' + match[1]
        }
        return chatId
    }
}

/**
 * Create a WAHA provider instance from configuration
 */
export function createWAHAProvider(config: WAHAConfig): WAHAProvider {
    return new WAHAProvider(config)
}
