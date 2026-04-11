/**
 * Messaging Router
 * 
 * Routes incoming messages from any channel to the chat system
 */

import { IncomingMessage, OutgoingMessage, SendResult, ProviderConfig, MessagingProvider } from './types'
import { createSupabaseAdminClient } from '@/lib/supabase'

export class MessagingRouter {
  private supabase = createSupabaseAdminClient()

  /**
   * Route an incoming message to the chat system
   */
  async routeIncoming(message: IncomingMessage, tenantId: string): Promise<string> {
    // Find or create session for this sender
    const sessionId = await this.getOrCreateSession(
      tenantId,
      message.from,
      message.channel
    )

    // Add message to chat
    await this.addMessageToSession(tenantId, sessionId, message)

    // Return session ID for tracking
    return sessionId
  }

  /**
   * Get or create a chat session for the sender
   */
  private async getOrCreateSession(
    tenantId: string,
    externalId: string,
    channel: string
  ): Promise<string> {
    // Look for existing active session
    const { data: existingSession } = await this.supabase.rpc('find_session_by_external_id', {
      p_tenant_id: tenantId,
      p_external_id: externalId,
      p_channel: channel,
    })

    if (existingSession?.id) {
      return existingSession.id
    }

    // Create new session
    // Note: create_chat_session expects (p_tenant_id, p_user_id, p_ticket_id, p_channel, p_title)
    // For external messaging contacts, user_id is unknown at this stage — pass null
    const { data: newSession } = await this.supabase.rpc('create_chat_session', {
      p_tenant_id: tenantId,
      p_user_id: null,
      p_channel: channel,
      p_title: `${channel} session: ${externalId}`,
    })

    return newSession?.id
  }

  /**
   * Add message to chat session
   */
  private async addMessageToSession(
    tenantId: string,
    sessionId: string,
    message: IncomingMessage
  ): Promise<void> {
    await this.supabase.rpc('add_chat_message', {
      p_tenant_id: tenantId,
      p_session_id: sessionId,
      p_role: 'user',
      p_content: message.content,
    })
  }

  /**
   * Get AI response for the message
   */
  private async getAIResponse(
    tenantId: string,
    sessionId: string,
    userMessage: string
  ): Promise<string> {
    // Call the RAG endpoint internally
    try {
      const response = await fetch(`${process.env.NEXTAUTH_URL || ''}/api/chat/rag`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Tenant-ID': tenantId,
        },
        body: JSON.stringify({
          message: userMessage,
          session_id: sessionId,
        }),
      })

      const data = await response.json()
      return data.message || 'عذراً، لم أتمكن من معالجة طلبك.'
    } catch (error) {
      console.error('AI response error:', error)
      return 'عذراً، حدث خطأ. يرجى المحاولة لاحقاً.'
    }
  }

  /**
   * Send response back through the channel
   */
  async sendResponse(
    message: OutgoingMessage,
    config: ProviderConfig,
    provider: MessagingProvider
  ): Promise<SendResult> {
    return provider.sendMessage(message, config)
  }
}

// Singleton instance
export const messagingRouter = new MessagingRouter()
