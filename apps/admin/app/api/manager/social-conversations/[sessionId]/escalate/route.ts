import { NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase'
import { withManagerContext } from '@/lib/api/with-schema-context'

// =====================================================
// Escalate AI Conversation to Ticket
// =====================================================
// POST /api/manager/social-conversations/[sessionId]/escalate
// =====================================================

export const POST = withManagerContext(async (request, context, params) => {
  try {
    const supabase = await createSupabaseServerClient()

    if (!context.tenantId || !context.userId) {
      return NextResponse.json(
        { error: 'Tenant context and user ID required' },
        { status: 400 }
      )
    }

    const resolvedParams = params?.params as { sessionId?: string } | undefined
    const sessionId = resolvedParams?.sessionId
    if (!sessionId) {
      return NextResponse.json(
        { error: 'Session ID required' },
        { status: 400 }
      )
    }

    const body = await request.json()
    const { subject, description, priority_id, category_id } = body

    if (!subject || typeof subject !== 'string' || subject.trim().length === 0) {
      return NextResponse.json(
        { error: 'Ticket subject is required' },
        { status: 400 }
      )
    }

    // Get conversation detail to populate ticket
    const { data: detail, error: detailError } = await supabase.rpc(
      'get_conversation_detail',
      {
        p_tenant_id: context.tenantId,
        p_session_id: sessionId,
      }
    )

    if (detailError || !detail || (Array.isArray(detail) && detail.length === 0)) {
      return NextResponse.json(
        { error: 'Conversation not found' },
        { status: 404 }
      )
    }

    const conv = Array.isArray(detail) ? detail[0] : detail

    // Build ticket description with conversation context
    const channelLabels: Record<string, string> = {
      whatsapp: 'واتساب',
      messenger: 'ماسنجر',
      instagram: 'انستغرام',
      telegram: 'تليجرام',
      tiktok: 'تيك توك',
      web: 'ويب',
    }
    const channelLabel = channelLabels[conv.channel] || conv.channel

    const ticketDescription = description || 
      `تم تصعيد هذه المحادثة من المساعد الذكي عبر ${channelLabel}.\n\n` +
      `**جهة الاتصال:** ${conv.contact_name || 'غير معروف'}\n` +
      `**معرف المنصة:** ${conv.platform_identifier || '-'}\n` +
      `**حالة التوثيق:** ${conv.auth_status === 'authenticated' ? 'موثق' : 'غير موثق'}\n` +
      `**عدد الرسائل:** ${conv.session_message_count}\n` +
      `**معرف الجلسة:** ${sessionId}`

    // Build ticket data
    const ticketData: Record<string, unknown> = {
      subject: subject.trim(),
      description: ticketDescription,
      source: conv.channel,
      requester_id: conv.linked_user_id || null,
      chat_session_id: sessionId,
    }

    // Map platform contact_id based on channel (web has no contact table)
    if (conv.contact_id && conv.channel !== 'web') {
      const contactIdField = `${conv.channel}_contact_id`
      ticketData[contactIdField] = conv.contact_id
    }

    if (priority_id) ticketData.priority_id = priority_id
    if (category_id) ticketData.category_id = category_id

    // Create ticket via RPC
    // Note: p_user_id should be the actual requester (linked user), NOT the manager
    const { data: ticketResult, error: ticketError } = await supabase.rpc('create_ticket', {
      p_tenant_id: context.tenantId,
      p_ticket_data: ticketData,
      p_user_id: conv.linked_user_id || null,
    })

    if (ticketError) {
      console.error('Error creating escalation ticket:', ticketError)
      return NextResponse.json(
        { error: 'Failed to create ticket', details: ticketError.message },
        { status: 500 }
      )
    }

    const ticket = Array.isArray(ticketResult) ? ticketResult[0] : ticketResult

    // Add a system note to the conversation about the escalation
    await supabase.rpc('add_manager_note', {
      p_tenant_id: context.tenantId,
      p_session_id: sessionId,
      p_content: `تم تصعيد هذه المحادثة إلى تذكرة #${ticket?.ticket_number || ''}`,
      p_manager_id: context.userId,
    })

    return NextResponse.json({
      success: true,
      ticket: {
        id: ticket?.id || ticket?.ticket_id,
        ticket_number: ticket?.ticket_number,
      },
    })
  } catch (error) {
    console.error('Escalate conversation API error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
})
