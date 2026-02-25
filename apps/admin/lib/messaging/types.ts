/**
 * Messaging Provider Types
 * 
 * Provider-agnostic interface for WhatsApp, SMS, Telegram, etc.
 * Implement this interface for each provider (Twilio, Meta, etc.)
 */

// Supported channel types
export type ChannelType = 'whatsapp' | 'sms' | 'telegram' | 'messenger'

// Supported providers
export type ProviderType = 'twilio' | 'meta' | 'messagebird' | 'vonage' | 'custom'

// Incoming message from any channel
export interface IncomingMessage {
  // Message info
  messageId: string
  content: string
  timestamp: Date
  
  // Sender info
  from: string  // Phone number or user ID
  fromName?: string
  
  // Channel info
  channel: ChannelType
  provider: ProviderType
  
  // Attachments
  attachments?: MessageAttachment[]
  
  // Raw payload for debugging
  rawPayload?: unknown
}

export interface MessageAttachment {
  type: 'image' | 'document' | 'audio' | 'video'
  url: string
  mimeType?: string
  filename?: string
}

// Outgoing message to any channel
export interface OutgoingMessage {
  to: string  // Phone number or user ID
  content: string
  channel: ChannelType
  
  // Optional
  attachments?: MessageAttachment[]
  replyToMessageId?: string
}

// Response from sending a message
export interface SendResult {
  success: boolean
  messageId?: string
  error?: string
}

// Provider configuration
export interface ProviderConfig {
  provider: ProviderType
  channel: ChannelType
  isEnabled: boolean
  
  // Provider-specific settings (stored encrypted)
  config: {
    // Twilio
    accountSid?: string
    authToken?: string
    phoneNumber?: string
    
    // Meta/WhatsApp
    accessToken?: string
    phoneNumberId?: string
    verifyToken?: string
    
    // Generic
    apiKey?: string
    apiSecret?: string
    webhookUrl?: string
  }
}

// Provider adapter interface
export interface MessagingProvider {
  // Provider info
  name: ProviderType
  supportedChannels: ChannelType[]
  
  // Parse incoming webhook
  parseWebhook(request: Request): Promise<IncomingMessage | null>
  
  // Verify webhook signature
  verifyWebhook(request: Request, secret: string): Promise<boolean>
  
  // Send outgoing message
  sendMessage(message: OutgoingMessage, config: ProviderConfig): Promise<SendResult>
}

// Webhook verification challenge (for Meta)
export interface WebhookChallenge {
  mode: 'subscribe'
  challenge: string
  verifyToken: string
}
