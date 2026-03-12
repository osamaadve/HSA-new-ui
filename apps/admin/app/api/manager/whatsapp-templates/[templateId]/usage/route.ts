import { NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase'
import { withManagerContext } from '@/lib/api/with-schema-context'

// =====================================================
// WhatsApp Template Usage Stats API
// =====================================================
// GET /api/manager/whatsapp-templates/[templateId]/usage
// Query: ?days=30
// =====================================================

export const GET = withManagerContext(async (request, context, params) => {
  try {
    const supabase = await createSupabaseServerClient()
    if (!context.tenantId) {
      return NextResponse.json({ error: 'Tenant context required' }, { status: 400 })
    }

    const resolvedParams = params?.params as { templateId?: string } | undefined
    const templateId = resolvedParams?.templateId
    if (!templateId) {
      return NextResponse.json({ error: 'Template ID required' }, { status: 400 })
    }

    const { searchParams } = new URL(request.url)
    const days = Math.min(parseInt(searchParams.get('days') || '30'), 90)

    const { data, error } = await supabase.rpc('get_whatsapp_template_usage_stats', {
      p_tenant_id: context.tenantId,
      p_template_id: templateId,
      p_days: days,
    })

    if (error) {
      console.error('Error getting template usage stats:', error)
      return NextResponse.json({ error: 'Failed to get usage stats' }, { status: 500 })
    }

    const dailyStats = data || []

    // Calculate totals
    const totals = dailyStats.reduce(
      (acc: { sent: number; delivered: number; read: number; failed: number }, day: { sent_count: number; delivered_count: number; read_count: number; failed_count: number }) => ({
        sent: acc.sent + (day.sent_count || 0),
        delivered: acc.delivered + (day.delivered_count || 0),
        read: acc.read + (day.read_count || 0),
        failed: acc.failed + (day.failed_count || 0),
      }),
      { sent: 0, delivered: 0, read: 0, failed: 0 }
    )

    const deliveryRate = totals.sent > 0
      ? Math.round((totals.delivered / totals.sent) * 100)
      : 0

    const readRate = totals.delivered > 0
      ? Math.round((totals.read / totals.delivered) * 100)
      : 0

    return NextResponse.json({
      daily_stats: dailyStats.map((d: { usage_date: string; sent_count: number; delivered_count: number; read_count: number; failed_count: number }) => ({
        date: d.usage_date,
        sent: d.sent_count || 0,
        delivered: d.delivered_count || 0,
        read: d.read_count || 0,
        failed: d.failed_count || 0,
      })),
      totals,
      delivery_rate: deliveryRate,
      read_rate: readRate,
    })
  } catch (error) {
    console.error('Template usage stats API error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
})
