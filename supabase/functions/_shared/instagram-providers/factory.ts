/**
 * Instagram Provider Factory
 * 
 * Creates the appropriate Instagram provider based on configuration.
 * This is the main entry point for getting a provider instance.
 */

import {
    InstagramProvider,
    InstagramProviderConfig,
    InstagramProviderType,
    MetaInstagramConfig,
} from './types.ts'
import { MetaInstagramProvider } from './meta-instagram.ts'

/**
 * Create an Instagram provider instance from configuration
 * 
 * @param config Provider configuration
 * @returns InstagramProvider instance
 * @throws Error if provider type is not supported
 * 
 * @example
 * ```typescript
 * const provider = createInstagramProvider({
 *   providerType: 'meta_instagram',
 *   instagramBusinessAccountId: '17841400000000000',
 *   pageAccessToken: 'your-token',
 *   verifyToken: 'your-verify-token',
 * })
 * 
 * await provider.sendTextMessage('recipient-igsid', 'Hello!')
 * ```
 */
export function createInstagramProvider(config: InstagramProviderConfig): InstagramProvider {
    switch (config.providerType) {
        case 'meta_instagram':
            return new MetaInstagramProvider(config as MetaInstagramConfig)

        default:
            throw new Error(`Unknown Instagram provider type: ${(config as InstagramProviderConfig).providerType}`)
    }
}

/**
 * Create a provider from tenant's messaging channel configuration
 * 
 * @param channelConfig The messaging_channels row from database
 * @returns InstagramProvider instance or null if not configured
 */
export function createInstagramProviderFromChannelConfig(channelConfig: {
    provider_type: InstagramProviderType
    config: Record<string, unknown>
    webhook_secret?: string
}): InstagramProvider | null {
    const { provider_type, config, webhook_secret } = channelConfig

    try {
        switch (provider_type) {
            case 'meta_instagram': {
                const metaConfig: MetaInstagramConfig = {
                    providerType: 'meta_instagram',
                    instagramBusinessAccountId: config.instagram_business_account_id as string || '',
                    // facebook_page_id is the Page ID used for Graph API calls (/{page-id}/messages)
                    // instagram_business_account_id is used for webhook tenant lookup (entry[0].id)
                    // These are TWO DIFFERENT IDs — both must be stored in config
                    facebookPageId: config.facebook_page_id as string || undefined,
                    pageAccessToken: config.page_access_token as string || '',
                    appSecret: config.app_secret as string || '',
                    verifyToken: config.verify_token as string || webhook_secret as string || 'suppra_instagram_verify',
                }

                if (!metaConfig.instagramBusinessAccountId || !metaConfig.pageAccessToken) {
                    console.warn('[Instagram] Config incomplete:', {
                        hasAccountId: !!metaConfig.instagramBusinessAccountId,
                        hasToken: !!metaConfig.pageAccessToken,
                    })
                    return null
                }

                return new MetaInstagramProvider(metaConfig)
            }

            default:
                console.warn(`Unknown Instagram provider type: ${provider_type}`)
                return null
        }
    } catch (error) {
        console.error('Error creating Instagram provider from config:', error)
        return null
    }
}

/**
 * Check if a provider type is supported
 */
export function isInstagramProviderSupported(providerType: string): providerType is InstagramProviderType {
    return ['meta_instagram'].includes(providerType)
}

/**
 * Get list of implemented providers
 */
export function getImplementedInstagramProviders(): InstagramProviderType[] {
    return ['meta_instagram']
}

/**
 * Provider feature support matrix
 */
export const INSTAGRAM_PROVIDER_FEATURES = {
    meta_instagram: {
        textMessages: true,
        quickReplies: true,
        genericTemplates: true,
        mediaMessages: true,
        privateReplies: true,
        storyMentions: true,
        storyReplies: true,
        webhookSignature: true,
        senderProfile: true,
        humanAgentTag: true,
    },
} as const
