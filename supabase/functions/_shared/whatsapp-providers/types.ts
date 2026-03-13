/**
 * WhatsApp Provider Types
 * 
 * This file defines the unified interface for all WhatsApp providers.
 * All providers (WAHA, Meta Cloud API, Twilio, etc.) must implement this interface.
 */

// =====================================================
// CORE TYPES
// =====================================================

/**
 * Supported WhatsApp provider types
 */
export type ProviderType = 'waha' | 'meta_cloud' | 'twilio' | '360dialog' | 'vonage'

/**
 * Unified message structure (provider-agnostic)
 */
export interface ParsedMessage {
    messageId: string
    from: string              // Normalized phone: +966XXXXXXXXX
    to: string                // Recipient phone number
    text: string              // Message content
    timestamp: Date
    isFromMe: boolean         // Was this message sent by us?
    hasMedia: boolean         // Does message contain media?
    mediaType?: 'image' | 'video' | 'audio' | 'document' | 'location' | 'contact'
    mediaUrl?: string
    mediaMimeType?: string
    mediaCaption?: string
    location?: { lat: number; lng: number }
    contactName?: string      // WhatsApp profile name of sender
    rawChatId?: string        // Original chatId format for replying (e.g., @lid for NOWEB)
    rawPayload: unknown       // Original payload for debugging
}

/**
 * Result of sending a message
 */
export interface SendResult {
    success: boolean
    messageId?: string
    error?: string
    errorCode?: string
}

/**
 * Session status for providers that require session management (e.g., WAHA)
 */
export interface SessionStatus {
    isConnected: boolean
    phoneNumber?: string
    sessionName?: string
    lastSeen?: Date
    qrCodeNeeded?: boolean
    error?: string
}

/**
 * Result of session operations
 */
export interface SessionResult {
    success: boolean
    sessionName?: string
    error?: string
}

/**
 * Webhook event types
 */
export type WebhookEventType =
    | 'message'           // New message received
    | 'message.ack'       // Message delivery/read status
    | 'message.reaction'  // Message reaction
    | 'session.status'    // Session connection status
    | 'qr'                // QR code for session auth

/**
 * Parsed webhook event
 */
export interface WebhookEvent {
    type: WebhookEventType
    sessionName: string
    timestamp: Date
    message?: ParsedMessage
    ack?: {
        messageId: string
        status: 'sent' | 'delivered' | 'read' | 'failed'
    }
    qrCode?: string
    sessionStatus?: SessionStatus
    rawPayload: unknown
}

// =====================================================
// PROVIDER INTERFACE
// =====================================================

/**
 * Unified WhatsApp Provider Interface
 * All providers must implement this interface
 */
export interface WhatsAppProvider {
    // Provider identification
    readonly name: ProviderType

    // =====================================================
    // MESSAGE OPERATIONS
    // =====================================================

    /**
     * Send a text message
     * @param to Phone number in international format (+966XXXXXXXXX)
     * @param text Message content
     */
    sendTextMessage(to: string, text: string): Promise<SendResult>

    /**
     * Send a template message (for Meta Cloud API, optional for others)
     * Required for sending messages outside the 24-hour messaging window.
     * @param to Phone number
     * @param templateId Template name/identifier (as registered in Meta Business Manager)
     * @param params Template variable values (body params keyed by position: {"1": "val", "2": "val"})
     * @param language Template language code (default: 'ar')
     * @param headerParams Optional header parameter values (for TEXT headers with {{1}})
     */
    sendTemplateMessage?(
        to: string,
        templateId: string,
        params: Record<string, string>,
        language?: string,
        headerParams?: Record<string, string>
    ): Promise<SendResult>

    /**
     * List message templates from the provider (Meta Cloud API only)
     * Used for syncing templates to the local database.
     * @returns Array of raw template objects from the provider's API
     */
    listMessageTemplates?(): Promise<MetaTemplateListResult>

    // =====================================================
    // WEBHOOK PROCESSING
    // =====================================================

    /**
     * Parse incoming webhook payload into unified format
     * @param rawPayload The raw webhook body
     */
    parseWebhookPayload(rawPayload: unknown): WebhookEvent | null

    /**
     * Verify webhook signature for security
     * @param signature The signature header value
     * @param payload The raw request body as string
     */
    verifyWebhookSignature(signature: string | null, payload: string): Promise<boolean> | boolean

    // =====================================================
    // SESSION MANAGEMENT (for WAHA-like providers)
    // =====================================================

    /**
     * Get current session status
     */
    getSessionStatus?(): Promise<SessionStatus>

    /**
     * Start a new WhatsApp session
     */
    startSession?(): Promise<SessionResult>

    /**
     * Stop the current session
     */
    stopSession?(): Promise<void>

    /**
     * Get QR code for session authentication (WAHA)
     */
    getQRCode?(): Promise<string | null>

    // =====================================================
    // UTILITIES
    // =====================================================

    /**
     * Format phone number to international format
     * Handles various input formats (05XXXXXXXX, 966XXXXXXXX, +966XXXXXXXX)
     * @param raw Raw phone number input
     */
    formatPhoneNumber(raw: string): string

