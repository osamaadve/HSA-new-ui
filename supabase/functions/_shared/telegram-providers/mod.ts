/**
 * Telegram Providers Module
 * 
 * Main export file for telegram provider functionality.
 * Import from this file for clean imports.
 * 
 * @example
 * ```typescript
 * import {
 *   createTelegramProvider,
 *   createTelegramProviderFromChannelConfig,
 *   TELEGRAM_FALLBACK_MESSAGES,
 *   type TelegramProvider,
 *   type TelegramWebhookEvent,
 * } from '../_shared/telegram-providers/mod.ts'
 * ```
 */

// Types
export type {
    TelegramProviderType,
    TelegramParsedMessage,
    TelegramSendResult,
    TelegramWebhookEventType,
    TelegramWebhookEvent,
    TelegramProvider,
    TelegramBaseConfig,
    TelegramBotConfig,
    TelegramProviderConfig,
} from './types.ts'

// Utilities
export {
    sanitizeTelegramContent,
    TELEGRAM_FALLBACK_MESSAGES,
} from './types.ts'

// Factory
export {
    createTelegramProvider,
    createTelegramProviderFromChannelConfig,
    isTelegramProviderSupported,
    getImplementedTelegramProviders,
    TELEGRAM_PROVIDER_FEATURES,
} from './factory.ts'

// Provider implementations (in case direct access is needed)
export { TelegramBotProvider } from './telegram-bot.ts'
