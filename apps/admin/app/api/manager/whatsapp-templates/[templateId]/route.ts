import { NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase'
import { withManagerContext } from '@/lib/api/with-schema-context'

// =====================================================
// Single WhatsApp Template API
// =====================================================
// GET   /api/manager/whatsapp-templates/[templateId] - Get detail
// PATCH /api/manager/whatsapp-templates/[templateId] - Toggle active
// =====================================================

export const GET = withManagerContext(async (_request, context, params) => {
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

    const { data, error } = await supabase.rpc('get_whatsapp_template_by_id', {
      p_tenant_id: context.tenantId,
      p_template_id: templateId,
    })

    if (error) {
      console.error('Error getting WhatsApp template:', error)
      return NextResponse.json({ error: 'Failed to get template' }, { status: 500 })
    }

    const template = Array.isArray(data) ? data[0] : data
    if (!template) {
      return NextResponse.json({ error: 'Template not found' }, { status: 404 })
    }

    return NextResponse.json({ data: template })
  } catch (error) {
    console.error('Get WhatsApp template API error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
})

export const PATCH = withManagerContext(async (request, context, params) => {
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

    const body = await request.json()
    const results: Record<string, boolean> = {}

    // Toggle active status
    if (typeof body.is_active === 'boolean') {
      const { data, error: err } = await supabase.rpc('toggle_whatsapp_template', {
        p_tenant_id: context.tenantId,
        p_template_id: templateId,
        p_is_active: body.is_active,
      })
      if (err) {
        console.error('Error toggling WhatsApp template:', err)
        return NextResponse.json({ error: 'Failed to update template' }, { status: 500 })
      }
      results.is_active = !!data
    }

    // Toggle pinned status
    if (typeof body.is_pinned === 'boolean') {
      const { data, error: err } = await supabase.rpc('pin_whatsapp_template', {
        p_tenant_id: context.tenantId,
        p_template_id: templateId,
        p_is_pinned: body.is_pinned,
      })
      if (err) {
        console.error('Error pinning WhatsApp template:', err)
        return NextResponse.json({ error: 'Failed to pin template' }, { status: 500 })
      }
      results.is_pinned = !!data
    }

    if (Object.keys(results).length === 0) {
      return NextResponse.json({ error: 'is_active or is_pinned (boolean) is required' }, { status: 400 })
    }

    return NextResponse.json({ success: true, ...results })
  } catch (error) {
    console.error('Toggle WhatsApp template API error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
})
