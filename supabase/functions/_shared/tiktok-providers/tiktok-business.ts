/**
 * TikTok Business API Provider Implementation
 * 
 * Implements the TikTokProvider interface for TikTok for Business API.
 * Handles OAuth 2.0 authentication, webhooks, and API operations.
 */

import {
    TikTokProvider,
    TikTokProviderType,
    TikTokBusinessConfig,
    TikTokSendResult,
    TikTokWebhookEvent,
    TikTokWebhookEventType,
    TikTokParsedMessage,
    TikTokCommentEvent,
    TikTokVideo,
    TikTokApiResponse,
    TikTokUserInfoResponse,
    TIKTOK_API_URLS,
    sanitizeTikTokContent,
} from './types.ts'

/**
 * TikTok Business API Provider
 */
export class TikTokBusinessProvider implements TikTokProvider {
    readonly name: TikTokProviderType = 'tiktok_business'
    
    private clientKey: string
    private clientSecret: string
    private accessToken: string
    private refreshToken?: string
    private tokenExpiresAt?: Date
    private webhookSecret?: string
    private openId?: string

    constructor(config: TikTokBusinessConfig) {
        this.clientKey = config.clientKey
        this.clientSecret = config.clientSecret
        this.accessToken = config.accessToken
        this.refreshToken = config.refreshToken
        this.tokenExpiresAt = config.tokenExpiresAt
        this.webhookSecret = config.webhookSecret
        this.openId = config.openId
    }

    // =====================================================
    // MESSAGE OPERATIONS
    // =====================================================

    /**
     * Send a direct message (when API approved)
     * Note: TikTok DM API has limited availability
     */
    async sendDirectMessage(recipientOpenId: string, text: string): Promise<TikTokSendResult> {
        try {
            const sanitizedText = sanitizeTikTokContent(text, 500)
            
            // Note: DM API endpoint may not be available for all apps
            const response = await fetch(TIKTOK_API_URLS.directMessage, {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${this.accessToken}`,
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    recipient_open_id: recipientOpenId,
                    message: {
                        text: sanitizedText,
                    },
                }),
            })

            const data = await response.json() as TikTokApiResponse

            if (data.error?.code && data.error.code !== 'ok') {
                console.error('[TikTok] DM send error:', data.error)
                return {
                    success: false,
                    error: data.error.message || 'Failed to send direct message',
                    errorCode: data.error.code,
                }
            }

            return {
                success: true,
                messageId: (data.data as { message_id?: string })?.message_id,
            }
        } catch (error) {
            console.error('[TikTok] DM send exception:', error)
            return {
                success: false,
                error: error instanceof Error ? error.message : 'Unknown error',
            }
        }
    }

    /**
     * Reply to a comment on a video
     */
    async replyToComment(videoId: string, commentId: string, text: string): Promise<TikTokSendResult> {
        try {
            const sanitizedText = sanitizeTikTokContent(text, 150)
            
            const response = await fetch(TIKTOK_API_URLS.commentReply, {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${this.accessToken}`,
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    video_id: videoId,
                    comment_id: commentId,
                    text: sanitizedText,
                }),
            })

            const data = await response.json() as TikTokApiResponse

            if (data.error?.code && data.error.code !== 'ok') {
                console.error('[TikTok] Comment reply error:', data.error)
                return {
                    success: false,
                    error: data.error.message || 'Failed to reply to comment',
                    errorCode: data.error.code,
                }
            }

