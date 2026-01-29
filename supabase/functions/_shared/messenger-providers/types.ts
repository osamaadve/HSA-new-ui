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
    | 'message'           // New message received
    | 'message.read'      // Message was read
    | 'message.delivery'  // Message delivered
    | 'postback'          // Button click
    | 'optin'             // User opted in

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
    rawPayload: unknown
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
     */
    sendTextMessage(recipientId: string, text: string): Promise<MessengerSendResult>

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
    verifyWebhookSignature(signature: string | null, payload: string): boolean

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
     * @param psid Page-Scoped ID of user
     */
    getSenderProfile?(psid: string): Promise<{
        firstName?: string
        lastName?: string
        profilePic?: string
    } | null>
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
 */
export interface MetaMessengerConfig extends MessengerBaseConfig {
    providerType: 'meta_messenger'
    pageId: string
    pageAccessToken: string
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
 * Sanitize incoming message content
 * - Remove script tags
 * - Escape HTML entities
 * - Limit length
 */
export function sanitizeMessengerContent(text: string, maxLength = 2000): string {
    if (!text) return ''

    // Remove script tags
    let clean = text.replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')

    // Escape HTML entities
    clean = clean
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;')

    // Limit length (Messenger max is 2000 chars)
    return clean.substring(0, maxLength)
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
