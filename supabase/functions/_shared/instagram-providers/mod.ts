/**
 * Instagram Providers Module
 * 
 * Main export file for Instagram provider functionality.
 * Import from this file for clean imports.
 * 
 * @example
 * ```typescript
 * import {
 *   createInstagramProvider,
 *   createInstagramProviderFromChannelConfig,
 *   INSTAGRAM_FALLBACK_MESSAGES,
 *   type InstagramProvider,
 *   type InstagramWebhookEvent,
 * } from '../_shared/instagram-providers/mod.ts'
 * ```
 */

// Types
export type {
    InstagramProviderType,
    InstagramParsedMessage,
    InstagramSendResult,
    InstagramWebhookEventType,
    InstagramWebhookEvent,
    InstagramComment,
    InstagramProvider,
    InstagramBaseConfig,
    MetaInstagramConfig,
    InstagramProviderConfig,
} from './types.ts'

// Constants
export {
    INSTAGRAM_RATE_LIMITS,
    INSTAGRAM_MESSAGING_WINDOWS,
} from './types.ts'

// Utilities
export {
    sanitizeInstagramContent,
    INSTAGRAM_FALLBACK_MESSAGES,
    isWithinMessagingWindow,
    canUseHumanAgentTag,
} from './types.ts'

// Factory
export {
    createInstagramProvider,
    createInstagramProviderFromChannelConfig,
    isInstagramProviderSupported,
    getImplementedInstagramProviders,
    INSTAGRAM_PROVIDER_FEATURES,
} from './factory.ts'

// Provider implementations (in case direct access is needed)
export { MetaInstagramProvider } from './meta-instagram.ts'