            const replyData = data.data as { comment_id?: string }
            return {
                success: true,
                messageId: replyData?.comment_id,
            }
        } catch (error) {
            console.error('[TikTok] Comment reply exception:', error)
            return {
                success: false,
                error: error instanceof Error ? error.message : 'Unknown error',
            }
        }
    }

    // =====================================================
    // WEBHOOK PROCESSING
    // =====================================================

    /**
     * Parse incoming webhook payload
     */
    parseWebhookPayload(rawPayload: unknown): TikTokWebhookEvent | null {
        try {
            const payload = rawPayload as Record<string, unknown>
            
            if (!payload || typeof payload !== 'object') {
                console.warn('[TikTok] Invalid webhook payload')
                return null
            }

            // TikTok webhook structure varies by event type
            const event = payload.event as string
            const data = payload.data as Record<string, unknown>

            if (!event) {
                console.warn('[TikTok] Missing event type in webhook')
                return null
            }

            // Map event string to our enum
            const eventType = this.mapEventType(event)
            
            const baseEvent: TikTokWebhookEvent = {
                type: eventType,
                timestamp: new Date(),
                rawPayload: rawPayload,
            }

            // Parse based on event type
            switch (eventType) {
                case 'comment':
                case 'comment.reply':
                    return this.parseCommentEvent(baseEvent, data)
                
                case 'direct_message':
                    return this.parseDirectMessageEvent(baseEvent, data)
                
                case 'follow':
                    return this.parseFollowEvent(baseEvent, data)
                
                case 'authorization.revoke':
                    return this.parseAuthorizationRevokeEvent(baseEvent, data)
                
                default:
                    return baseEvent
            }
        } catch (error) {
            console.error('[TikTok] Error parsing webhook payload:', error)
            return null
        }
    }

    /**
     * Map TikTok event string to our event type
     */
    private mapEventType(event: string): TikTokWebhookEventType {
        const eventMap: Record<string, TikTokWebhookEventType> = {
            'comment.create': 'comment',
            'comment.reply': 'comment.reply',
            'direct_message.create': 'direct_message',
            'follow': 'follow',
            'like': 'like',
            'share': 'share',
            'video.publish_complete': 'video.publish',
            'authorization.revoke': 'authorization.revoke',
            'user.mention': 'mention',
        }
        return eventMap[event] || 'comment'
    }

    /**
     * Parse comment webhook event
     */
    private parseCommentEvent(
        baseEvent: TikTokWebhookEvent,
        data: Record<string, unknown>
    ): TikTokWebhookEvent {
        const comment: TikTokCommentEvent = {
            commentId: data.comment_id as string || '',
            videoId: data.video_id as string || '',
            parentCommentId: data.parent_comment_id as string | undefined,
            fromOpenId: data.from_user_id as string || data.open_id as string || '',
            fromUnionId: data.union_id as string | undefined,
            fromUsername: data.from_username as string | undefined,
            fromDisplayName: data.from_display_name as string | undefined,
            fromAvatarUrl: data.from_avatar_url as string | undefined,
            message: data.text as string || data.comment_text as string || '',
            likeCount: data.like_count as number | undefined,
            replyCount: data.reply_count as number | undefined,
            isReply: !!(data.parent_comment_id),
            createdTime: data.create_time 
                ? new Date((data.create_time as number) * 1000)
                : new Date(),
        }

        return {
            ...baseEvent,
            comment,
        }
    }

    /**
     * Parse direct message webhook event
     */
    private parseDirectMessageEvent(
        baseEvent: TikTokWebhookEvent,
        data: Record<string, unknown>
    ): TikTokWebhookEvent {
        const message: TikTokParsedMessage = {
            messageId: data.message_id as string || '',
            senderId: data.sender_open_id as string || data.from_user_id as string || '',
            senderUnionId: data.sender_union_id as string | undefined,
            text: data.text as string || data.message_text as string || '',
            timestamp: data.create_time 
                ? new Date((data.create_time as number) * 1000)
                : new Date(),
            hasMedia: !!(data.media_url),
            mediaType: data.media_type as TikTokParsedMessage['mediaType'],
            mediaUrl: data.media_url as string | undefined,
            senderUsername: data.sender_username as string | undefined,
            senderDisplayName: data.sender_display_name as string | undefined,
            senderAvatarUrl: data.sender_avatar_url as string | undefined,
            rawPayload: data,
        }

        return {
            ...baseEvent,
            message,
        }
    }

    /**
     * Parse follow webhook event
     */
    private parseFollowEvent(
        baseEvent: TikTokWebhookEvent,
        data: Record<string, unknown>
    ): TikTokWebhookEvent {
        return {
            ...baseEvent,
            follow: {
                followerOpenId: data.follower_open_id as string || data.from_user_id as string || '',
                followerUsername: data.follower_username as string | undefined,
            },
        }
    }

    /**
     * Parse authorization revoke event
     */
    private parseAuthorizationRevokeEvent(
        baseEvent: TikTokWebhookEvent,
        data: Record<string, unknown>
    ): TikTokWebhookEvent {
        return {
            ...baseEvent,
            authorization: {
                openId: data.open_id as string || '',
                revokedAt: data.revoke_time 
                    ? new Date((data.revoke_time as number) * 1000)
                    : new Date(),
            },
        }
    }

    /**
     * Verify webhook signature
     * TikTok uses HMAC-SHA256 signature verification
     */
    async verifyWebhookSignature(
        signature: string | null,
        payload: string,
        timestamp?: string
    ): Promise<boolean> {
        if (!signature || !this.webhookSecret) {
            console.warn('[TikTok] Missing signature or webhook secret')
            return false
        }

        try {
            // TikTok signature format: timestamp + payload hashed with client secret
            const signatureData = timestamp ? `${timestamp}${payload}` : payload
            
            const encoder = new TextEncoder()
            const key = await crypto.subtle.importKey(
                'raw',
                encoder.encode(this.clientSecret),
                { name: 'HMAC', hash: 'SHA-256' },
                false,
                ['sign']
            )

            const signatureBytes = await crypto.subtle.sign(
                'HMAC',
                key,
                encoder.encode(signatureData)
            )

            const computedSignature = Array.from(new Uint8Array(signatureBytes))
                .map(b => b.toString(16).padStart(2, '0'))
                .join('')

            // Compare signatures (constant-time comparison)
            const signatureToCompare = signature.replace('sha256=', '')
            if (computedSignature.length !== signatureToCompare.length) {
                return false
            }

            let result = 0
            for (let i = 0; i < computedSignature.length; i++) {
                result |= computedSignature.charCodeAt(i) ^ signatureToCompare.charCodeAt(i)
            }

            return result === 0
        } catch (error) {
            console.error('[TikTok] Signature verification error:', error)
            return false
        }
    }

    // =====================================================
    // USER OPERATIONS
    // =====================================================

    /**
     * Get user profile information
     */
    async getUserProfile(openId: string): Promise<{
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
    } | null> {
        try {
            const fields = [
                'open_id', 'union_id', 'avatar_url', 'avatar_url_100',
                'display_name', 'bio_description', 'profile_deep_link',
                'is_verified', 'follower_count', 'following_count',
                'likes_count', 'video_count', 'username'
            ].join(',')

            const url = new URL(TIKTOK_API_URLS.userInfo)
            url.searchParams.set('fields', fields)

            const response = await fetch(url.toString(), {
                method: 'GET',
                headers: {
                    'Authorization': `Bearer ${this.accessToken}`,
                },
            })

            const data = await response.json() as TikTokApiResponse<{ user: TikTokUserInfoResponse }>

            if (data.error?.code && data.error.code !== 'ok') {
                console.error('[TikTok] Get user profile error:', data.error)
                return null
            }

            const user = data.data?.user
            if (!user) return null

            return {
                openId: user.open_id,
                unionId: user.union_id,
                username: user.username,
                displayName: user.display_name,
                avatarUrl: user.avatar_url,
                avatarUrl100: user.avatar_url_100,
                bioDescription: user.bio_description,
                profileDeepLink: user.profile_deep_link,
                isVerified: user.is_verified,
                followerCount: user.follower_count,
                followingCount: user.following_count,
                likesCount: user.likes_count,
                videoCount: user.video_count,
            }
        } catch (error) {
            console.error('[TikTok] Get user profile exception:', error)
            return null
        }
    }

    /**
     * Get videos for the connected account
     */
    async getVideos(cursor?: number, maxCount = 20): Promise<{
        videos: TikTokVideo[]
        cursor?: number
        hasMore: boolean
    }> {
        try {
            const url = new URL(TIKTOK_API_URLS.videoList)
            const fields = [
                'id', 'create_time', 'cover_image_url', 'share_url',
                'video_description', 'duration', 'height', 'width',
                'title', 'embed_html', 'embed_link', 'like_count',
                'comment_count', 'share_count', 'view_count'
            ].join(',')

            const response = await fetch(url.toString(), {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${this.accessToken}`,
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    max_count: Math.min(maxCount, 20),
                    cursor: cursor || 0,
                    fields: fields.split(','),
                }),
            })

            const data = await response.json() as TikTokApiResponse<{
                videos: Array<Record<string, unknown>>
                cursor?: number
                has_more?: boolean
            }>

            if (data.error?.code && data.error.code !== 'ok') {
                console.error('[TikTok] Get videos error:', data.error)
                return { videos: [], hasMore: false }
            }

            const videos: TikTokVideo[] = (data.data?.videos || []).map(v => ({
                id: v.id as string,
                createTime: new Date((v.create_time as number) * 1000),
                coverImageUrl: v.cover_image_url as string | undefined,
                shareUrl: v.share_url as string | undefined,
                videoDescription: v.video_description as string | undefined,
                duration: v.duration as number | undefined,
                height: v.height as number | undefined,
                width: v.width as number | undefined,
                title: v.title as string | undefined,
                embedHtml: v.embed_html as string | undefined,
                embedLink: v.embed_link as string | undefined,
                likeCount: v.like_count as number | undefined,
                commentCount: v.comment_count as number | undefined,
                shareCount: v.share_count as number | undefined,
                viewCount: v.view_count as number | undefined,
            }))

            return {
                videos,
                cursor: data.data?.cursor,
                hasMore: data.data?.has_more || false,
            }
        } catch (error) {
            console.error('[TikTok] Get videos exception:', error)
            return { videos: [], hasMore: false }
        }
    }

    /**
     * Get comments on a video
     */
    async getVideoComments(videoId: string, cursor?: number, maxCount = 50): Promise<{
        comments: TikTokCommentEvent[]
        cursor?: number
        hasMore: boolean
    }> {
        try {
            const url = new URL(TIKTOK_API_URLS.commentList)

            const response = await fetch(url.toString(), {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${this.accessToken}`,
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    video_id: videoId,
                    max_count: Math.min(maxCount, 50),
                    cursor: cursor || 0,
                }),
            })

            const data = await response.json() as TikTokApiResponse<{
                comments: Array<Record<string, unknown>>
                cursor?: number
                has_more?: boolean
            }>

            if (data.error?.code && data.error.code !== 'ok') {
                console.error('[TikTok] Get comments error:', data.error)
                return { comments: [], hasMore: false }
            }

            const comments: TikTokCommentEvent[] = (data.data?.comments || []).map(c => ({
                commentId: c.id as string || c.comment_id as string || '',
                videoId: videoId,
                parentCommentId: c.parent_comment_id as string | undefined,
                fromOpenId: c.user_id as string || c.owner_id as string || '',
                fromUsername: c.owner_username as string | undefined,
                fromDisplayName: c.owner_nickname as string | undefined,
                fromAvatarUrl: c.owner_avatar_url as string | undefined,
                message: c.text as string || '',
                likeCount: c.like_count as number | undefined,
                replyCount: c.reply_count as number | undefined,
                isReply: !!(c.parent_comment_id),
                createdTime: c.create_time 
                    ? new Date((c.create_time as number) * 1000)
                    : new Date(),
            }))

            return {
                comments,
                cursor: data.data?.cursor,
                hasMore: data.data?.has_more || false,
            }
        } catch (error) {
            console.error('[TikTok] Get comments exception:', error)
            return { comments: [], hasMore: false }
        }
    }

    // =====================================================
    // TOKEN MANAGEMENT
    // =====================================================

    /**
     * Refresh the access token
     */
    async refreshAccessToken(): Promise<{
        accessToken: string
        refreshToken: string
        expiresIn: number
        refreshExpiresIn: number
    }> {
        if (!this.refreshToken) {
            throw new Error('No refresh token available')
        }

        const response = await fetch(TIKTOK_API_URLS.auth, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/x-www-form-urlencoded',
            },
            body: new URLSearchParams({
                client_key: this.clientKey,
                client_secret: this.clientSecret,
                grant_type: 'refresh_token',
                refresh_token: this.refreshToken,
            }),
        })

        const data = await response.json() as TikTokApiResponse<{
            access_token: string
            refresh_token: string
            expires_in: number
            refresh_expires_in: number
        }>

        if (data.error?.code && data.error.code !== 'ok') {
            throw new Error(data.error.message || 'Failed to refresh token')
        }

        // Update internal state
        this.accessToken = data.data.access_token
        this.refreshToken = data.data.refresh_token
        this.tokenExpiresAt = new Date(Date.now() + data.data.expires_in * 1000)

        return {
            accessToken: data.data.access_token,
            refreshToken: data.data.refresh_token,
            expiresIn: data.data.expires_in,
            refreshExpiresIn: data.data.refresh_expires_in,
        }
    }

    /**
     * Check if token is expired or about to expire (within 5 minutes)
     */
    isTokenExpired(): boolean {
        if (!this.tokenExpiresAt) return false
        const bufferMs = 5 * 60 * 1000 // 5 minutes buffer
        return Date.now() >= this.tokenExpiresAt.getTime() - bufferMs
    }

    // =====================================================
    // HEALTH CHECK
    // =====================================================

    /**
     * Check connection health
     */
    async checkHealth(): Promise<{
        healthy: boolean
        error?: string
        username?: string
        displayName?: string
    }> {
        try {
            // Try to get user info to validate token
            const profile = await this.getUserProfile(this.openId || '')
            
            if (profile) {
                return {
                    healthy: true,
                    username: profile.username,
                    displayName: profile.displayName,
                }
            }

            return {
                healthy: false,
                error: 'Unable to fetch user profile',
            }
        } catch (error) {
            return {
                healthy: false,
                error: error instanceof Error ? error.message : 'Unknown error',
            }
        }
    }
}
