/**
 * TikTok Provider Types
 * 
 * This file defines the unified interface for TikTok Business API providers.
 * Follows the same pattern as Messenger/Telegram providers.
 */

// =====================================================
// CORE TYPES
// =====================================================

/**
 * Supported TikTok provider types
 */
export type TikTokProviderType = 'tiktok_business'

/**
 * Unified message structure (provider-agnostic)
 */
export interface TikTokParsedMessage {
    messageId: string
    senderId: string              // TikTok Open ID
    senderUnionId?: string        // TikTok Union ID (cross-app)
    text: string                  // Message content
    timestamp: Date
    hasMedia: boolean
    mediaType?: 'image' | 'video' | 'audio' | 'file'
    mediaUrl?: string
    senderUsername?: string       // @username
    senderDisplayName?: string    // Display name
    senderAvatarUrl?: string      // Profile picture
    rawPayload: unknown           // Original payload for debugging
}

/**
 * Result of sending a message
 */
export interface TikTokSendResult {
    success: boolean
    messageId?: string
    error?: string
    errorCode?: string
    errorSubcode?: number
}

/**
 * Webhook event types
 */
export type TikTokWebhookEventType =
    | 'direct_message'           // DM received (when API approved)
    | 'comment'                  // Comment on video
    | 'comment.reply'            // Reply to comment
    | 'mention'                  // User mentioned in video/comment
    | 'follow'                   // New follower
    | 'like'                     // Video liked
    | 'share'                    // Video shared
    | 'video.publish'            // Video published
    | 'authorization.revoke'     // User revoked authorization

/**
 * TikTok Comment event structure
 */
export interface TikTokCommentEvent {
    commentId: string
    videoId: string
    parentCommentId?: string     // For reply threads
    fromOpenId: string           // Commenter's Open ID
    fromUnionId?: string         // Commenter's Union ID
    fromUsername?: string        // @username
    fromDisplayName?: string     // Display name
    fromAvatarUrl?: string       // Avatar URL
    message: string              // Comment text
    likeCount?: number           // Number of likes
    replyCount?: number          // Number of replies
    isReply: boolean             // Is this a reply
    createdTime: Date            // When comment was posted
}

/**
 * Parsed webhook event
 */
export interface TikTokWebhookEvent {
    type: TikTokWebhookEventType
    businessId?: string          // Business account ID
    timestamp: Date
    message?: TikTokParsedMessage
    comment?: TikTokCommentEvent
    follow?: {
        followerOpenId: string
        followerUsername?: string
    }
    authorization?: {
        openId: string
        revokedAt: Date
    }
    rawPayload: unknown
}

// =====================================================
// PROVIDER INTERFACE
// =====================================================

/**
 * Unified TikTok Provider Interface
 * All providers must implement this interface
 */
export interface TikTokProvider {
    // Provider identification
    readonly name: TikTokProviderType

    // =====================================================
    // MESSAGE OPERATIONS
    // =====================================================

    /**
     * Send a direct message (when API approved)
     * @param recipientOpenId Open ID of recipient
     * @param text Message content
     */
    sendDirectMessage(recipientOpenId: string, text: string): Promise<TikTokSendResult>

    /**
     * Reply to a comment
     * @param videoId The video ID
     * @param commentId The comment to reply to
     * @param text Reply text
     */
    replyToComment(videoId: string, commentId: string, text: string): Promise<TikTokSendResult>

    // =====================================================
    // WEBHOOK PROCESSING
    // =====================================================

    /**
     * Parse incoming webhook payload into unified format
     * @param rawPayload The raw webhook body
     */
    parseWebhookPayload(rawPayload: unknown): TikTokWebhookEvent | null

    /**
     * Verify webhook signature for security
     * @param signature The signature header value
     * @param payload The raw request body as string
     * @param timestamp The timestamp header value
     */
    verifyWebhookSignature(
        signature: string | null, 
        payload: string,
        timestamp?: string
    ): Promise<boolean> | boolean

    // =====================================================
    // USER OPERATIONS
    // =====================================================

    /**
     * Get user profile information
     * @param openId TikTok Open ID
     */
    getUserProfile?(openId: string): Promise<{
        openId: string
        unionId?: string
        username?: string
        displayName?: string
        avatarUrl?: string
        avatarUrl100?: string
        bioDescription?: string
        profileDeepLink?: string
        isVerified?: boolean
        followerCount?: number
        followingCount?: number
        likesCount?: number
        videoCount?: number
    } | null>

    /**
     * Get list of videos for the business account
     * @param cursor Pagination cursor
     * @param maxCount Max videos to return (1-20)
     */
    getVideos?(cursor?: number, maxCount?: number): Promise<{
        videos: TikTokVideo[]
        cursor?: number
        hasMore: boolean
    }>

    /**
     * Get comments on a video
     * @param videoId The video ID
     * @param cursor Pagination cursor
     * @param maxCount Max comments to return
     */
    getVideoComments?(videoId: string, cursor?: number, maxCount?: number): Promise<{
        comments: TikTokCommentEvent[]
        cursor?: number
        hasMore: boolean
    }>

    // =====================================================
    // TOKEN MANAGEMENT
    // =====================================================

    /**
     * Refresh the access token using refresh token
     */
    refreshAccessToken?(): Promise<{
        accessToken: string
        refreshToken: string
        expiresIn: number
        refreshExpiresIn: number
    }>

    /**
     * Check if access token is expired or about to expire
     */
    isTokenExpired?(): boolean

    // =====================================================
    // HEALTH CHECK
    // =====================================================

