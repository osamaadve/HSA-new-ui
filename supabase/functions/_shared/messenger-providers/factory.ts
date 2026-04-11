/**
 * Messenger Provider Factory
 * 
 * Creates the appropriate Messenger provider based on configuration.
 * This is the main entry point for getting a provider instance.
 */

import {
    MessengerProvider,
    MessengerProviderConfig,
    MessengerProviderType,
    MetaMessengerConfig,
} from './types.ts'
import { MetaMessengerProvider } from './meta-messenger.ts'

/**
 * Create a Messenger provider instance from configuration
 * 
 * @param config Provider configuration
 * @returns MessengerProvider instance
 * @throws Error if provider type is not supported
 * 
 * @example
 * ```typescript
 * const provider = createMessengerProvider({
 *   providerType: 'meta_messenger',
 *   pageId: '123456789',
 *   pageAccessToken: 'your-token',
 *   verifyToken: 'your-verify-token',
 * })
 * 
 * await provider.sendTextMessage('recipient-psid', 'Hello!')
 * ```
 */
export function createMessengerProvider(config: MessengerProviderConfig): MessengerProvider {
    switch (config.providerType) {
        case 'meta_messenger':
            return new MetaMessengerProvider(config as MetaMessengerConfig)

        default:
            throw new Error(`Unknown Messenger provider type: ${(config as MessengerProviderConfig).providerType}`)
    }
}

/**
 * Create a provider from tenant's messaging channel configuration
 * 
 * @param channelConfig The messaging_channels row from database
 * @returns MessengerProvider instance or null if not configured
 */
export function createMessengerProviderFromChannelConfig(channelConfig: {
    provider_type: MessengerProviderType
    config: Record<string, unknown>
    webhook_secret?: string
}): MessengerProvider | null {
    const { provider_type, config, webhook_secret } = channelConfig

    try {
        // Normalize provider_type: treat any meta-based type (including incorrect 'waha') as meta_messenger
        // if the config has page_id and either page_access_token or system_user_access_token
        const hasValidToken = config.page_access_token || config.system_user_access_token
        const effectiveProviderType = provider_type === 'meta_messenger' ||
            (config.page_id && hasValidToken)
            ? 'meta_messenger'
            : provider_type

        switch (effectiveProviderType) {
            case 'meta_messenger': {
                // Token hierarchy: page_access_token takes priority over system_user_access_token
                // NPE (New Pages Experience) requires page_access_token
                // Classic Pages can use system_user_access_token directly
                const pageAccessToken = config.page_access_token as string || ''
                const systemUserAccessToken = config.system_user_access_token as string || ''
                const effectiveToken = pageAccessToken || systemUserAccessToken

                const metaConfig: MetaMessengerConfig = {
                    providerType: 'meta_messenger',
                    pageId: config.page_id as string || '',
                    pageAccessToken: effectiveToken,
                    systemUserAccessToken: systemUserAccessToken,
                    // IMPORTANT: appSecret is the Facebook App Secret (for HMAC signature verification).
                    // It must come from config.app_secret ONLY — NOT from webhook_secret.
                    // webhook_secret in the DB is the verify token (used for GET challenge), not the app secret.
                    appSecret: config.app_secret as string || '',
                    verifyToken: config.verify_token as string || webhook_secret as string || 'suppra_messenger_verify',
                }

                if (!metaConfig.pageId || !effectiveToken) {
                    console.warn('Messenger config incomplete:', {
                        hasPageId: !!metaConfig.pageId,
                        hasPageAccessToken: !!pageAccessToken,
                        hasSystemUserToken: !!systemUserAccessToken,
                    })
                    return null
                }

                if (provider_type !== 'meta_messenger') {
                    console.warn(`[Messenger] provider_type is '${provider_type}' but config has page_id — treating as meta_messenger. Fix the DB!`)
                }

                return new MetaMessengerProvider(metaConfig)
            }

            default:
                console.warn(`Unknown Messenger provider type: ${provider_type}`)
                return null
        }
    } catch (error) {
        console.error('Error creating Messenger provider from config:', error)
        return null
    }
}

/**
 * Check if a provider type is supported
 */
export function isMessengerProviderSupported(providerType: string): providerType is MessengerProviderType {
    return ['meta_messenger'].includes(providerType)
}

/**
 * Get list of implemented providers
 */
export function getImplementedMessengerProviders(): MessengerProviderType[] {
    return ['meta_messenger']
}

/**
 * Provider feature support matrix
 */
export const MESSENGER_PROVIDER_FEATURES = {
    meta_messenger: {
        textMessages: true,
        quickReplies: true,
        buttonTemplates: true,
        genericTemplates: true,
        mediaMessages: true,
        webhookSignature: true,
        senderProfile: true,
        humanAgentTag: true,
    },
} as const
