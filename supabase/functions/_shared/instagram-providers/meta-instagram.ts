/**
 * Meta Instagram Provider Implementation
 * 
 * This provider implements the Instagram Provider interface for Meta's
 * Instagram Graph API.
 * 
 * Key differences from Messenger:
 * - Uses IGSID (Instagram-Scoped ID) instead of PSID
 * - Webhook uses entry[].changes[] instead of entry[].messaging[]
 * - Supports story mentions and replies
 * - Supports private replies to comments
 * - Rate limits: 100/sec for text, 10/sec for media
 * 
 * @see https://developers.facebook.com/docs/instagram-platform/instagram-api-with-instagram-login/messaging-api
 */

import {
    InstagramProvider,
    InstagramParsedMessage,
    InstagramSendResult,
    InstagramWebhookEvent,
    InstagramComment,
    MetaInstagramConfig,
    sanitizeInstagramContent,
    INSTAGRAM_RATE_LIMITS,
} from './types.ts'

/**
 * Meta webhook payload structure for Instagram
 * Note: Uses entry[].changes[] NOT entry[].messaging[]
 */
interface MetaInstagramWebhookPayload {
    object: string  // 'instagram'
    entry: Array<{
        id: string  // Instagram Business Account ID
        time: number
        changes: Array<{
            field: string  // 'messages', 'comments', etc.
            value: {
                // Message webhook
                sender?: { id: string }
                recipient?: { id: string }
                timestamp?: number
                message?: {
                    mid: string
                    text?: string
                    is_echo?: boolean
                    attachments?: Array<{
                        type: string
                        payload?: { 
                            url?: string
                            sticker_id?: number
                        }
                    }>
                    referral?: {
                        source: string
                        type: string
                        ref?: string
                    }
                    reply_to?: {
                        mid: string
                    }
                    reactions?: {
                        mid: string
                        reaction: string
                    }
                }
                // Story mention/reply
                story?: {
                    id: string
                    url?: string
                }
                // Comment webhook (for private replies)
                id?: string  // Comment ID when field='comments'
                text?: string
                media_id?: string
                from?: {
                    id: string
                    username?: string
                }
                // Delivery/Read receipts
                read?: {
                    watermark: number
                }
                delivery?: {
                    mids: string[]
                    watermark: number
                }
                // Postback
                postback?: {
                    title: string
                    payload: string
                }
            }
        }>
    }>
}

/**
 * Meta Instagram Provider Implementation
 */
export class MetaInstagramProvider implements InstagramProvider {
    readonly name = 'meta_instagram' as const

    private readonly baseUrl = 'https://graph.facebook.com/v18.0'
    private instagramBusinessAccountId: string
    private facebookPageId: string | undefined
    private pageAccessToken: string
    private appSecret: string
    private verifyToken: string

    constructor(config: MetaInstagramConfig) {
        this.instagramBusinessAccountId = config.instagramBusinessAccountId
        this.facebookPageId = config.facebookPageId
        this.pageAccessToken = config.pageAccessToken
        this.appSecret = config.appSecret || ''
        this.verifyToken = config.verifyToken
    }

    /**
     * The ID used for Graph API /messages calls.
     * Uses facebookPageId if set (required for Page Access Token),
     * otherwise falls back to instagramBusinessAccountId.
     */
    private get apiAccountId(): string {
        return this.facebookPageId || this.instagramBusinessAccountId
    }

    // =====================================================
    // MESSAGE OPERATIONS
    // =====================================================

