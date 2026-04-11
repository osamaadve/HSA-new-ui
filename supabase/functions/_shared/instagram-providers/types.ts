/**
 * Instagram Provider Types
 * 
 * This file defines the unified interface for Instagram DM providers.
 * Follows the same pattern as Messenger/WhatsApp providers.
 * 
 * Key differences from Messenger:
 * - Uses IGSID (Instagram-Scoped ID) instead of PSID
 * - Supports story mentions and replies
 * - Supports private replies to comments (one message per comment)
 * - Webhook uses entry[].changes[] instead of entry[].messaging[]
 */

// =====================================================
// CORE TYPES
// =====================================================

/**
 * Supported Instagram provider types
 */
export type InstagramProviderType = 'meta_instagram'

/**
 * Unified message structure (provider-agnostic)
 */
export interface InstagramParsedMessage {
    messageId: string
    senderId: string              // Instagram-Scoped ID (IGSID)
    recipientId: string           // Instagram Business Account ID
    text: string                  // Message content
    timestamp: Date
    hasMedia: boolean
    mediaType?: 'image' | 'video' | 'audio' | 'file' | 'share' | 'story_mention'
    mediaUrl?: string
    senderUsername?: string       // Instagram username
    // Story-related fields
    isStoryReply?: boolean
    isStoryMention?: boolean
    storyId?: string
    storyUrl?: string
    // Reaction fields
    isReaction?: boolean
    reaction?: string
    // Reply reference
    replyToMessageId?: string
    rawPayload: unknown           // Original payload for debugging
}

/**
 * Comment structure for private replies
 */
export interface InstagramComment {
    commentId: string
    mediaId: string
    mediaType?: 'IMAGE' | 'VIDEO' | 'CAROUSEL_ALBUM' | 'REELS'
    text: string
    from: {
        id: string              // IGSID of commenter
        username?: string
    }
    timestamp: Date
    isLiveComment: boolean
}

/**
 * Result of sending a message
 */
export interface InstagramSendResult {
    success: boolean
    messageId?: string
    recipientId?: string
    error?: string
    errorCode?: string
}

/**
 * Webhook event types
 */
export type InstagramWebhookEventType =
    | 'message'              // New text message received
    | 'message.media'        // Media message (image, video, audio, file)
    | 'message.read'         // Message was read
    | 'message.delivery'     // Message delivered
    | 'message.reaction'     // Message reaction
    | 'story_mention'        // User mentioned business in their story
    | 'story_reply'          // User replied to business's story
    | 'comment'              // Comment on post/reel (for private replies)
    | 'live_comment'         // Comment during live broadcast
    | 'messaging_postback'   // Button/quick reply click
    | 'messaging_referral'   // User came from referral

/**
 * Parsed webhook event
 */
export interface InstagramWebhookEvent {
    type: InstagramWebhookEventType
    instagramBusinessAccountId: string
    timestamp: Date
    message?: InstagramParsedMessage
    comment?: InstagramComment
    delivery?: {
        messageIds: string[]
        watermark: number
    }
    read?: {
        watermark: number
    }
    postback?: {
        title: string
        payload: string
    }
    referral?: {
        source: string
        type: string
        ref?: string
    }
    rawPayload: unknown
}

// =====================================================
// PROVIDER INTERFACE
// =====================================================

/**
 * Unified Instagram Provider Interface
 * All providers must implement this interface
 */
export interface InstagramProvider {
    // Provider identification
    readonly name: InstagramProviderType

    // =====================================================
    // MESSAGE OPERATIONS
    // =====================================================

    /**
     * Send a text message
     * @param recipientId IGSID of recipient
     * @param text Message content
     * @param options Optional message options (e.g., human_agent tag)
     */
    sendTextMessage(
        recipientId: string, 
        text: string,
        options?: { humanAgentTag?: boolean }
    ): Promise<InstagramSendResult>

