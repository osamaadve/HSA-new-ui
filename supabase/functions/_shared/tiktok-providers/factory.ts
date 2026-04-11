/**
 * TikTok Provider Factory
 * 
 * Creates the appropriate TikTok provider based on configuration.
 * This is the main entry point for getting a provider instance.
 */

import {
    TikTokProvider,
    TikTokProviderConfig,
    TikTokProviderType,
    TikTokBusinessConfig,
} from './types.ts'
import { TikTokBusinessProvider } from './tiktok-business.ts'

/**
 * Create a TikTok provider instance from configuration
 * 
 * @param config Provider configuration
 * @returns TikTokProvider instance
 * @throws Error if provider type is not supported
 * 
 * @example
 * ```typescript
 * const provider = createTikTokProvider({
 *   providerType: 'tiktok_business',
 *   clientKey: 'your-client-key',
 *   clientSecret: 'your-client-secret',
 *   accessToken: 'your-access-token',
 * })
 * 
 * await provider.replyToComment('video-id', 'comment-id', 'Thanks!')
 * ```
 */
export function createTikTokProvider(config: TikTokProviderConfig): TikTokProvider {
    switch (config.providerType) {
        case 'tiktok_business':
            return new TikTokBusinessProvider(config as TikTokBusinessConfig)

        default:
            throw new Error(`Unknown TikTok provider type: ${(config as TikTokProviderConfig).providerType}`)
    }
}

/**
 * Create a provider from tenant's messaging channel configuration
 * 
 * @param channelConfig The messaging_channels row from database
 * @returns TikTokProvider instance or null if not configured
 */
export function createTikTokProviderFromChannelConfig(channelConfig: {
    provider_type: TikTokProviderType
    config: Record<string, unknown>
    webhook_secret?: string
}): TikTokProvider | null {
    const { provider_type, config, webhook_secret } = channelConfig

    try {
        switch (provider_type) {
            case 'tiktok_business': {
                const tiktokConfig: TikTokBusinessConfig = {
                    providerType: 'tiktok_business',
                    clientKey: config.client_key as string || '',
                    clientSecret: config.client_secret as string || '',
                    accessToken: config.access_token as string || '',
                    refreshToken: config.refresh_token as string | undefined,
                    tokenExpiresAt: config.token_expires_at 
                        ? new Date(config.token_expires_at as string)
                        : undefined,
                    businessId: config.business_id as string | undefined,
                    openId: config.open_id as string | undefined,
                    webhookSecret: webhook_secret,
                }

                if (!tiktokConfig.clientKey || !tiktokConfig.accessToken) {
                    console.warn('[TikTok] Config incomplete:', {
                        hasClientKey: !!tiktokConfig.clientKey,
                        hasAccessToken: !!tiktokConfig.accessToken,
                    })
                    return null
                }

                return new TikTokBusinessProvider(tiktokConfig)
            }

            default:
                console.warn(`Unknown TikTok provider type: ${provider_type}`)
                return null
        }
    } catch (error) {
        console.error('Error creating TikTok provider from config:', error)
        return null
    }
}

/**
 * Check if a provider type is supported
 */
export function isTikTokProviderSupported(providerType: string): providerType is TikTokProviderType {
    return ['tiktok_business'].includes(providerType)
}

/**
 * Get list of implemented providers
 */
export function getImplementedTikTokProviders(): TikTokProviderType[] {
    return ['tiktok_business']
}

/**
 * Provider feature support matrix
 */
export const TIKTOK_PROVIDER_FEATURES = {
    tiktok_business: {
        directMessages: false,     // Limited availability - requires approval
        commentReplies: true,      // Available with comment.list.manage scope
        webhooks: true,            // Webhook support for events
        userProfile: true,         // User info retrieval
        videoList: true,           // List videos
        commentList: true,         // List comments
        tokenRefresh: true,        // OAuth token refresh
    },
} as const

/**
 * Get OAuth authorization URL for TikTok
 * 
 * @param clientKey TikTok app client key
 * @param redirectUri OAuth redirect URI
 * @param scopes Requested scopes
 * @param state CSRF state parameter
 */
export function getTikTokAuthUrl(
    clientKey: string,
    redirectUri: string,
    scopes: string[],
    state: string
): string {
    const baseUrl = 'https://www.tiktok.com/v2/auth/authorize/'
    const params = new URLSearchParams({
        client_key: clientKey,
        response_type: 'code',
        scope: scopes.join(','),
        redirect_uri: redirectUri,
        state: state,
    })
    
    return `${baseUrl}?${params.toString()}`
}

/**
 * Exchange authorization code for access token
 * 
 * @param clientKey TikTok app client key
 * @param clientSecret TikTok app client secret
 * @param code Authorization code from OAuth callback
 * @param redirectUri OAuth redirect URI (must match the one used in auth URL)
 */
export async function exchangeTikTokCode(
    clientKey: string,
    clientSecret: string,
    code: string,
    redirectUri: string
): Promise<{
    accessToken: string
    refreshToken: string
    openId: string
    expiresIn: number
    refreshExpiresIn: number
    scope: string
    tokenType: string
}> {
    const response = await fetch('https://open.tiktokapis.com/v2/oauth/token/', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: new URLSearchParams({
            client_key: clientKey,
            client_secret: clientSecret,
            code: code,
            grant_type: 'authorization_code',
            redirect_uri: redirectUri,
        }),
    })

    const data = await response.json()

    if (data.error?.code && data.error.code !== 'ok') {
        throw new Error(data.error.message || 'Failed to exchange code for token')
    }

    return {
        accessToken: data.access_token,
        refreshToken: data.refresh_token,
        openId: data.open_id,
        expiresIn: data.expires_in,
        refreshExpiresIn: data.refresh_expires_in,
        scope: data.scope,
        tokenType: data.token_type,
    }
}
