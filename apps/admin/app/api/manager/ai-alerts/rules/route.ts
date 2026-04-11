import { NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase'
import { withManagerContext } from '@/lib/api/with-schema-context'

// =====================================================
// AI Alert Rules API
// =====================================================
// GET  /api/manager/ai-alerts/rules - List alert rules
// POST /api/manager/ai-alerts/rules - Create alert rule
// =====================================================

export const GET = withManagerContext(async (request, context) => {
  try {
    const supabase = await createSupabaseServerClient()
    if (!context.tenantId) {
      return NextResponse.json({ error: 'Tenant context required' }, { status: 400 })
    }
    const { searchParams } = new URL(request.url)
    const activeOnly = searchParams.get('active_only') !== 'false'

    const { data, error } = await supabase.rpc('list_ai_alert_rules', {
      p_tenant_id: context.tenantId,
      p_active_only: activeOnly,
    })
    if (error) {
      return NextResponse.json({ error: 'Failed to list rules' }, { status: 500 })
    }
    return NextResponse.json({ data: data || [] })
  } catch (error) {
    console.error('List alert rules API error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
})

export const POST = withManagerContext(async (request, context) => {
  try {
    const supabase = await createSupabaseServerClient()
    if (!context.tenantId) {
      return NextResponse.json({ error: 'Tenant context required' }, { status: 400 })
    }
    const body = await request.json()
    const { name, keywords, channels, match_mode, alert_type, notify_roles } = body

    if (!name) {
      return NextResponse.json({ error: 'Rule name is required' }, { status: 400 })
    }

    const { data: ruleId, error } = await supabase.rpc('create_ai_alert_rule', {
      p_tenant_id: context.tenantId,
      p_name: name,
      p_keywords: keywords || [],
      p_channels: channels || ['whatsapp', 'messenger', 'instagram', 'telegram', 'tiktok'],
      p_match_mode: match_mode || 'any',
      p_alert_type: alert_type || 'keyword',
      p_notify_roles: notify_roles || ['support_manager'],
      p_created_by: context.userId || null,
    })
    if (error) {
      return NextResponse.json({ error: 'Failed to create rule' }, { status: 500 })
    }
    return NextResponse.json({ success: true, id: ruleId }, { status: 201 })
  } catch (error) {
    console.error('Create alert rule API error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
})
