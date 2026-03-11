/**
 * Messenger Providers Module
 * 
 * Main export file for messenger provider functionality.
 * Import from this file for clean imports.
 * 
 * @example
 * ```typescript
 * import {
 *   createMessengerProvider,
 *   createMessengerProviderFromChannelConfig,
 *   MESSENGER_FALLBACK_MESSAGES,
 *   type MessengerProvider,
 *   type MessengerWebhookEvent,
 * } from '../_shared/messenger-providers/mod.ts'
 * ```
 */

// Types
export type {
    MessengerProviderType,
    MessengerParsedMessage,
    MessengerSendResult,
    MessengerWebhookEventType,
    MessengerWebhookEvent,
    FacebookCommentEvent,
    MessengerProvider,
    MessengerBaseConfig,
    MetaMessengerConfig,
    MessengerProviderConfig,
} from './types.ts'

// Utilities
export {
    sanitizeMessengerContent,
    MESSENGER_FALLBACK_MESSAGES,
    MESSENGER_MESSAGING_WINDOWS,
    isWithinMessagingWindow,
    canUseHumanAgentTag,
} from './types.ts'

// Factory
export {
    createMessengerProvider,
    createMessengerProviderFromChannelConfig,
    isMessengerProviderSupported,
    getImplementedMessengerProviders,
    MESSENGER_PROVIDER_FEATURES,
} from './factory.ts'

// Provider implementations (in case direct access is needed)
export { MetaMessengerProvider } from './meta-messenger.ts'