    /**
     * Send a message with quick reply buttons
     * @param recipientId IGSID of recipient
     * @param text Message text
     * @param quickReplies Array of quick reply options (max 13)
     */
    sendQuickReplies?(
        recipientId: string,
        text: string,
        quickReplies: Array<{ title: string; payload: string }>
    ): Promise<InstagramSendResult>

    /**
     * Send a generic template (carousel)
     * @param recipientId IGSID of recipient
     * @param elements Template elements (max 10)
     */
    sendGenericTemplate?(
        recipientId: string,
        elements: Array<{
            title: string
            subtitle?: string
            imageUrl?: string
            buttons?: Array<{ type: string; title: string; payload?: string; url?: string }>
        }>
    ): Promise<InstagramSendResult>

    /**
     * Send a media attachment (image/video)
     * @param recipientId IGSID of recipient
     * @param mediaUrl URL of the media
     * @param mediaType Type of media
     */
    sendMedia?(
        recipientId: string,
        mediaUrl: string,
        mediaType: 'image' | 'video' | 'audio'
    ): Promise<InstagramSendResult>

    /**
     * Send a private reply to a comment (one message per comment)
     * @param commentId The comment ID to reply to
     * @param text Message text
     */
    sendPrivateReply?(
        commentId: string,
        text: string
    ): Promise<InstagramSendResult>

    // =====================================================
    // WEBHOOK PROCESSING
    // =====================================================

    /**
     * Parse incoming webhook payload into unified format
     * @param rawPayload The raw webhook body
     */
    parseWebhookPayload(rawPayload: unknown): InstagramWebhookEvent | null

    /**
     * Verify webhook signature for security
     * @param signature The signature header value (X-Hub-Signature-256)
     * @param payload The raw request body as string
     */
    verifyWebhookSignature(signature: string | null, payload: string): Promise<boolean> | boolean

    /**
     * Handle Meta verification challenge
     * @param mode hub.mode parameter
     * @param token hub.verify_token parameter
     * @param challenge hub.challenge parameter
     */
    handleVerificationChallenge(
        mode: string,
        token: string,
        challenge: string
    ): { valid: boolean; challenge?: string }

    // =====================================================
    // UTILITIES
    // =====================================================

    /**
     * Get sender profile information
     * @param igsid Instagram-Scoped ID of user
     */
    getSenderProfile?(igsid: string): Promise<{
        username?: string
        name?: string
        profilePicUrl?: string
        followerCount?: number
        isVerified?: boolean
    } | null>

    /**
     * Fallback: Get sender name via Conversations API
     * Works with just `pages_messaging` permission (no profile API access needed)
     * @param igsid Instagram-Scoped ID of user
     */
    getSenderNameFromConversation?(igsid: string): Promise<{
        name?: string
    } | null>

    /**
     * Send an action to the user (typing indicator, mark as read)
     * @param recipientId IGSID of recipient
     * @param action The action to send
     */
    sendAction?(
        recipientId: string,
        action: 'typing_on' | 'typing_off' | 'mark_seen'
    ): Promise<void>

    /**
     * Check connection health and validate access token
     */
    checkHealth?(): Promise<{
        healthy: boolean
        error?: string
        accountName?: string
        accountId?: string
    }>
}

// =====================================================
// PROVIDER CONFIGURATION
// =====================================================

/**
 * Base configuration for all providers
 */
export interface InstagramBaseConfig {
    providerType: InstagramProviderType
    webhookSecret?: string
}

/**
 * Meta Instagram configuration
 */
export interface MetaInstagramConfig extends InstagramBaseConfig {
    providerType: 'meta_instagram'
    instagramBusinessAccountId: string  // Used for webhook tenant lookup (entry[0].id from Meta)
    facebookPageId?: string             // Facebook Page ID — used for Graph API /messages endpoint
    pageAccessToken: string             // Page Access Token (must be Page token, not System User token)
    appSecret?: string
    verifyToken: string
}

/**
 * Union type for all provider configurations
 */
export type InstagramProviderConfig = MetaInstagramConfig

// =====================================================
// RATE LIMITING
// =====================================================

