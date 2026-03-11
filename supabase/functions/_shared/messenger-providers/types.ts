/**
 * Messenger Provider Types
 * 
 * This file defines the unified interface for Facebook Messenger providers.
 * Follows the same pattern as WhatsApp providers.
 */

// =====================================================
// CORE TYPES
// =====================================================

/**
 * Supported Messenger provider types
 */
export type MessengerProviderType = 'meta_messenger'

/**
 * Unified message structure (provider-agnostic)
 */
export interface MessengerParsedMessage {
    messageId: string
    senderId: string              // Facebook Page-Scoped ID (PSID)
    recipientId: string           // Page ID
    text: string                  // Message content
    timestamp: Date
    hasMedia: boolean
    mediaType?: 'image' | 'video' | 'audio' | 'file' | 'location'
    mediaUrl?: string
    senderName?: string           // Sender's Facebook name
    rawPayload: unknown           // Original payload for debugging
}

/**
 * Result of sending a message
 */
export interface MessengerSendResult {
    success: boolean
    messageId?: string
    recipientId?: string
    error?: string
    errorCode?: string
}

/**
 * Webhook event types
 */
export type MessengerWebhookEventType =
    | 'message'              // New text message received
    | 'message.media'        // Media message (image, video, audio, file)
    | 'message.read'         // Message was read
    | 'message.delivery'     // Message delivered
    | 'postback'             // Button click
    | 'optin'                // User opted in
    | 'pass_thread_control'  // O3: Thread control passed to this app
    | 'take_thread_control'  // O3: Thread control taken by primary receiver
    | 'request_thread_control' // O3: Thread control requested by app
    | 'feed.comment'         // Facebook page comment received
    | 'feed.comment.reply'   // Reply to a comment
    | 'feed.comment.edit'    // Comment edited
    | 'feed.comment.remove'  // Comment removed/deleted

/**
 * Parsed webhook event
 */
export interface MessengerWebhookEvent {
    type: MessengerWebhookEventType
    pageId: string
    timestamp: Date
    message?: MessengerParsedMessage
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
    // O3: Handover protocol events
    handover?: {
        newOwnerAppId?: string
        previousOwnerAppId?: string
        requestedOwnerAppId?: string
        metadata?: string
    }
    // Facebook Page Comment event
    comment?: FacebookCommentEvent
    rawPayload: unknown
}

/**
 * Facebook Page Comment event structure
 */
export interface FacebookCommentEvent {
    commentId: string           // Facebook Comment ID
    postId: string              // Facebook Post ID
    parentCommentId?: string    // Parent comment ID for replies
    fromUserId: string          // Commenter's Facebook User ID
    fromUserName: string        // Commenter's display name
    message: string             // Comment text content
    permalinkUrl?: string       // Direct link to comment
    attachmentUrl?: string      // Media attachment if any
    attachmentType?: string     // Type of attachment (photo, video, etc.)
    verb: 'add' | 'edit' | 'remove' | 'hide' | 'unhide'  // Action type
    isReply: boolean            // Is this a reply to another comment
    createdTime: Date           // When the comment was created
}

// =====================================================
// PROVIDER INTERFACE
// =====================================================

/**
 * Unified Messenger Provider Interface
 * All providers must implement this interface
 */
export interface MessengerProvider {
    // Provider identification
    readonly name: MessengerProviderType

    // =====================================================
    // MESSAGE OPERATIONS
    // =====================================================

    /**
     * Send a text message
     * @param recipientId PSID of recipient
     * @param text Message content
     * @param options Optional message options (e.g., human_agent tag for extended 7-day window)
     */
    sendTextMessage(
        recipientId: string,
        text: string,
        options?: { humanAgentTag?: boolean }
    ): Promise<MessengerSendResult>

    /**
     * Send a message with quick reply buttons
     * @param recipientId PSID of recipient
     * @param text Message text
     * @param quickReplies Array of quick reply options
     */
    sendQuickReplies?(
        recipientId: string,
        text: string,
        quickReplies: Array<{ title: string; payload: string }>
    ): Promise<MessengerSendResult>

    /**
     * Send a button template
     * @param recipientId PSID of recipient
     * @param text Message text
     * @param buttons Array of button options
     */
    sendButtonTemplate?(
        recipientId: string,
        text: string,
        buttons: Array<{ type: string; title: string; payload?: string; url?: string }>
    ): Promise<MessengerSendResult>

    // =====================================================
    // WEBHOOK PROCESSING
    // =====================================================

    /**
     * Parse incoming webhook payload into unified format
     * @param rawPayload The raw webhook body
     */
    parseWebhookPayload(rawPayload: unknown): MessengerWebhookEvent | null

    /**
     * Verify webhook signature for security
     * @param signature The signature header value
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
     * Get sender profile information (requires pages_user_profile permission)
     * @param psid Page-Scoped ID of user
     */
    getSenderProfile?(psid: string): Promise<{
        firstName?: string
        lastName?: string
        profilePic?: string
    } | null>

