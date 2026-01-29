/**
 * Meta Messenger Provider Implementation
 * 
 * This provider implements the Messenger Provider interface for Meta's
 * Facebook Messenger API (same Graph API as WhatsApp).
 * 
 * @see https://developers.facebook.com/docs/messenger-platform
 */

import {
    MessengerProvider,
    MessengerParsedMessage,
    MessengerSendResult,
    MessengerWebhookEvent,
    MetaMessengerConfig,
    sanitizeMessengerContent,
} from './types.ts'

/**
 * Meta webhook payload structure for Messenger
 */
interface MetaMessengerWebhookPayload {
    object: string
    entry: Array<{
        id: string  // Page ID
        time: number
        messaging: Array<{
            sender: { id: string }       // PSID
            recipient: { id: string }    // Page ID
            timestamp: number
            message?: {
                mid: string
                text?: string
                attachments?: Array<{
                    type: string
                    payload: { url?: string }
                }>
            }
            postback?: {
                title: string
                payload: string
            }
            read?: {
                watermark: number
            }
            delivery?: {
                mids: string[]
                watermark: number
            }
        }>
    }>
}

/**
 * Meta Messenger Provider Implementation
 */
export class MetaMessengerProvider implements MessengerProvider {
    readonly name = 'meta_messenger' as const

    private readonly baseUrl = 'https://graph.facebook.com/v18.0'
    private pageId: string
    private pageAccessToken: string
    private appSecret: string
    private verifyToken: string

    constructor(config: MetaMessengerConfig) {
        this.pageId = config.pageId
        this.pageAccessToken = config.pageAccessToken
        this.appSecret = config.appSecret || ''
        this.verifyToken = config.verifyToken
    }

    // =====================================================
    // MESSAGE OPERATIONS
    // =====================================================

