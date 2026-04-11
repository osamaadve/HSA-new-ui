import { NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase'
import { withManagerContext } from '@/lib/api/with-schema-context'

// =====================================================
// Send Message via Platform (During Takeover)
// =====================================================
// POST /api/manager/social-conversations/[sessionId]/send
// Sends a message to the customer through the platform's send edge function
// =====================================================

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || ''
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || ''

// Map channel to edge function name
const channelSendFunctions: Record<string, string> = {
  whatsapp: 'whatsapp-send',
  messenger: 'messenger-send',
  instagram: 'instagram-send',
  telegram: 'telegram-send',
  tiktok: 'tiktok-send',
}

export const POST = withManagerContext(async (request, context, params) => {
  try {
    const supabase = await createSupabaseServerClient()
    if (!context.tenantId || !context.userId) {
      return NextResponse.json({ error: 'Tenant and user context required' }, { status: 400 })
    }

    const resolvedParams = params?.params as { sessionId?: string } | undefined
    const sessionId = resolvedParams?.sessionId
    if (!sessionId) {
      return NextResponse.json({ error: 'Session ID required' }, { status: 400 })
    }

    const body = await request.json()
    const { message, template_name, template_params, template_language, template_header_params } = body

    if (!message || typeof message !== 'string' || message.trim().length === 0) {
      return NextResponse.json({ error: 'Message content is required' }, { status: 400 })
    }

    // Get conversation detail
    const { data: detail, error: detailError } = await supabase.rpc('get_conversation_detail', {
      p_tenant_id: context.tenantId,
      p_session_id: sessionId,
    })

    if (detailError || !detail || (Array.isArray(detail) && detail.length === 0)) {
      return NextResponse.json({ error: 'Conversation not found' }, { status: 404 })
    }

    const conv = Array.isArray(detail) ? detail[0] : detail

    // Web channel: insert directly via RPC (no external platform)
    if (conv.channel === 'web') {
      const { data: webResult, error: webError } = await supabase.rpc('send_web_takeover_message', {
        p_tenant_id: context.tenantId,
        p_session_id: sessionId,
        p_agent_id: context.userId,
        p_content: message.trim(),
      })

      if (webError) {
        console.error('Web send RPC error:', webError)
        return NextResponse.json({ error: 'Failed to send web message', details: webError.message }, { status: 500 })
      }

      const result = typeof webResult === 'object' ? webResult : {}
      if (!result.success) {
        return NextResponse.json({ error: result.error || 'Failed to send web message' }, { status: 400 })
      }

      return NextResponse.json({
        success: true,
        message_id: result.message_id,
        channel: 'web',
      })
    }

    // Verify channel has a send function
    const sendFunction = channelSendFunctions[conv.channel]
    if (!sendFunction) {
      return NextResponse.json({ error: `Send not supported for channel: ${conv.channel}` }, { status: 400 })
    }

    // Call the platform-specific send edge function
    const sendUrl = `${SUPABASE_URL}/functions/v1/${sendFunction}`

    const sendPayload: Record<string, unknown> = {
      tenant_id: context.tenantId,
      message: message.trim(),
      session_id: sessionId,
      agent_id: context.userId,
    }

    // Check if messaging window is closed (for platforms with 24h window)
    // conv from get_conversation_detail includes window_open field
    const windowOpen = conv.window_open ?? true
    const needsHumanAgentTag = !windowOpen && ['messenger', 'instagram'].includes(conv.channel)

    // Map platform_identifier to the field name each edge function expects
    switch (conv.channel) {
      case 'whatsapp':
        // whatsapp-send accepts contact_id OR phone_number
        if (conv.contact_id) sendPayload.contact_id = conv.contact_id
        if (conv.platform_identifier) sendPayload.phone_number = conv.platform_identifier
        // If window closed, use template mode (agent must select template from UI)
        if (!windowOpen) {
          if (!template_name) {
            return NextResponse.json({
              error: 'Window closed and no template selected. A WhatsApp template is required.',
            }, { status: 400 })
          }
          sendPayload.message_type = 'template'
          sendPayload.template_name = template_name
          sendPayload.template_params = template_params || {}
          sendPayload.template_language = template_language || 'ar'
          if (template_header_params && Object.keys(template_header_params).length > 0) {
            sendPayload.template_header_params = template_header_params
          }
        }
        break
      case 'telegram':
        // telegram-send accepts chat_id — no window restrictions
        sendPayload.chat_id = conv.platform_identifier
        sendPayload.recipient_id = conv.platform_identifier
        break
      case 'messenger':
        // messenger-send expects recipient_id (PSID)
        sendPayload.recipient_id = conv.platform_identifier
        // Use HUMAN_AGENT tag when window closed (extends to 7 days for support)
        if (needsHumanAgentTag) {
          sendPayload.human_agent_tag = true
        }
        break
      case 'instagram':
        // instagram-send expects recipient_id (IGSID)
        sendPayload.recipient_id = conv.platform_identifier
        // Use human_agent tag when window closed (extends to 7 days for support)
        if (needsHumanAgentTag) {
          sendPayload.human_agent_tag = true
        }
        break
      case 'tiktok':
        // tiktok-send expects recipient_id (open_id)
        sendPayload.recipient_id = conv.platform_identifier
        break
      default:
        sendPayload.recipient_id = conv.platform_identifier
    }

    console.log(`[Send] Channel: ${conv.channel}, Payload keys:`, Object.keys(sendPayload))

    const sendResponse = await fetch(sendUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
      },
      body: JSON.stringify(sendPayload),
    })

    const sendResult = await sendResponse.json()

    if (!sendResponse.ok || !sendResult.success) {
      console.error('Platform send failed:', sendResult)
      return NextResponse.json({
        error: 'Failed to send message via platform',
        details: sendResult.error,
      }, { status: 500 })
    }

    return NextResponse.json({
      success: true,
      message_id: sendResult.message_id,
      channel: conv.channel,
    })
  } catch (error) {
    console.error('Send message API error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
})
