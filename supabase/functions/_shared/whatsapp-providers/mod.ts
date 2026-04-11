/**
 * WhatsApp Providers - Main Export
 * 
 * This module provides a unified interface for WhatsApp messaging
 * with support for multiple providers (WAHA, Meta Cloud API, Twilio, etc.)
 * 
 * @example
 * ```typescript
 * import { 
 *   createProvider, 
 *   createProviderFromChannelConfig,
 *   normalizePhoneNumber,
 *   sanitizeMessageContent,
 *   FALLBACK_MESSAGES
 * } from '../_shared/whatsapp-providers/mod.ts'
 * 
 * // Create provider from config
 * const provider = createProvider({
 *   providerType: 'waha',
 *   serverUrl: 'https://waha.example.com',
 *   apiKey: 'your-api-key',
 *   sessionName: 'tenant_acme',
 * })
 * 
 * // Send a message
 * const result = await provider.sendTextMessage('+966501234567', 'Hello!')
 * 
 * // Parse incoming webhook
 * const event = provider.parseWebhookPayload(webhookBody)
 * if (event?.type === 'message') {
 *   console.log('Received:', event.message.text)
 * }
 * ```
 */

// Export all types
export type {
    ProviderType,
    WhatsAppProvider,
    ParsedMessage,
    SendResult,
    SessionStatus,
    SessionResult,
    WebhookEvent,
    WebhookEventType,
    BaseProviderConfig,
    WAHAConfig,
    MetaCloudConfig,
    TwilioConfig,
    ProviderConfig,
} from './types.ts'

// Export utility functions
export {
    normalizePhoneNumber,
    isValidPhoneNumber,
    sanitizeMessageContent,
    FALLBACK_MESSAGES,
} from './types.ts'

// Export provider implementations
export { WAHAProvider, createWAHAProvider } from './waha.ts'
export { MetaCloudProvider } from './meta.ts'
export { TwilioProvider } from './twilio.ts'

// Export factory functions
export {
    createProvider,
    createProviderFromChannelConfig,
    getProviderFromEnv,
    isProviderSupported,
    getImplementedProviders,
    PROVIDER_FEATURES,
} from './factory.ts'