    /**
     * Send a text message
     * Rate limit: 100 calls/second
     */
    async sendTextMessage(
        recipientId: string, 
        text: string,
        options?: { humanAgentTag?: boolean }
    ): Promise<InstagramSendResult> {
        try {
            // Build request body
            const body: Record<string, unknown> = {
                recipient: { id: recipientId },
                message: { text: sanitizeInstagramContent(text) },
            }

            // Add human_agent tag for extended 7-day window
            if (options?.humanAgentTag) {
                body.messaging_type = 'MESSAGE_TAG'
                body.tag = 'human_agent'
            }

            const response = await fetch(
                `${this.baseUrl}/${this.apiAccountId}/messages?access_token=${this.pageAccessToken}`,
                {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                    },
                    body: JSON.stringify(body),
                }
            )

            if (!response.ok) {
                const error = await response.json()
                console.error('[Instagram] sendTextMessage failed:', error)
                return {
                    success: false,
                    error: error.error?.message || 'Failed to send message',
                    errorCode: `INSTAGRAM_${error.error?.code || response.status}`
                }
            }

            const data = await response.json()
            return {
                success: true,
                messageId: data.message_id,
                recipientId: data.recipient_id,
            }
        } catch (error) {
            console.error('[Instagram] sendTextMessage exception:', error)
            return {
                success: false,
                error: error instanceof Error ? error.message : 'Unknown error',
                errorCode: 'EXCEPTION'
            }
        }
    }

    /**
     * Send a message with quick reply buttons
     * Max 13 quick replies
     */
    async sendQuickReplies(
        recipientId: string,
        text: string,
        quickReplies: Array<{ title: string; payload: string }>
    ): Promise<InstagramSendResult> {
        try {
            // Limit to max 13 quick replies
            const limitedReplies = quickReplies.slice(0, INSTAGRAM_RATE_LIMITS.MAX_QUICK_REPLIES)

            const response = await fetch(
                `${this.baseUrl}/${this.apiAccountId}/messages?access_token=${this.pageAccessToken}`,
                {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                    },
                    body: JSON.stringify({
                        recipient: { id: recipientId },
                        message: {
                            text: sanitizeInstagramContent(text),
                            quick_replies: limitedReplies.map(qr => ({
                                content_type: 'text',
                                title: qr.title.substring(0, 20), // Max 20 chars
                                payload: qr.payload,
                            })),
                        },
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
            console.error('[Instagram] sendQuickReplies exception:', error)
            return {
                success: false,
                error: error instanceof Error ? error.message : 'Unknown error'
            }
        }
    }

    /**
     * Send a generic template (carousel)
     * Max 10 elements
     */
    async sendGenericTemplate(
        recipientId: string,
        elements: Array<{
            title: string
            subtitle?: string
            imageUrl?: string
            buttons?: Array<{ type: string; title: string; payload?: string; url?: string }>
        }>
    ): Promise<InstagramSendResult> {
        try {
            // Limit to max 10 elements
            const limitedElements = elements.slice(0, INSTAGRAM_RATE_LIMITS.MAX_GENERIC_ELEMENTS)

            const formattedElements = limitedElements.map(el => {
                const element: Record<string, unknown> = {
                    title: el.title.substring(0, 80),
                    subtitle: el.subtitle?.substring(0, 80),
                }
                if (el.imageUrl) {
                    element.image_url = el.imageUrl
                }
                if (el.buttons && el.buttons.length > 0) {
                    element.buttons = el.buttons.slice(0, 3).map(btn => {
                        if (btn.type === 'web_url') {
                            return { type: 'web_url', title: btn.title, url: btn.url }
                        }
                        return { type: 'postback', title: btn.title, payload: btn.payload }
                    })
                }
                return element
            })

            const response = await fetch(
                `${this.baseUrl}/${this.apiAccountId}/messages?access_token=${this.pageAccessToken}`,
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
                                    template_type: 'generic',
                                    elements: formattedElements,
                                },
                            },
                        },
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
            console.error('[Instagram] sendGenericTemplate exception:', error)
            return {
                success: false,
                error: error instanceof Error ? error.message : 'Unknown error'
            }
        }
    }

    /**
     * Send a media attachment (image/video)
     * Rate limit: 10 calls/second
     */
    async sendMedia(
        recipientId: string,
        mediaUrl: string,
        mediaType: 'image' | 'video' | 'audio'
    ): Promise<InstagramSendResult> {
        try {
            const response = await fetch(
                `${this.baseUrl}/${this.apiAccountId}/messages?access_token=${this.pageAccessToken}`,
                {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                    },
                    body: JSON.stringify({
                        recipient: { id: recipientId },
                        message: {
                            attachment: {
                                type: mediaType,
                                payload: {
                                    url: mediaUrl,
                                    is_reusable: true,
                                },
                            },
                        },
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
            console.error('[Instagram] sendMedia exception:', error)
            return {
                success: false,
                error: error instanceof Error ? error.message : 'Unknown error'
            }
        }
    }

    /**
     * Send a private reply to a comment (one message per comment)
     * Rate limit: 750/hour for posts/reels
     * Time limit: 7 days from comment creation
     */
    async sendPrivateReply(
        commentId: string,
        text: string
    ): Promise<InstagramSendResult> {
        try {
            const sanitizedMessage = sanitizeInstagramContent(text)

            const response = await fetch(
                `${this.baseUrl}/${this.apiAccountId}/messages?access_token=${this.pageAccessToken}`,
                {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        recipient: { comment_id: commentId },
                        message: { text: sanitizedMessage },
                    }),
                }
            )

            if (!response.ok) {
                const error = await response.json()
                console.error('[Instagram] sendPrivateReply failed:', error)
                
                // Handle specific error codes
                const errorCode = error.error?.code
                if (errorCode === 10) {
                    return { success: false, error: 'Private reply already sent to this comment', errorCode: 'ALREADY_REPLIED' }
                }
                if (errorCode === 200) {
                    return { success: false, error: 'Comment is older than 7 days', errorCode: 'EXPIRED' }
                }
                
                return { 
                    success: false, 
                    error: error.error?.message || `HTTP ${response.status}`,
                    errorCode: `INSTAGRAM_${errorCode || response.status}`
                }
            }

            const data = await response.json()
            console.log('[Instagram] Private reply sent to comment:', commentId)
            return { success: true, messageId: data.message_id, recipientId: data.recipient_id }
        } catch (error) {
            console.error('[Instagram] sendPrivateReply exception:', error)
            return { success: false, error: error instanceof Error ? error.message : 'Failed' }
        }
    }

    /**
     * Send an action to the user (typing indicator, mark as read)
     */
    async sendAction(
        recipientId: string,
        action: 'typing_on' | 'typing_off' | 'mark_seen'
    ): Promise<void> {
        try {
            const response = await fetch(
                `${this.baseUrl}/${this.apiAccountId}/messages?access_token=${this.pageAccessToken}`,
                {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                    },
                    body: JSON.stringify({
                        recipient: { id: recipientId },
                        sender_action: action,
                    }),
                }
            )

            if (!response.ok) {
                const error = await response.json()
                console.warn('[Instagram] Failed to send action:', action, error.error?.message)
            }
        } catch (error) {
            // Don't throw - typing indicators are non-critical
            console.warn('[Instagram] Exception sending action:', action, error)
        }
    }

    // =====================================================
    // WEBHOOK PROCESSING
    // =====================================================

    /**
     * Parse incoming webhook payload into unified format
     * Instagram uses entry[].changes[] instead of entry[].messaging[]
     */
    parseWebhookPayload(rawPayload: unknown): InstagramWebhookEvent | null {
        try {
            const payload = rawPayload as MetaInstagramWebhookPayload

            // Validate basic structure
            if (payload?.object !== 'instagram') {
                console.warn('[Instagram] Invalid webhook object:', payload?.object)
                return null
            }

            if (!payload.entry?.length) {
                console.warn('[Instagram] No entry in webhook')
                return null
            }

            // Process first entry and first change
            const entry = payload.entry[0]
            if (!entry.changes?.length) {
                console.warn('[Instagram] No changes in webhook entry')
                return null
            }

            const change = entry.changes[0]
            const value = change.value

            // Determine event type based on field and content
            let eventType = this.determineEventType(change.field, value)

            // Build the event object
            const event: InstagramWebhookEvent = {
                type: eventType,
                instagramBusinessAccountId: entry.id,
                timestamp: new Date(entry.time * 1000),
                rawPayload: rawPayload,
            }

            // Parse based on event type
            if (eventType === 'message' || eventType === 'message.media') {
                event.message = this.parseMessage(value)
            } else if (eventType === 'story_mention' || eventType === 'story_reply') {
                event.message = this.parseStoryEvent(value)
            } else if (eventType === 'comment' || eventType === 'live_comment') {
                event.comment = this.parseComment(value, eventType === 'live_comment')
            } else if (eventType === 'message.delivery') {
                event.delivery = {
                    messageIds: value.delivery?.mids || [],
                    watermark: value.delivery?.watermark || 0,
                }
            } else if (eventType === 'message.read') {
                event.read = {
                    watermark: value.read?.watermark || 0,
                }
            } else if (eventType === 'messaging_postback' && value.postback) {
                event.postback = {
                    title: value.postback.title,
                    payload: value.postback.payload,
                }
            }

            return event
        } catch (error) {
            console.error('[Instagram] Error parsing webhook:', error)
            return null
        }
    }

    /**
     * Determine the event type from webhook field and value
     */
    private determineEventType(field: string, value: Record<string, unknown>): InstagramWebhookEvent['type'] {
        // Comment webhooks
        if (field === 'comments') {
            return 'comment'
        }
        if (field === 'live_comments') {
            return 'live_comment'
        }

        // Message webhooks
        if (field === 'messages') {
            const message = value.message as Record<string, unknown> | undefined
            
            // Story mention or reply
            if (value.story) {
                // Check if it's a story mention (user tagged business in their story)
                // vs story reply (user replied to business's story)
                // Story mentions have is_echo=false typically
                return message?.is_echo ? 'story_reply' : 'story_mention'
            }

            // Delivery/Read receipts
            if (value.delivery) return 'message.delivery'
            if (value.read) return 'message.read'

            // Postback
            if (value.postback) return 'messaging_postback'

            // Media message
            if (message?.attachments) return 'message.media'

            // Reaction
            if (message?.reactions) return 'message.reaction'

            // Default to text message
            return 'message'
        }

        // Referral
        if (field === 'messaging_referrals') {
            return 'messaging_referral'
        }

        // Default
        return 'message'
    }

    /**
     * Parse a message event into InstagramParsedMessage
     */
    private parseMessage(value: Record<string, unknown>): InstagramParsedMessage {
        const message = value.message as Record<string, unknown> || {}
        const sender = value.sender as { id: string } || { id: '' }
        const recipient = value.recipient as { id: string } || { id: '' }
        const attachments = message.attachments as Array<{ type: string; payload?: { url?: string } }> | undefined

        let mediaType: InstagramParsedMessage['mediaType']
        let mediaUrl: string | undefined
        let hasMedia = false

        if (attachments?.length) {
            hasMedia = true
            const attachment = attachments[0]
            mediaUrl = attachment.payload?.url
            
            switch (attachment.type) {
                case 'image':
                    mediaType = 'image'
                    break
                case 'video':
                    mediaType = 'video'
                    break
                case 'audio':
                    mediaType = 'audio'
                    break
                case 'file':
                    mediaType = 'file'
                    break
                case 'share':
                    mediaType = 'share'
                    break
                default:
                    mediaType = 'file'
            }
        }

        // Handle reactions
        const reactions = message.reactions as { mid: string; reaction: string } | undefined
        const isReaction = !!reactions

        // Handle reply_to
        const replyTo = message.reply_to as { mid: string } | undefined

        return {
            messageId: message.mid as string || '',
            senderId: sender.id,
            recipientId: recipient.id,
            text: (message.text as string) || '',
            timestamp: new Date((value.timestamp as number) || Date.now()),
            hasMedia,
            mediaType,
            mediaUrl,
            isReaction,
            reaction: reactions?.reaction,
            replyToMessageId: replyTo?.mid,
            rawPayload: value,
        }
    }

    /**
     * Parse a story mention/reply event
     */
    private parseStoryEvent(value: Record<string, unknown>): InstagramParsedMessage {
        const message = value.message as Record<string, unknown> || {}
        const sender = value.sender as { id: string } || { id: '' }
        const recipient = value.recipient as { id: string } || { id: '' }
        const story = value.story as { id: string; url?: string } | undefined

        return {
            messageId: message.mid as string || '',
            senderId: sender.id,
            recipientId: recipient.id,
            text: (message.text as string) || '',
            timestamp: new Date((value.timestamp as number) || Date.now()),
            hasMedia: true,
            mediaType: 'story_mention',
            isStoryMention: true,
            isStoryReply: !!message.text,
            storyId: story?.id,
            storyUrl: story?.url,
            rawPayload: value,
        }
    }

    /**
     * Parse a comment event for private replies
     */
    private parseComment(value: Record<string, unknown>, isLive: boolean): InstagramComment {
        const from = value.from as { id: string; username?: string } || { id: '' }

        return {
            commentId: value.id as string || '',
            mediaId: value.media_id as string || '',
            text: value.text as string || '',
            from: {
                id: from.id,
                username: from.username,
            },
            timestamp: new Date(),
            isLiveComment: isLive,
        }
    }

    /**
     * Verify webhook signature for security
     * Uses X-Hub-Signature-256 header
     */
    async verifyWebhookSignature(signature: string | null, payload: string): Promise<boolean> {
        if (!this.appSecret) {
            console.warn('[Instagram] App secret not configured, skipping signature verification')
            return true
        }

        if (!signature) {
            console.error('[Instagram] Missing X-Hub-Signature-256 header')
            return false
        }

        try {
            // Remove 'sha256=' prefix
            const expectedSignature = signature.replace('sha256=', '')

            // Create HMAC
            const encoder = new TextEncoder()
            const key = await crypto.subtle.importKey(
                'raw',
                encoder.encode(this.appSecret),
                { name: 'HMAC', hash: 'SHA-256' },
                false,
                ['sign']
            )

            const signatureBytes = await crypto.subtle.sign(
                'HMAC',
                key,
                encoder.encode(payload)
            )

            // Convert to hex
            const computedSignature = Array.from(new Uint8Array(signatureBytes))
                .map(b => b.toString(16).padStart(2, '0'))
                .join('')

            const isValid = computedSignature === expectedSignature
            if (!isValid) {
                console.error('[Instagram] Webhook signature verification failed')
            }
            return isValid
        } catch (error) {
            console.error('[Instagram] Signature verification failed:', error)
            return false
        }
    }

    /**
     * Handle Meta verification challenge
     */
    handleVerificationChallenge(
        mode: string,
        token: string,
        challenge: string
    ): { valid: boolean; challenge?: string } {
        if (mode === 'subscribe' && token === this.verifyToken) {
            console.log('[Instagram] Webhook verification successful')
            return { valid: true, challenge }
        }

        console.warn('[Instagram] Webhook verification failed - token mismatch')
        return { valid: false }
    }

    // =====================================================
    // UTILITIES
    // =====================================================

    /**
     * Get sender profile information
     */
    async getSenderProfile(igsid: string): Promise<{
        username?: string
        name?: string
        profilePicUrl?: string
        followerCount?: number
        isVerified?: boolean
    } | null> {
        try {
            const response = await fetch(
                `${this.baseUrl}/${igsid}?fields=username,name,profile_pic&access_token=${this.pageAccessToken}`
            )

            if (!response.ok) {
                console.warn('[Instagram] Failed to get sender profile:', response.status)
                return null
            }

            const data = await response.json()
            return {
                username: data.username,
                name: data.name,
                profilePicUrl: data.profile_pic,
            }
        } catch (error) {
            console.warn('[Instagram] Exception getting sender profile:', error)
            return null
        }
    }

    /**
     * Check connection health and validate access token
     */
    async checkHealth(): Promise<{
        healthy: boolean
        error?: string
        accountName?: string
        accountId?: string
    }> {
        try {
            const response = await fetch(
                `${this.baseUrl}/${this.instagramBusinessAccountId}?fields=name,username&access_token=${this.pageAccessToken}`
            )

            if (!response.ok) {
                const error = await response.json()
                return {
                    healthy: false,
                    error: error.error?.message || `HTTP ${response.status}`,
                }
            }

            const data = await response.json()
            return {
                healthy: true,
                accountName: data.username || data.name,
                accountId: data.id,
            }
        } catch (error) {
            return {
                healthy: false,
                error: error instanceof Error ? error.message : 'Unknown error',
            }
        }
    }
}
