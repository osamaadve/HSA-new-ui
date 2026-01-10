/**
 * WhatsApp Provider Factory
 * 
 * Creates the appropriate WhatsApp provider based on configuration.
 * This is the main entry point for getting a provider instance.
 */

import {
    WhatsAppProvider,
    ProviderConfig,
    ProviderType,
    WAHAConfig,
    MetaCloudConfig,
    TwilioConfig,
} from './types.ts'
import { WAHAProvider } from './waha.ts'
import { MetaCloudProvider } from './meta.ts'
import { TwilioProvider } from './twilio.ts'

/**
 * Create a WhatsApp provider instance from configuration
 * 
 * @param config Provider configuration (type determines which provider to create)
 * @returns WhatsAppProvider instance
 * @throws Error if provider type is not supported
 * 
 * @example
 * ```typescript
 * const provider = createProvider({
 *   providerType: 'waha',
 *   serverUrl: 'https://waha.example.com',
 *   apiKey: 'your-api-key',
 *   sessionName: 'tenant_acme',
 * })
 * 
 * await provider.sendTextMessage('+966501234567', 'Hello!')
 * ```
 */
export function createProvider(config: ProviderConfig): WhatsAppProvider {
    switch (config.providerType) {
        case 'waha':
            return new WAHAProvider(config as WAHAConfig)

        case 'meta_cloud': {
            const metaConfig = config as MetaCloudConfig
            return new MetaCloudProvider(metaConfig)
        }

        case 'twilio': {
            const twilioConfig = config as TwilioConfig
            return new TwilioProvider(twilioConfig)
        }

        case '360dialog':
        case 'vonage':
            throw new Error(`Provider ${config.providerType} not yet implemented.`)

        default:
            throw new Error(`Unknown provider type: ${(config as ProviderConfig).providerType}`)
    }
}

/**
 * Create a provider from tenant's messaging channel configuration
 * 
 * @param channelConfig The messaging_channels row from database
 * @returns WhatsAppProvider instance or null if not configured
 */
export function createProviderFromChannelConfig(channelConfig: {
    provider_type: ProviderType
    config: Record<string, unknown>
    session_name?: string
    webhook_secret?: string
}): WhatsAppProvider | null {
    const { provider_type, config, session_name, webhook_secret } = channelConfig

    try {
        switch (provider_type) {
            case 'waha': {
                const wahaConfig: WAHAConfig = {
                    providerType: 'waha',
                    serverUrl: config.waha_server_url as string || '',
                    apiKey: config.waha_api_key as string || '',
                    sessionName: session_name || config.waha_session_name as string || '',
                    webhookSecret: webhook_secret,
                }

                if (!wahaConfig.serverUrl || !wahaConfig.apiKey || !wahaConfig.sessionName) {
                    console.warn('WAHA config incomplete:', {
                        hasServerUrl: !!wahaConfig.serverUrl,
                        hasApiKey: !!wahaConfig.apiKey,
                        hasSession: !!wahaConfig.sessionName
                    })
                    return null
                }

                return new WAHAProvider(wahaConfig)
            }

            case 'meta_cloud': {
                const metaConfig: MetaCloudConfig = {
                    providerType: 'meta_cloud',
                    phoneNumberId: config.phone_number_id as string || '',
                    accessToken: config.access_token as string || '',
                    businessAccountId: config.business_account_id as string || '',
                    verifyToken: config.verify_token as string || 'hsa_whatsapp_verify',
                    webhookSecret: webhook_secret,
                }

                if (!metaConfig.phoneNumberId || !metaConfig.accessToken) {
                    console.warn('Meta config incomplete')
                    return null
                }

                return new MetaCloudProvider(metaConfig)
            }

            case 'twilio': {
                const twilioConfig: TwilioConfig = {
                    providerType: 'twilio',
                    accountSid: config.account_sid as string || '',
                    authToken: config.auth_token as string || '',
                    fromNumber: config.from_number as string || '',
                    webhookSecret: webhook_secret,
                }

                if (!twilioConfig.accountSid || !twilioConfig.authToken || !twilioConfig.fromNumber) {
                    console.warn('Twilio config incomplete')
                    return null
                }

                return new TwilioProvider(twilioConfig)
            }

            default:
                console.warn(`Unknown provider type: ${provider_type}`)
                return null
        }
    } catch (error) {
        console.error('Error creating provider from config:', error)
        return null
    }
}

/**
 * Get provider configuration from environment variables
 * Used for default/fallback configuration
 */
export function getProviderFromEnv(): WhatsAppProvider | null {
    const wahaUrl = Deno.env.get('WAHA_DEFAULT_URL')
    const wahaApiKey = Deno.env.get('WAHA_DEFAULT_API_KEY')
    const wahaSession = Deno.env.get('WAHA_DEFAULT_SESSION') || 'default'
    const webhookSecret = Deno.env.get('WAHA_WEBHOOK_SECRET')

    if (wahaUrl && wahaApiKey) {
        return new WAHAProvider({
            providerType: 'waha',
            serverUrl: wahaUrl,
            apiKey: wahaApiKey,
            sessionName: wahaSession,
            webhookSecret,
        })
    }

    console.warn('No WhatsApp provider configured in environment')
    return null
}

/**
 * Check if a provider type is supported
 */
export function isProviderSupported(providerType: string): providerType is ProviderType {
    return ['waha', 'meta_cloud', 'twilio', '360dialog', 'vonage'].includes(providerType)
}

/**
 * Get list of implemented providers
 */
export function getImplementedProviders(): ProviderType[] {
    return ['waha', 'meta_cloud', 'twilio']
}

/**
 * Provider feature support matrix
 */
export const PROVIDER_FEATURES = {
    waha: {
        textMessages: true,
        templateMessages: false,
        mediaMessages: false, // Phase 2
        sessionManagement: true,
        qrCodeAuth: true,
        webhookSignature: true,
    },
    meta_cloud: {
        textMessages: true,
        templateMessages: true,
        mediaMessages: true,
        sessionManagement: false, // Not needed
        qrCodeAuth: false,
        webhookSignature: true,
    },
    twilio: {
        textMessages: true,
        templateMessages: true,
        mediaMessages: true,
        sessionManagement: false,
        qrCodeAuth: false,
        webhookSignature: true,
    },
} as const
