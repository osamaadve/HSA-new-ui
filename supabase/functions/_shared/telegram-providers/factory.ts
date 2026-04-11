/**
 * Telegram Provider Factory
 * 
 * Creates the appropriate Telegram provider based on configuration.
 * This is the main entry point for getting a provider instance.
 */

import {
    TelegramProvider,
    TelegramProviderConfig,
    TelegramProviderType,
    TelegramBotConfig,
} from './types.ts'
import { TelegramBotProvider } from './telegram-bot.ts'

/**
 * Create a Telegram provider instance from configuration
 * 
 * @param config Provider configuration
 * @returns TelegramProvider instance
 * @throws Error if provider type is not supported
 * 
 * @example
 * ```typescript
 * const provider = createTelegramProvider({
 *   providerType: 'telegram_bot',
 *   botToken: 'your-bot-token',
 *   secretToken: 'your-secret-token',
 * })
 * 
 * await provider.sendTextMessage('chat-id', 'Hello!')
 * ```
 */
export function createTelegramProvider(config: TelegramProviderConfig): TelegramProvider {
    switch (config.providerType) {
        case 'telegram_bot':
            return new TelegramBotProvider(config as TelegramBotConfig)

        default:
            throw new Error(`Unknown Telegram provider type: ${(config as TelegramProviderConfig).providerType}`)
    }
}

/**
 * Create a provider from tenant's messaging channel configuration
 * 
 * @param channelConfig The messaging_channels row from database
 * @returns TelegramProvider instance or null if not configured
 */
export function createTelegramProviderFromChannelConfig(channelConfig: {
    provider_type: TelegramProviderType
    config: Record<string, unknown>
    webhook_secret?: string
}): TelegramProvider | null {
    const { provider_type, config, webhook_secret } = channelConfig

    try {
        switch (provider_type) {
            case 'telegram_bot': {
                const botConfig: TelegramBotConfig = {
                    providerType: 'telegram_bot',
                    botToken: config.bot_token as string || '',
                    secretToken: webhook_secret || '',
                    botUsername: config.bot_username as string || '',
                }

                if (!botConfig.botToken) {
                    console.warn('Telegram config incomplete:', {
                        hasBotToken: !!botConfig.botToken,
                    })
                    return null
                }

                return new TelegramBotProvider(botConfig)
            }

            default:
                console.warn(`Unknown Telegram provider type: ${provider_type}`)
                return null
        }
    } catch (error) {
        console.error('Error creating Telegram provider from config:', error)
        return null
    }
}

/**
 * Check if a provider type is supported
 */
export function isTelegramProviderSupported(providerType: string): providerType is TelegramProviderType {
    return ['telegram_bot'].includes(providerType)
}

/**
 * Get list of implemented providers
 */
export function getImplementedTelegramProviders(): TelegramProviderType[] {
    return ['telegram_bot']
}

/**
 * Provider feature support matrix
 */
export const TELEGRAM_PROVIDER_FEATURES = {
    telegram_bot: {
        textMessages: true,
        replyKeyboard: true,
        inlineKeyboard: true,
        mediaMessages: true,
        chatActions: true,
        callbackQueries: true,
        commands: true,
        noMessagingWindow: true,
    },
} as const
