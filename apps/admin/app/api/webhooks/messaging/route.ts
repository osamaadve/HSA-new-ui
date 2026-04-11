import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseAdminClient } from '@/lib/supabase'
import { twilioAdapter } from '@/lib/messaging/adapters/twilio'
import { metaAdapter } from '@/lib/messaging/adapters/meta'
import { messagingRouter } from '@/lib/messaging/router'
import { ProviderType, MessagingProvider } from '@/lib/messaging/types'

// =====================================================
// Unified Messaging Webhook
// POST /api/webhooks/messaging - Handle webhooks from all providers
// GET /api/webhooks/messaging - Handle Meta verification challenge
// =====================================================

const adapters: Record<ProviderType, MessagingProvider> = {
  twilio: twilioAdapter,
  meta: metaAdapter,
  messagebird: twilioAdapter, // Placeholder
  vonage: twilioAdapter,     // Placeholder
  custom: twilioAdapter,     // Placeholder
}

// GET - Handle Meta verification challenge
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url)
  const tenantId = searchParams.get('tenant_id')

  if (!tenantId) {
    return new NextResponse('Missing tenant_id', { status: 400 })
  }

  // Get verify token from config
  const supabase = createSupabaseAdminClient()
  const { data: config } = await supabase.rpc('get_messaging_channel', {
    p_tenant_id: tenantId,
    p_channel_type: 'whatsapp',
  })

  const verifyToken = config?.config?.verifyToken || process.env.META_VERIFY_TOKEN

  // Check if this is a Meta verification challenge
  const challenge = metaAdapter.handleVerificationChallenge(searchParams, verifyToken || '')
  if (challenge) {
    return new NextResponse(challenge, { status: 200 })
  }

  return new NextResponse('OK', { status: 200 })
}

// POST - Handle incoming messages
export async function POST(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const tenantId = searchParams.get('tenant_id')
    const provider = searchParams.get('provider') as ProviderType

    if (!tenantId) {
      return NextResponse.json(
        { error: 'Missing tenant_id' },
        { status: 400 }
      )
    }

    // Get adapter
    const adapter = adapters[provider || 'twilio']
    if (!adapter) {
      return NextResponse.json(
        { error: 'Unknown provider' },
        { status: 400 }
      )
    }

    // Get channel config for webhook secret
    const supabase = createSupabaseAdminClient()
    const { data: channelConfig } = await supabase.rpc('get_messaging_channel', {
      p_tenant_id: tenantId,
      p_channel_type: 'whatsapp',
    })

    // Clone request for verification (body can only be read once)
    const clonedRequest = request.clone()

    // Verify webhook signature
    const isValid = await adapter.verifyWebhook(
      clonedRequest,
      channelConfig?.webhook_secret || ''
    )

    if (!isValid) {
      console.warn('Webhook verification failed for tenant:', tenantId)
      return NextResponse.json(
        { error: 'Invalid signature' },
        { status: 401 }
      )
    }

    // Parse the message
    const message = await adapter.parseWebhook(request)

    if (!message) {
      // Not a message event, acknowledge anyway
      return NextResponse.json({ received: true })
    }

    // Route to chat system
    const sessionId = await messagingRouter.routeIncoming(message, tenantId)

    // Get AI response
    const { data: latestMessage } = await supabase.rpc('get_latest_assistant_message', {
      p_tenant_id: tenantId,
      p_session_id: sessionId,
    })

    // Send response back (if channel is enabled)
    if (channelConfig?.is_enabled && latestMessage) {
      const sendResult = await adapter.sendMessage(
        {
          to: message.from,
          content: latestMessage.content,
          channel: message.channel,
          replyToMessageId: message.messageId,
        },
        channelConfig
      )

      if (!sendResult.success) {
        console.error('Failed to send response:', sendResult.error)
      }
    }

    return NextResponse.json({
      received: true,
      session_id: sessionId,
    })

  } catch (error: unknown) {
    console.error('Webhook error:', error)
    // Always return 200 to acknowledge receipt
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Unknown error' }, { status: 200 })
  }
}
