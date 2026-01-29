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
        switch (provider_type) {
            case 'meta_messenger': {
                const metaConfig: MetaMessengerConfig = {
                    providerType: 'meta_messenger',
                    pageId: config.page_id as string || '',
                    pageAccessToken: config.page_access_token as string || '',
                    appSecret: config.app_secret as string || webhook_secret || '',
                    verifyToken: config.verify_token as string || 'suppra_messenger_verify',
                }

                if (!metaConfig.pageId || !metaConfig.pageAccessToken) {
                    console.warn('Messenger config incomplete:', {
                        hasPageId: !!metaConfig.pageId,
                        hasToken: !!metaConfig.pageAccessToken,
                    })
                    return null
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
    },
} as const
