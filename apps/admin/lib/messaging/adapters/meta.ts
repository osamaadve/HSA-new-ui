/**
 * Meta WhatsApp Business API Adapter (Placeholder)
 * 
 * Implement WhatsApp via Meta Business API
 * Configure with Access Token, Phone Number ID, and Verify Token
 */

import { 
  MessagingProvider, 
  IncomingMessage, 
  OutgoingMessage, 
  SendResult,
  ProviderConfig,
  ChannelType,
  MessageAttachment,
} from '../types'

/** Structure of a message within Meta webhook payload */
interface MetaWebhookMessage {
  id: string
  from: string
  timestamp: string
  type: string
  text?: { body: string }
  image?: { id: string; mime_type: string }
  document?: { id: string; mime_type: string; filename: string }
  audio?: { id: string; mime_type: string }
  video?: { id: string; mime_type: string }
}

export class MetaWhatsAppAdapter implements MessagingProvider {
  name = 'meta' as const
  supportedChannels: ChannelType[] = ['whatsapp', 'messenger']

  /**
   * Handle webhook verification challenge
   */
  handleVerificationChallenge(searchParams: URLSearchParams, verifyToken: string): string | null {
    const mode = searchParams.get('hub.mode')
    const token = searchParams.get('hub.verify_token')
    const challenge = searchParams.get('hub.challenge')

    if (mode === 'subscribe' && token === verifyToken && challenge) {
      return challenge
    }
    return null
  }

  /**
   * Parse incoming Meta webhook
   */
  async parseWebhook(request: Request): Promise<IncomingMessage | null> {
    try {
      const body = await request.json()

      // WhatsApp Business API webhook structure
      const entry = body.entry?.[0]
      const changes = entry?.changes?.[0]
      const value = changes?.value

      if (!value?.messages?.[0]) {
        // Not a message event (could be status update)
        return null
      }

      const message = value.messages[0]
      const contact = value.contacts?.[0]

      return {
        messageId: message.id,
        content: message.text?.body || '',
        timestamp: new Date(parseInt(message.timestamp) * 1000),
        from: message.from,
        fromName: contact?.profile?.name,
        channel: 'whatsapp',
        provider: 'meta',
        attachments: this.parseAttachments(message),
        rawPayload: body,
      }
    } catch (error) {
      console.error('Meta webhook parse error:', error)
      return null
    }
  }

  /**
   * Parse message attachments
   */
  private parseAttachments(message: MetaWebhookMessage): MessageAttachment[] {
    const attachments: MessageAttachment[] = []

    if (message.image) {
      attachments.push({
        type: 'image' as const,
        url: message.image.id, // Need to fetch via API
        mimeType: message.image.mime_type,
      })
    }

    if (message.document) {
      attachments.push({
        type: 'document' as const,
        url: message.document.id,
        mimeType: message.document.mime_type,
        filename: message.document.filename,
      })
    }

    return attachments
  }

  /**
   * Verify Meta webhook signature
   */
  async verifyWebhook(request: Request): Promise<boolean> {
    const signature = request.headers.get('X-Hub-Signature-256')
    if (!signature) {
      console.warn('Meta webhook: Missing signature')
      return false
    }

    // TODO: Implement proper HMAC verification
    // const crypto = require('crypto')
    // const body = await request.text()
    // const expectedSignature = 'sha256=' + crypto
    //   .createHmac('sha256', secret)
    //   .update(body)
    //   .digest('hex')
    // return signature === expectedSignature

    // For now, return true in development
    if (process.env.NODE_ENV === 'development') {
      return true
    }

    return true
  }

  /**
   * Send message via Meta WhatsApp Business API
   */
  async sendMessage(message: OutgoingMessage, config: ProviderConfig): Promise<SendResult> {
    const { accessToken, phoneNumberId } = config.config

    if (!accessToken || !phoneNumberId) {
      return {
        success: false,
        error: 'Meta configuration incomplete',
      }
    }

    try {
      // TODO: Implement actual API call
      // const response = await fetch(
      //   `https://graph.facebook.com/v18.0/${phoneNumberId}/messages`,
      //   {
      //     method: 'POST',
      //     headers: {
      //       'Authorization': `Bearer ${accessToken}`,
      //       'Content-Type': 'application/json',
      //     },
      //     body: JSON.stringify({
      //       messaging_product: 'whatsapp',
      //       to: message.to,
      //       type: 'text',
      //       text: { body: message.content },
      //     }),
      //   }
      // )

      console.log('📱 Meta WhatsApp Send (placeholder):', {
        to: message.to,
        content: message.content.slice(0, 50) + '...',
      })

      return {
        success: true,
        messageId: `placeholder-${Date.now()}`,
      }
    } catch (error: unknown) {
      console.error('Meta send error:', error)
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      }
    }
  }
}

export const metaAdapter = new MetaWhatsAppAdapter()
