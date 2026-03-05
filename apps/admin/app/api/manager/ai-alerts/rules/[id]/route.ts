import { NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase'
import { withManagerContext } from '@/lib/api/with-schema-context'

// =====================================================
// Single AI Alert Rule API
// =====================================================
// PATCH  /api/manager/ai-alerts/rules/[id] - Update rule
// DELETE /api/manager/ai-alerts/rules/[id] - Delete rule
// =====================================================

export const PATCH = withManagerContext(async (request, context, params) => {
  try {
    const supabase = await createSupabaseServerClient()
    if (!context.tenantId) {
      return NextResponse.json({ error: 'Tenant context required' }, { status: 400 })
    }
    const resolvedParams = params?.params as { id?: string } | undefined
    const ruleId = resolvedParams?.id
    if (!ruleId) {
      return NextResponse.json({ error: 'Rule ID required' }, { status: 400 })
    }
    const body = await request.json()

    const { data: success, error } = await supabase.rpc('update_ai_alert_rule', {
      p_tenant_id: context.tenantId,
      p_rule_id: ruleId,
      p_name: body.name || null,
      p_keywords: body.keywords ?? null,
      p_channels: body.channels ?? null,
      p_match_mode: body.match_mode ?? null,
      p_alert_type: body.alert_type ?? null,
      p_notify_roles: body.notify_roles ?? null,
      p_is_active: body.is_active ?? null,
    })
    if (error) {
      return NextResponse.json({ error: 'Failed to update rule' }, { status: 500 })
    }
    return NextResponse.json({ success: !!success })
  } catch (error) {
    console.error('Update alert rule API error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
})

export const DELETE = withManagerContext(async (_request, context, params) => {
  try {
    const supabase = await createSupabaseServerClient()
    if (!context.tenantId) {
      return NextResponse.json({ error: 'Tenant context required' }, { status: 400 })
    }
    const resolvedParams = params?.params as { id?: string } | undefined
    const ruleId = resolvedParams?.id
    if (!ruleId) {
      return NextResponse.json({ error: 'Rule ID required' }, { status: 400 })
    }

    const { data: success, error } = await supabase.rpc('delete_ai_alert_rule', {
      p_tenant_id: context.tenantId,
      p_rule_id: ruleId,
    })
    if (error) {
      return NextResponse.json({ error: 'Failed to delete rule' }, { status: 500 })
    }
    return NextResponse.json({ success: !!success })
  } catch (error) {
    console.error('Delete alert rule API error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
})