    /**
     * Fallback: Get sender name via Conversations API
     * Works with just pages_messaging permission (no pages_user_profile needed)
     * @param psid Page-Scoped ID of user
     */
    getSenderNameFromConversation?(psid: string): Promise<{
        name?: string
        profilePic?: string
    } | null>

    /**
     * Send an action to the user (typing indicator, mark as read)
     * @param recipientId PSID of recipient
     * @param action The action to send
     */
    sendAction?(
        recipientId: string,
        action: 'typing_on' | 'typing_off' | 'mark_seen'
    ): Promise<void>

    /**
     * P6: Check connection health and validate access token
     */
    checkHealth?(): Promise<{
        healthy: boolean
        error?: string
        pageName?: string
    }>

    /**
     * Reply to a Facebook Page comment (public comment reply, not private DM)
     * @param commentId The ID of the comment to reply to
     * @param message The reply text
     */
    replyToComment?(
        commentId: string,
        message: string
    ): Promise<{ success: boolean; commentId?: string; error?: string }>
}

// =====================================================
// PROVIDER CONFIGURATION
// =====================================================

/**
 * Base configuration for all providers
 */
export interface MessengerBaseConfig {
    providerType: MessengerProviderType
    webhookSecret?: string
}

/**
 * Meta Messenger configuration
 * 
 * Token hierarchy (for NPE pages vs Classic Pages):
 * - page_access_token: Required for NPE (New Pages Experience) pages. Preferred for all API calls.
 * - system_user_access_token: Used for Classic Pages or as fallback. Can auto-generate page_access_token.
 */
export interface MetaMessengerConfig extends MessengerBaseConfig {
    providerType: 'meta_messenger'
    pageId: string
    pageAccessToken: string
    systemUserAccessToken?: string
    appSecret?: string
    verifyToken: string
}

/**
 * Union type for all provider configurations
 */
export type MessengerProviderConfig = MetaMessengerConfig

// =====================================================
// UTILITY FUNCTIONS
// =====================================================

/**
 * Sanitize incoming message content for Messenger
 * - Remove script tags
 * - Remove HTML tags but keep content
 * - Limit length
 * 
 * Note: Messenger expects plain text, NOT HTML entities.
 * Escaping & to &amp; would display as literal "&amp;" to users.
 */
export function sanitizeMessengerContent(text: string, maxLength = 2000): string {
    if (!text) return ''

    // Remove script tags
    let clean = text.replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')

    // Remove HTML tags but keep content (Messenger is plain text)
    clean = clean.replace(/<[^>]*>/g, '')

    // Limit length (Messenger max is 2000 chars)
    return clean.substring(0, maxLength).trim()
}

/**
 * Messaging window configuration (same as Instagram — both are Meta platforms)
 */
export const MESSENGER_MESSAGING_WINDOWS = {
    // Standard messaging window
    STANDARD_WINDOW_HOURS: 24,
    
    // Extended window with HUMAN_AGENT tag (for genuine support conversations only)
    HUMAN_AGENT_WINDOW_DAYS: 7,
} as const

/**
 * Check if a message is within the standard 24h messaging window
 * @param lastMessageTimestamp Timestamp of last user message
 */
export function isWithinMessagingWindow(lastMessageTimestamp: Date): boolean {
    const windowMs = MESSENGER_MESSAGING_WINDOWS.STANDARD_WINDOW_HOURS * 60 * 60 * 1000
    return Date.now() - lastMessageTimestamp.getTime() < windowMs
}

/**
 * Check if can use HUMAN_AGENT tag (7-day window for support conversations)
 * Note: HUMAN_AGENT tag is only for genuine human agent support, NOT for promotional broadcasts
 * @param lastMessageTimestamp Timestamp of last user message
 */
export function canUseHumanAgentTag(lastMessageTimestamp: Date): boolean {
    const windowMs = MESSENGER_MESSAGING_WINDOWS.HUMAN_AGENT_WINDOW_DAYS * 24 * 60 * 60 * 1000
    return Date.now() - lastMessageTimestamp.getTime() < windowMs
}

/**
 * Fallback messages for error scenarios
 */
export const MESSENGER_FALLBACK_MESSAGES = {
    ar: {
        ai_error: 'عذراً، نواجه مشكلة تقنية مؤقتة. سيتواصل معك أحد ممثلي الدعم قريباً.',
        rate_limited: 'شكراً لتواصلك. لقد استلمنا رسالتك وسنرد عليك قريباً.',
        invalid_message: 'عذراً، لم أتمكن من فهم رسالتك. يرجى إعادة المحاولة.'
    },
    en: {
        ai_error: 'Sorry, we are experiencing a temporary technical issue. A support representative will contact you soon.',
        rate_limited: 'Thank you for reaching out. We have received your message and will respond shortly.',
        invalid_message: 'Sorry, I could not understand your message. Please try again.'
    }
} as const