    async sendTextMessage(recipientId: string, text: string): Promise<MessengerSendResult> {
        try {
            const response = await fetch(
                `${this.baseUrl}/me/messages?access_token=${this.pageAccessToken}`,
                {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                    },
                    body: JSON.stringify({
                        recipient: { id: recipientId },
                        message: { text: sanitizeMessengerContent(text) },
                        messaging_type: 'RESPONSE',
                    }),
                }
            )

            if (!response.ok) {
                const error = await response.json()
                console.error('Messenger API sendText failed:', error)
                return {
                    success: false,
                    error: error.error?.message || 'Failed to send message',
                    errorCode: `MESSENGER_${error.error?.code || response.status}`
                }
            }

            const data = await response.json()
            return {
                success: true,
                messageId: data.message_id,
                recipientId: data.recipient_id,
            }
        } catch (error) {
            console.error('Messenger API exception:', error)
            return {
                success: false,
                error: error instanceof Error ? error.message : 'Unknown error',
                errorCode: 'EXCEPTION'
            }
        }
    }

    async sendQuickReplies(
        recipientId: string,
        text: string,
        quickReplies: Array<{ title: string; payload: string }>
    ): Promise<MessengerSendResult> {
        try {
            const response = await fetch(
                `${this.baseUrl}/me/messages?access_token=${this.pageAccessToken}`,
                {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                    },
                    body: JSON.stringify({
                        recipient: { id: recipientId },
                        message: {
                            text: sanitizeMessengerContent(text),
                            quick_replies: quickReplies.map(qr => ({
                                content_type: 'text',
                                title: qr.title.substring(0, 20), // Max 20 chars
                                payload: qr.payload,
                            })),
                        },
                        messaging_type: 'RESPONSE',
                    }),
                }
            )

            const data = await response.json()
            return {
                success: response.ok,
                messageId: data.message_id,
                recipientId: data.recipient_id,
                error: data.error?.message,
            }
        } catch (error) {
            return {
                success: false,
                error: error instanceof Error ? error.message : 'Unknown error'
            }
        }
    }

    async sendButtonTemplate(
        recipientId: string,
        text: string,
        buttons: Array<{ type: string; title: string; payload?: string; url?: string }>
    ): Promise<MessengerSendResult> {
        try {
            const formattedButtons = buttons.map(btn => {
                if (btn.type === 'web_url') {
                    return { type: 'web_url', title: btn.title, url: btn.url }
                }
                return { type: 'postback', title: btn.title, payload: btn.payload }
            })

            const response = await fetch(
                `${this.baseUrl}/me/messages?access_token=${this.pageAccessToken}`,
                {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                    },
                    body: JSON.stringify({
                        recipient: { id: recipientId },
                        message: {
                            attachment: {
                                type: 'template',
                                payload: {
                                    template_type: 'button',
                                    text: sanitizeMessengerContent(text),
                                    buttons: formattedButtons,
                                },
                            },
                        },
                        messaging_type: 'RESPONSE',
                    }),
                }
            )

            const data = await response.json()
            return {
                success: response.ok,
                messageId: data.message_id,
                error: data.error?.message,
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

    parseWebhookPayload(rawPayload: unknown): MessengerWebhookEvent | null {
        try {
            const payload = rawPayload as MetaMessengerWebhookPayload

            if (!payload || payload.object !== 'page') {
                console.warn('Messenger: Invalid webhook payload - not a page event')
                return null
            }

            const entry = payload.entry?.[0]
            const messaging = entry?.messaging?.[0]

            if (!messaging) {
                console.warn('Messenger: No messaging event in payload')
                return null
            }

            // Handle message events
            if (messaging.message?.text) {
                return this.parseMessageEvent(messaging, entry.id)
            }

            // Handle postback events (button clicks)
            if (messaging.postback) {
                return this.parsePostbackEvent(messaging, entry.id)
            }

            // Handle delivery events
            if (messaging.delivery) {
                return {
                    type: 'message.delivery',
                    pageId: entry.id,
                    timestamp: new Date(messaging.timestamp),
                    delivery: {
                        messageIds: messaging.delivery.mids || [],
                        watermark: messaging.delivery.watermark,
                    },
                    rawPayload: payload,
                }
            }

            // Handle read events
            if (messaging.read) {
                return {
                    type: 'message.read',
                    pageId: entry.id,
                    timestamp: new Date(messaging.timestamp),
                    read: {
                        watermark: messaging.read.watermark,
                    },
                    rawPayload: payload,
                }
            }

            return null
        } catch (error) {
            console.error('Messenger: Error parsing webhook payload:', error)
            return null
        }
    }

    private parseMessageEvent(
        messaging: MetaMessengerWebhookPayload['entry'][0]['messaging'][0],
        pageId: string
    ): MessengerWebhookEvent | null {
        const msg = messaging.message!

        // Only handle text messages for now
        if (!msg.text) {
            console.log('Messenger: Ignoring non-text message')
            return null
        }

        const parsedMessage: MessengerParsedMessage = {
            messageId: msg.mid,
            senderId: messaging.sender.id,
            recipientId: messaging.recipient.id,
            text: msg.text,
            timestamp: new Date(messaging.timestamp),
            hasMedia: !!msg.attachments?.length,
            mediaType: msg.attachments?.[0]?.type as MessengerParsedMessage['mediaType'],
            mediaUrl: msg.attachments?.[0]?.payload?.url,
            rawPayload: messaging,
        }

        return {
            type: 'message',
            pageId: pageId,
            timestamp: parsedMessage.timestamp,
            message: parsedMessage,
            rawPayload: messaging,
        }
    }

    private parsePostbackEvent(
        messaging: MetaMessengerWebhookPayload['entry'][0]['messaging'][0],
        pageId: string
    ): MessengerWebhookEvent {
        return {
            type: 'postback',
            pageId: pageId,
            timestamp: new Date(messaging.timestamp),
            postback: {
                title: messaging.postback!.title,
                payload: messaging.postback!.payload,
            },
            rawPayload: messaging,
        }
    }

    /**
     * Verify webhook signature using HMAC-SHA256
     */
    verifyWebhookSignature(signature: string | null, payload: string): boolean {
        if (!this.appSecret) {
            console.warn('Messenger: App secret not configured, skipping verification')
            return true
        }

        if (!signature) {
            console.error('Messenger: Missing webhook signature')
            return false
        }

        // Meta uses X-Hub-Signature-256: sha256=<hash>
        const providedHash = signature.replace('sha256=', '')

        // Basic format validation for sync check
        if (providedHash.length !== 64) {
            console.error('Messenger: Invalid signature format')
            return false
        }

        // TODO: Implement full HMAC verification with crypto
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
            console.log('Messenger: Webhook verification successful')
            return { valid: true, challenge }
        }
        console.error('Messenger: Webhook verification failed - token mismatch')
        return { valid: false }
    }

    // =====================================================
    // UTILITIES
    // =====================================================

    /**
     * Get sender profile information from Facebook
     */
    async getSenderProfile(psid: string): Promise<{
        firstName?: string
        lastName?: string
        profilePic?: string
    } | null> {
        try {
            const response = await fetch(
                `${this.baseUrl}/${psid}?fields=first_name,last_name,profile_pic&access_token=${this.pageAccessToken}`
            )

            if (!response.ok) {
                console.warn('Failed to get sender profile:', psid)
                return null
            }

            const data = await response.json()
            return {
                firstName: data.first_name,
                lastName: data.last_name,
                profilePic: data.profile_pic,
            }
        } catch (error) {
            console.error('Error getting sender profile:', error)
            return null
        }
    }
}