/**
 * Rate limit configuration (from Meta docs)
 */
export const INSTAGRAM_RATE_LIMITS = {
    // Send API limits (per IG Business Account)
    TEXT_MESSAGES_PER_SECOND: 100,
    MEDIA_MESSAGES_PER_SECOND: 10,
    CONVERSATIONS_API_PER_SECOND: 2,
    
    // Private replies limits
    PRIVATE_REPLIES_PER_HOUR: 750,      // Posts/Reels
    PRIVATE_REPLIES_LIVE_PER_SECOND: 100,
    
    // Max message length
    MAX_MESSAGE_LENGTH: 1000,
    MAX_QUICK_REPLIES: 13,
    MAX_GENERIC_ELEMENTS: 10,
} as const

/**
 * Messaging window configuration
 */
export const INSTAGRAM_MESSAGING_WINDOWS = {
    // Standard messaging window
    STANDARD_WINDOW_HOURS: 24,
    
    // Extended window with human_agent tag
    HUMAN_AGENT_WINDOW_DAYS: 7,
    
    // Private reply windows
    PRIVATE_REPLY_WINDOW_DAYS: 7,       // For posts/reels comments
    // Live comments: only during broadcast
} as const

// =====================================================
// UTILITY FUNCTIONS
// =====================================================

/**
 * Sanitize incoming message content for Instagram
 * - Remove script tags
 * - Remove HTML tags but keep content
 * - Limit length to Instagram's max
 */
export function sanitizeInstagramContent(text: string, maxLength = 1000): string {
    if (!text) return ''

    // Remove script tags
    let clean = text.replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')

    // Remove HTML tags but keep content (Instagram is plain text)
    clean = clean.replace(/<[^>]*>/g, '')

    // Limit length (Instagram max is 1000 chars)
    return clean.substring(0, maxLength).trim()
}

/**
 * Fallback messages for error scenarios
 */
export const INSTAGRAM_FALLBACK_MESSAGES = {
    ar: {
        ai_error: 'عذراً، نواجه مشكلة تقنية مؤقتة. سيتواصل معك أحد ممثلي الدعم قريباً.',
        rate_limited: 'شكراً لتواصلك. لقد استلمنا رسالتك وسنرد عليك قريباً.',
        invalid_message: 'عذراً، لم أتمكن من فهم رسالتك. يرجى إعادة المحاولة.',
        outside_window: 'انتهت نافذة المحادثة. يرجى إرسال رسالة جديدة لبدء محادثة جديدة.',
        bot_disclosure: 'مرحباً! أنا مساعد آلي لـ {businessName}. سأساعدك قدر استطاعتي.'
    },
    en: {
        ai_error: 'Sorry, we are experiencing a temporary technical issue. A support representative will contact you soon.',
        rate_limited: 'Thank you for reaching out. We have received your message and will respond shortly.',
        invalid_message: 'Sorry, I could not understand your message. Please try again.',
        outside_window: 'The conversation window has expired. Please send a new message to start a new conversation.',
        bot_disclosure: "Hi! I'm an automated assistant for {businessName}. I'll help you as best as I can."
    }
} as const

/**
 * Check if a message is within the standard messaging window
 * @param lastMessageTimestamp Timestamp of last user message
 */
export function isWithinMessagingWindow(lastMessageTimestamp: Date): boolean {
    const windowMs = INSTAGRAM_MESSAGING_WINDOWS.STANDARD_WINDOW_HOURS * 60 * 60 * 1000
    return Date.now() - lastMessageTimestamp.getTime() < windowMs
}

/**
 * Check if can use human_agent tag (7-day window)
 * @param lastMessageTimestamp Timestamp of last user message
 */
export function canUseHumanAgentTag(lastMessageTimestamp: Date): boolean {
    const windowMs = INSTAGRAM_MESSAGING_WINDOWS.HUMAN_AGENT_WINDOW_DAYS * 24 * 60 * 60 * 1000
    return Date.now() - lastMessageTimestamp.getTime() < windowMs
}
