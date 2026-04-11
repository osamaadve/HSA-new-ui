// =====================================================
// Realtime Broadcast Utilities for AI Conversations
// =====================================================
//
// Purpose: Provides helper functions for Edge Functions/webhooks
// to broadcast real-time events to connected clients.
//
// Usage in webhook handlers:
//   import { broadcastNewMessage, broadcastModeChange } from '../_shared/realtime-broadcast.ts'
//   await broadcastNewMessage(supabase, tenantSchema, message)
//
// Note: This provides a fallback broadcast mechanism when
// postgres_changes don't reliably propagate to clients.
// =====================================================

import { SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2'

// Event types for AI conversation broadcasts
export type AIConversationEventType =
  | 'new_message'
  | 'message_update'
  | 'delivery_status'
  | 'mode_change'
  | 'session_update'
  | 'new_session'
  | 'session_ended'
  | 'new_alert'
  | 'typing_indicator'

// Channel name for AI conversation broadcasts
const AI_CONVERSATION_CHANNEL_PREFIX = 'ai-conversations'

// =====================================================
// Broadcast Helper Functions
// =====================================================

/**
 * Get the broadcast channel name for a tenant
 */
export function getChannelName(tenantSchema: string): string {
  return `${AI_CONVERSATION_CHANNEL_PREFIX}:${tenantSchema}`
}

/**
 * Broadcast a new message event
 */
export async function broadcastNewMessage(
  supabase: SupabaseClient,
  tenantSchema: string,
  message: {
    id: string
    session_id: string
    channel: string
    role: string
    content: string
    created_at: string
    delivery_status?: string
  }
): Promise<void> {
  const channelName = getChannelName(tenantSchema)
  
  try {
    const channel = supabase.channel(channelName)
    await channel.subscribe()
    
    await channel.send({
      type: 'broadcast',
      event: 'new_message',
      payload: {
        message_id: message.id,
        session_id: message.session_id,
        channel: message.channel,
        role: message.role,
        content_preview: message.content.substring(0, 100),
        created_at: message.created_at,
        delivery_status: message.delivery_status || 'sent',
      },
    })
    
    await supabase.removeChannel(channel)
  } catch (error) {
    console.error('Failed to broadcast new_message:', error)
  }
}

/**
 * Broadcast a delivery status update
 */
export async function broadcastDeliveryStatus(
  supabase: SupabaseClient,
  tenantSchema: string,
  messageId: string,
  sessionId: string,
  status: string
): Promise<void> {
  const channelName = getChannelName(tenantSchema)
  
  try {
    const channel = supabase.channel(channelName)
    await channel.subscribe()
    
    await channel.send({
      type: 'broadcast',
      event: 'delivery_status',
      payload: {
        message_id: messageId,
        session_id: sessionId,
        status,
      },
    })
    
    await supabase.removeChannel(channel)
  } catch (error) {
    console.error('Failed to broadcast delivery_status:', error)
  }
}

/**
 * Broadcast a mode change (takeover/release)
 */
export async function broadcastModeChange(
  supabase: SupabaseClient,
  tenantSchema: string,
  sessionId: string,
  newMode: 'ai' | 'human' | 'paused',
  agentId?: string | null,
  agentName?: string | null
): Promise<void> {
  const channelName = getChannelName(tenantSchema)
  
  try {
    const channel = supabase.channel(channelName)
    await channel.subscribe()
    
    await channel.send({
      type: 'broadcast',
      event: 'mode_change',
      payload: {
        session_id: sessionId,
        new_mode: newMode,
        agent_id: agentId,
        agent_name: agentName,
        changed_at: new Date().toISOString(),
      },
    })
    
    await supabase.removeChannel(channel)
  } catch (error) {
    console.error('Failed to broadcast mode_change:', error)
  }
}

/**
 * Broadcast a session update
 */
export async function broadcastSessionUpdate(
  supabase: SupabaseClient,
  tenantSchema: string,
  session: {
    id: string
    last_message_at?: string
    ended_at?: string | null
    mode?: string
  }
): Promise<void> {
  const channelName = getChannelName(tenantSchema)
  
  try {
    const channel = supabase.channel(channelName)
    await channel.subscribe()
    
    await channel.send({
      type: 'broadcast',
      event: 'session_update',
      payload: {
        session_id: session.id,
        last_message_at: session.last_message_at,
        ended_at: session.ended_at,
        mode: session.mode,
      },
    })
    
    await supabase.removeChannel(channel)
  } catch (error) {
    console.error('Failed to broadcast session_update:', error)
  }
}

/**
 * Broadcast a new session created
 */
export async function broadcastNewSession(
  supabase: SupabaseClient,
  tenantSchema: string,
  session: {
    id: string
    channel: string
    contact_name?: string | null
    platform_identifier?: string | null
    started_at: string
  }
): Promise<void> {
  const channelName = getChannelName(tenantSchema)
  
  try {
    const channel = supabase.channel(channelName)
    await channel.subscribe()
    
    await channel.send({
      type: 'broadcast',
      event: 'new_session',
      payload: {
        session_id: session.id,
        channel: session.channel,
        contact_name: session.contact_name,
        platform_identifier: session.platform_identifier,
        started_at: session.started_at,
      },
    })
    
    await supabase.removeChannel(channel)
  } catch (error) {
    console.error('Failed to broadcast new_session:', error)
  }
}

/**
 * Broadcast a new alert fired
 */
export async function broadcastNewAlert(
  supabase: SupabaseClient,
  tenantSchema: string,
  alert: {
    id: string
    session_id: string
    alert_type: string
    title: string
    body?: string | null
    channel?: string
  }
): Promise<void> {
  const channelName = getChannelName(tenantSchema)
  
  try {
    const channel = supabase.channel(channelName)
    await channel.subscribe()
    
    await channel.send({
      type: 'broadcast',
      event: 'new_alert',
      payload: {
        alert_id: alert.id,
        session_id: alert.session_id,
        alert_type: alert.alert_type,
        title: alert.title,
        body: alert.body,
        channel: alert.channel,
      },
    })
    
    await supabase.removeChannel(channel)
  } catch (error) {
    console.error('Failed to broadcast new_alert:', error)
  }
}

/**
 * Broadcast typing indicator
 */
export async function broadcastTypingIndicator(
  supabase: SupabaseClient,
  tenantSchema: string,
  sessionId: string,
  isTyping: boolean,
  typerId?: string,
  typerName?: string
): Promise<void> {
  const channelName = getChannelName(tenantSchema)
  
  try {
    const channel = supabase.channel(channelName)
    await channel.subscribe()
    
    await channel.send({
      type: 'broadcast',
      event: 'typing_indicator',
      payload: {
        session_id: sessionId,
        is_typing: isTyping,
        typer_id: typerId,
        typer_name: typerName,
      },
    })
    
    await supabase.removeChannel(channel)
  } catch (error) {
    console.error('Failed to broadcast typing_indicator:', error)
  }
}

// =====================================================
// Batch Broadcast (for efficiency)
// =====================================================

/**
 * Send multiple events in a single channel session
 */
export async function broadcastBatch(
  supabase: SupabaseClient,
  tenantSchema: string,
  events: Array<{
    event: AIConversationEventType
    payload: Record<string, unknown>
  }>
): Promise<void> {
  if (events.length === 0) return
  
  const channelName = getChannelName(tenantSchema)
  
  try {
    const channel = supabase.channel(channelName)
    await channel.subscribe()
    
    for (const { event, payload } of events) {
      await channel.send({
        type: 'broadcast',
        event,
        payload,
      })
    }
    
    await supabase.removeChannel(channel)
  } catch (error) {
    console.error('Failed to broadcast batch events:', error)
  }
}

// =====================================================
// Usage Example (for webhook handlers)
// =====================================================
/*
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { broadcastNewMessage } from '../_shared/realtime-broadcast.ts'

// In your webhook handler after saving the message:
const supabase = createClient(
  Deno.env.get('SUPABASE_URL')!,
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
)

await broadcastNewMessage(supabase, tenantSchema, {
  id: messageId,
  session_id: sessionId,
  channel: 'whatsapp',
  role: 'user',
  content: messageContent,
  created_at: new Date().toISOString(),
})
*/