    /**
     * Check connection health and validate access token
     */
    checkHealth?(): Promise<{
        healthy: boolean
        error?: string
        username?: string
        displayName?: string
    }>
}

/**
 * TikTok Video structure
 */
export interface TikTokVideo {
    id: string
    createTime: Date
    coverImageUrl?: string
    shareUrl?: string
    videoDescription?: string
    duration?: number
    height?: number
    width?: number
    title?: string
    embedHtml?: string
    embedLink?: string
    likeCount?: number
    commentCount?: number
    shareCount?: number
    viewCount?: number
}

// =====================================================
// PROVIDER CONFIGURATION
// =====================================================

/**
 * Base configuration for all providers
 */
export interface TikTokBaseConfig {
    providerType: TikTokProviderType
    webhookSecret?: string
}

/**
 * TikTok Business API configuration
 */
export interface TikTokBusinessConfig extends TikTokBaseConfig {
    providerType: 'tiktok_business'
    clientKey: string              // App Client Key
    clientSecret: string           // App Client Secret
    accessToken: string            // OAuth Access Token
    refreshToken?: string          // OAuth Refresh Token
    tokenExpiresAt?: Date          // Token expiration time
    businessId?: string            // Business Account ID (if applicable)
    openId?: string                // Connected user's Open ID
}

/**
 * Union type for all provider configurations
 */
export type TikTokProviderConfig = TikTokBusinessConfig

// =====================================================
// API RESPONSE TYPES
// =====================================================

/**
 * Standard TikTok API response wrapper
 */
export interface TikTokApiResponse<T = unknown> {
    data: T
    error: {
        code: string
        message: string
        log_id?: string
    }
}

/**
 * OAuth token response
 */
export interface TikTokTokenResponse {
    open_id: string
    scope: string
    access_token: string
    expires_in: number
    refresh_token: string
    refresh_expires_in: number
    token_type: string
}

/**
 * User info response
 */
export interface TikTokUserInfoResponse {
    open_id: string
    union_id?: string
    avatar_url?: string
    avatar_url_100?: string
    avatar_large_url?: string
    display_name?: string
    bio_description?: string
    profile_deep_link?: string
    is_verified?: boolean
    follower_count?: number
    following_count?: number
    likes_count?: number
    video_count?: number
    username?: string
}

// =====================================================
// UTILITY FUNCTIONS
// =====================================================

/**
 * Sanitize content for TikTok
 * - Remove script tags
 * - Remove HTML tags
 * - Limit length
 */
export function sanitizeTikTokContent(text: string, maxLength = 150): string {
    if (!text) return ''

    // Remove script tags
    let clean = text.replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')

    // Remove HTML tags but keep content
    clean = clean.replace(/<[^>]*>/g, '')

    // Limit length (TikTok comments have character limits)
    return clean.substring(0, maxLength).trim()
}

/**
 * Format TikTok username (ensure @ prefix)
 */
export function formatTikTokUsername(username: string): string {
    if (!username) return ''
    return username.startsWith('@') ? username : `@${username}`
}

/**
 * Fallback messages for error scenarios
 */
export const TIKTOK_FALLBACK_MESSAGES = {
    ar: {
        ai_error: 'عذراً، نواجه مشكلة تقنية مؤقتة. سيتواصل معك أحد ممثلي الدعم قريباً.',
        rate_limited: 'شكراً لتواصلك. لقد استلمنا رسالتك وسنرد عليك قريباً.',
        invalid_message: 'عذراً، لم أتمكن من فهم رسالتك. يرجى إعادة المحاولة.',
        dm_not_available: 'عذراً، الرسائل المباشرة غير متاحة حالياً. يرجى التواصل عبر التعليقات.'
    },
    en: {
        ai_error: 'Sorry, we are experiencing a temporary technical issue. A support representative will contact you soon.',
        rate_limited: 'Thank you for reaching out. We have received your message and will respond shortly.',
        invalid_message: 'Sorry, I could not understand your message. Please try again.',
        dm_not_available: 'Sorry, direct messages are not currently available. Please contact us via comments.'
    }
} as const

// =====================================================
// CONSTANTS
// =====================================================

/**
 * TikTok API Base URLs
 */
export const TIKTOK_API_URLS = {
    auth: 'https://open.tiktokapis.com/v2/oauth/token/',
    userInfo: 'https://open.tiktokapis.com/v2/user/info/',
    videoList: 'https://open.tiktokapis.com/v2/video/list/',
    videoQuery: 'https://open.tiktokapis.com/v2/video/query/',
    commentList: 'https://open.tiktokapis.com/v2/comment/list/',
    commentReply: 'https://open.tiktokapis.com/v2/comment/reply/',
    directMessage: 'https://open.tiktokapis.com/v2/dm/message/send/', // When available
    revokeToken: 'https://open.tiktokapis.com/v2/oauth/revoke/',
} as const

/**
 * TikTok API Scopes
 */
export const TIKTOK_SCOPES = {
    userInfoBasic: 'user.info.basic',
    userInfoProfile: 'user.info.profile',
    userInfoStats: 'user.info.stats',
    videoList: 'video.list',
    videoPublish: 'video.publish',
    commentList: 'comment.list',
    commentListManage: 'comment.list.manage',
    directMessage: 'dm.message.send', // When available
} as const

/**
 * Rate limits for TikTok API
 */
export const TIKTOK_RATE_LIMITS = {
    requestsPerMinute: 600,
    requestsPerDay: 10000,
    commentsPerMinute: 50,
    messagesPerMinute: 30,
} as const
