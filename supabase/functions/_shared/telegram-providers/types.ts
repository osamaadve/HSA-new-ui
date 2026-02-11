/**
 * Telegram Provider Types
 * 
 * This file defines the unified interface for Telegram Bot API providers.
 * Follows the same pattern as Messenger providers.
 */

// =====================================================
// CORE TYPES
// =====================================================

/**
 * Supported Telegram provider types
 */
export type TelegramProviderType = 'telegram_bot'

/**
 * Unified message structure (provider-agnostic)
 */
export interface TelegramParsedMessage {
    updateId: number
    messageId: number
    chatId: string               // Telegram chat ID (stored as string)
    text: string                 // Message content
    timestamp: Date
    hasMedia: boolean
    mediaType?: 'photo' | 'video' | 'audio' | 'document' | 'sticker' | 'voice' | 'video_note' | 'location'
    mediaFileId?: string
    firstName?: string           // Sender's first name
    lastName?: string            // Sender's last name
    username?: string            // Sender's @username
    rawPayload: unknown          // Original payload for debugging
}

/**
 * Result of sending a message
 */
export interface TelegramSendResult {
    success: boolean
    messageId?: number
    chatId?: string
    error?: string
    errorCode?: number
}

/**
 * Webhook event types
 */
export type TelegramWebhookEventType =
    | 'message'              // New text message received
    | 'message.media'        // Media message (photo, video, audio, etc.)
    | 'edited_message'       // Message was edited
    | 'callback_query'       // Inline keyboard button pressed
    | 'command'              // Bot command (e.g., /start, /help)
    | 'unknown'              // Unrecognized event type

/**
 * Parsed webhook event
 */
export interface TelegramWebhookEvent {
    type: TelegramWebhookEventType
    chatId: string
    timestamp: Date
    message?: TelegramParsedMessage
    callbackQuery?: {
        id: string
        data: string
        messageId?: number
    }
    command?: {
        command: string      // e.g., 'start', 'help' (without /)
        args: string         // Everything after the command
    }
    rawPayload: unknown
}

// =====================================================
// PROVIDER INTERFACE
// =====================================================

/**
 * Unified Telegram Provider Interface
 * All providers must implement this interface
 */
export interface TelegramProvider {
    // Provider identification
    readonly name: TelegramProviderType

    // =====================================================
    // MESSAGE OPERATIONS
    // =====================================================

    /**
     * Send a text message
     * @param chatId Chat ID of recipient
     * @param text Message content (max 4096 chars)
     * @param options Optional send parameters
     */
    sendTextMessage(
        chatId: string,
        text: string,
        options?: { parseMode?: 'HTML' | 'Markdown' | 'MarkdownV2'; disableNotification?: boolean }
    ): Promise<TelegramSendResult>

    /**
     * Send a message with a reply keyboard
     * @param chatId Chat ID of recipient
     * @param text Message text
     * @param keyboard Array of button rows
     */
    sendReplyKeyboard(
        chatId: string,
        text: string,
        keyboard: Array<Array<{ text: string }>>
    ): Promise<TelegramSendResult>

    /**
     * Send a message with an inline keyboard
     * @param chatId Chat ID of recipient
     * @param text Message text
     * @param inlineKeyboard Array of inline button rows
     */
    sendInlineKeyboard(
        chatId: string,
        text: string,
        inlineKeyboard: Array<Array<{ text: string; callback_data?: string; url?: string }>>
    ): Promise<TelegramSendResult>

    // =====================================================
    // WEBHOOK PROCESSING
    // =====================================================

    /**
     * Parse incoming webhook payload into unified format
     * @param rawPayload The raw webhook body (Telegram Update object)
     */
    parseWebhookPayload(rawPayload: unknown): TelegramWebhookEvent | null

    /**
     * Verify webhook secret token
     * @param headerToken The X-Telegram-Bot-Api-Secret-Token header value
     */
    verifyWebhookSecret(headerToken: string | null): boolean

    // =====================================================
    // UTILITIES
    // =====================================================

    /**
     * Send a chat action (typing indicator)
     * @param chatId Chat ID
     * @param action The action to broadcast
     */
    sendAction(
        chatId: string,
        action: 'typing' | 'upload_photo' | 'upload_video' | 'upload_audio' | 'upload_document' | 'find_location' | 'record_voice' | 'record_video_note'
    ): Promise<void>

    /**
     * Get bot information
     */
    getBotInfo(): Promise<{
        id: number
        firstName: string
        username: string
        canJoinGroups: boolean
        canReadAllGroupMessages: boolean
    } | null>

    /**
     * Answer a callback query (acknowledge inline button press)
     * @param callbackQueryId The callback query ID
     * @param text Optional text to show to user
     */
    answerCallbackQuery(
        callbackQueryId: string,
        text?: string
    ): Promise<void>

    /**
     * Check connection health
     */
    checkHealth?(): Promise<{
        healthy: boolean
        error?: string
        botUsername?: string
    }>
}

// =====================================================
// PROVIDER CONFIGURATION
// =====================================================

/**
 * Base configuration for all providers
 */
export interface TelegramBaseConfig {
    providerType: TelegramProviderType
    webhookSecret?: string
}

/**
 * Telegram Bot configuration
 */
export interface TelegramBotConfig extends TelegramBaseConfig {
    providerType: 'telegram_bot'
    botToken: string
    secretToken?: string      // X-Telegram-Bot-Api-Secret-Token
    botUsername?: string
}

/**
 * Union type for all provider configurations
 */
export type TelegramProviderConfig = TelegramBotConfig

// =====================================================
// UTILITY FUNCTIONS
// =====================================================

/**
 * Sanitize incoming message content for Telegram
 * - Remove script tags
 * - Remove HTML tags but keep content
 * - Limit length to Telegram's 4096 char limit
 * 
 * Note: Telegram supports HTML and Markdown formatting,
 * but for AI responses we send plain text to avoid rendering issues.
 */
export function sanitizeTelegramContent(text: string, maxLength = 4096): string {
    if (!text) return ''

    // Remove script tags
    let clean = text.replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')

    // Remove HTML tags but keep content
    clean = clean.replace(/<[^>]*>/g, '')

    // Limit length (Telegram max is 4096 chars)
    return clean.substring(0, maxLength).trim()
}

/**
 * Fallback messages for error scenarios
 */
export const TELEGRAM_FALLBACK_MESSAGES = {
    ar: {
        ai_error: 'عذراً، نواجه مشكلة تقنية مؤقتة. سيتواصل معك أحد ممثلي الدعم قريباً.',
        rate_limited: 'شكراً لتواصلك. لقد استلمنا رسالتك وسنرد عليك قريباً.',
        invalid_message: 'عذراً، لم أتمكن من فهم رسالتك. يرجى إعادة المحاولة.',
        media_unsupported: 'شكراً لرسالتك. حالياً، أستطيع معالجة الرسائل النصية فقط.',
    },
    en: {
        ai_error: 'Sorry, we are experiencing a temporary technical issue. A support representative will contact you soon.',
        rate_limited: 'Thank you for reaching out. We have received your message and will respond shortly.',
        invalid_message: 'Sorry, I could not understand your message. Please try again.',
        media_unsupported: 'Thank you for your message. Currently, I can only process text messages.',
    },
} as const
