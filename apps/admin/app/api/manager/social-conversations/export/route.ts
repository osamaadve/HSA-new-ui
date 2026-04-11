import { NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase'
import { withManagerContext } from '@/lib/api/with-schema-context'

// =====================================================
// Export AI Conversations as CSV
// =====================================================
// GET /api/manager/social-conversations/export?channel=&date_from=&date_to=
// =====================================================

export const GET = withManagerContext(async (request, context) => {
  try {
    const supabase = await createSupabaseServerClient()

    if (!context.tenantId) {
      return NextResponse.json(
        { error: 'Tenant context required' },
        { status: 400 }
      )
    }

    const { searchParams } = new URL(request.url)
    const channel = searchParams.get('channel') || undefined
    const dateFrom = searchParams.get('date_from') || undefined
    const dateTo = searchParams.get('date_to') || undefined
    const sessionId = searchParams.get('session_id') || undefined

    // If exporting a single conversation
    if (sessionId) {
      const { data: messages, error } = await supabase.rpc(
        'get_conversation_messages',
        {
          p_tenant_id: context.tenantId,
          p_session_id: sessionId,
          p_limit: 10000,
          p_offset: 0,
        }
      )

      if (error) {
        return NextResponse.json({ error: 'Failed to export' }, { status: 500 })
      }

      // Get conversation detail for header
      const { data: detail } = await supabase.rpc(
        'get_conversation_detail',
        { p_tenant_id: context.tenantId, p_session_id: sessionId }
      )

      const conv = Array.isArray(detail) ? detail[0] : detail

      const csvRows = [
        ['الوقت', 'الدور', 'المحتوى', 'حالة التسليم', 'المنصة'].join(','),
      ]

      for (const msg of (messages || [])) {
        const roleLabels: Record<string, string> = {
          user: 'العميل',
          assistant: 'المساعد الذكي',
          agent: 'الوكيل',
          system: 'النظام',
        }
        csvRows.push([
          `"${new Date(msg.created_at).toLocaleString('ar-SA')}"`,
          `"${roleLabels[msg.role] || msg.role}"`,
          `"${(msg.content || '').replace(/"/g, '""')}"`,
          `"${msg.delivery_status || ''}"`,
          `"${msg.channel || ''}"`,
        ].join(','))
      }

      const csvContent = '\uFEFF' + csvRows.join('\n')
      const contactName = conv?.contact_name || 'conversation'

      return new NextResponse(csvContent, {
        status: 200,
        headers: {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': `attachment; filename="conversation-${contactName}-${sessionId.slice(0, 8)}.csv"`,
        },
      })
    }

    // Export conversation list
    const { data: conversations, error: convError } = await supabase.rpc(
      'get_unified_conversations',
      {
        p_tenant_id: context.tenantId,
        p_channel: channel || null,
        p_search: null,
        p_auth_status: null,
        p_date_from: dateFrom || null,
        p_date_to: dateTo || null,
        p_page: 1,
        p_limit: 10000,
      }
    )

    if (convError) {
      return NextResponse.json({ error: 'Failed to export' }, { status: 500 })
    }

    const channelLabels: Record<string, string> = {
      whatsapp: 'واتساب',
      messenger: 'ماسنجر',
      instagram: 'انستغرام',
      telegram: 'تليجرام',
      tiktok: 'تيك توك',
    }

    const csvRows = [
      ['المنصة', 'جهة الاتصال', 'المعرف', 'حالة التوثيق', 'عدد الرسائل', 'آخر رسالة', 'بداية الجلسة', 'آخر نشاط', 'الحالة'].join(','),
    ]

    for (const conv of (conversations || [])) {
      csvRows.push([
        `"${channelLabels[conv.channel] || conv.channel}"`,
        `"${(conv.contact_name || '').replace(/"/g, '""')}"`,
        `"${conv.platform_identifier || ''}"`,
        `"${conv.auth_status === 'authenticated' ? 'موثق' : 'غير موثق'}"`,
        `${conv.session_message_count}`,
        `"${(conv.last_message_content || '').replace(/"/g, '""').substring(0, 100)}"`,
        `"${new Date(conv.started_at).toLocaleString('ar-SA')}"`,
        `"${conv.last_message_at ? new Date(conv.last_message_at).toLocaleString('ar-SA') : ''}"`,
        `"${conv.is_active ? 'نشطة' : 'منتهية'}"`,
      ].join(','))
    }

    const csvContent = '\uFEFF' + csvRows.join('\n')
    const date = new Date().toISOString().slice(0, 10)

    return new NextResponse(csvContent, {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="ai-conversations-${date}.csv"`,
      },
    })
  } catch (error) {
    console.error('Export conversations API error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
})