    /**
     * Format phone number to provider-specific chat ID format
     * @param phone Normalized phone number
     */
    formatChatId(phone: string): string

    /**
     * Extract phone number from chat ID
     * @param chatId Provider-specific chat ID
     */
    extractPhoneFromChatId(chatId: string): string
}

// =====================================================
// PROVIDER CONFIGURATION
// =====================================================

/**
 * Base configuration for all providers
 */
export interface BaseProviderConfig {
    providerType: ProviderType
    webhookSecret?: string
}

/**
 * WAHA provider configuration
 */
export interface WAHAConfig extends BaseProviderConfig {
    providerType: 'waha'
    serverUrl: string         // e.g., https://waha.example.com
    apiKey: string
    sessionName: string       // e.g., tenant_acme
}

/**
 * Meta Cloud API configuration
 */
export interface MetaCloudConfig extends BaseProviderConfig {
    providerType: 'meta_cloud'
    accessToken: string
    phoneNumberId: string
    businessAccountId: string
    verifyToken: string       // For webhook verification
}

/**
 * Twilio configuration
 */
export interface TwilioConfig extends BaseProviderConfig {
    providerType: 'twilio'
    accountSid: string
    authToken: string
    fromNumber: string        // Twilio WhatsApp number
}

/**
 * Union type for all provider configurations
 */
export type ProviderConfig = WAHAConfig | MetaCloudConfig | TwilioConfig

// Aliases for backward compatibility and cleaner imports
export type MetaConfig = MetaCloudConfig

/**
 * Raw template data returned from Meta Graph API
 */
export interface MetaRawTemplate {
    id: string
    name: string
    language: string
    status: string
    category: string
    components: Array<{
        type: string
        format?: string
        text?: string
        example?: {
            header_handle?: string[]
            body_text?: string[][]
        }
        buttons?: Array<{
            type: string
            text: string
            url?: string
            phone_number?: string
            example?: string[]
        }>
    }>
    quality_score?: { score: string }
}

export interface MetaTemplateListResult {
    success: boolean
    templates: MetaRawTemplate[]
    error?: string
}

// =====================================================
// UTILITY FUNCTIONS
// =====================================================

/**
 * Normalize Saudi phone number to international format
 * Handles: 05XXXXXXXX, 5XXXXXXXX, 966XXXXXXXX, +966XXXXXXXX
 */
export function normalizePhoneNumber(raw: string): string {
    // Remove all non-digits except leading +
    let digits = raw.replace(/[^\d+]/g, '')

    // Remove leading + for processing
    const hasPlus = digits.startsWith('+')
    if (hasPlus) digits = digits.slice(1)

    // Handle Saudi numbers
    if (digits.startsWith('966')) {
        return '+' + digits
    }
    if (digits.startsWith('00966')) {
        return '+' + digits.slice(2)
    }
    if (digits.startsWith('0')) {
        return '+966' + digits.slice(1)
    }
    if (digits.startsWith('5') && digits.length === 9) {
        return '+966' + digits
    }

    // Return with + prefix
    return '+' + digits
}

/**
 * Validate phone number format
 */
export function isValidPhoneNumber(phone: string): boolean {
    const normalized = normalizePhoneNumber(phone)
    // Saudi numbers: +966 followed by 9 digits starting with 5
    const saudiRegex = /^\+966[5][0-9]{8}$/
    return saudiRegex.test(normalized)
}

/**
 * Sanitize incoming message content
 * - Remove script tags
 * - Escape HTML entities
 * - Limit length
 */
export function sanitizeMessageContent(text: string, maxLength = 4000): string {
    if (!text) return ''

    // Remove script tags (safety measure)
    let clean = text.replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')

    // Strip remaining HTML tags but preserve content
    // WhatsApp uses plain text with its own formatting (*bold*, _italic_, ~strike~)
    // so we must NOT escape HTML entities — they'd appear literally to the customer
    clean = clean.replace(/<[^>]*>/g, '')

    // Limit length
    return clean.substring(0, maxLength)
}

/**
 * Fallback messages for error scenarios
 */
export const FALLBACK_MESSAGES = {
    ar: {
        ai_error: 'عذراً، نواجه مشكلة تقنية مؤقتة. سيتواصل معك أحد ممثلي الدعم قريباً.',
        rate_limited: 'شكراً لتواصلك. لقد استلمنا رسالتك وسنرد عليك قريباً.',
        session_expired: 'مرحباً مجدداً! كيف يمكنني مساعدتك اليوم؟',
        blocked_contact: 'عذراً، لا يمكننا معالجة طلبك حالياً.',
        invalid_message: 'عذراً، لم أتمكن من فهم رسالتك. يرجى إعادة المحاولة.'
    },
    en: {
        ai_error: 'Sorry, we are experiencing a temporary technical issue. A support representative will contact you soon.',
        rate_limited: 'Thank you for reaching out. We have received your message and will respond shortly.',
        session_expired: 'Hello again! How can I help you today?',
        blocked_contact: 'Sorry, we cannot process your request at this time.',
        invalid_message: 'Sorry, I could not understand your message. Please try again.'
    }
} as const
