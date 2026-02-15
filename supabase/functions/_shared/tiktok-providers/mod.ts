/**
 * TikTok Providers Module
 * 
 * Re-exports all TikTok provider functionality for easy importing.
 * 
 * @example
 * ```typescript
 * import { 
 *   createTikTokProvider, 
 *   TikTokProvider, 
 *   TikTokWebhookEvent 
 * } from '../_shared/tiktok-providers/mod.ts'
 * ```
 */

// Types
export type {
    TikTokProviderType,
    TikTokParsedMessage,
    TikTokSendResult,
    TikTokWebhookEventType,
    TikTokWebhookEvent,
    TikTokCommentEvent,
    TikTokProvider,
    TikTokVideo,
    TikTokBaseConfig,
    TikTokBusinessConfig,
    TikTokProviderConfig,
    TikTokApiResponse,
    TikTokTokenResponse,
    TikTokUserInfoResponse,
} from './types.ts'

// Utility functions and constants
export {
    sanitizeTikTokContent,
    formatTikTokUsername,
    TIKTOK_FALLBACK_MESSAGES,
    TIKTOK_API_URLS,
    TIKTOK_SCOPES,
    TIKTOK_RATE_LIMITS,
} from './types.ts'

// Provider implementation
export { TikTokBusinessProvider } from './tiktok-business.ts'

// Factory functions
export {
    createTikTokProvider,
    createTikTokProviderFromChannelConfig,
    isTikTokProviderSupported,
    getImplementedTikTokProviders,
    TIKTOK_PROVIDER_FEATURES,
    getTikTokAuthUrl,
    exchangeTikTokCode,
} from './factory.ts'
