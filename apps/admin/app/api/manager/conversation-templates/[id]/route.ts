import { NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase'
import { withManagerContext } from '@/lib/api/with-schema-context'

// =====================================================
// Single Conversation Template API
// =====================================================
// GET    /api/manager/conversation-templates/[id]
// PATCH  /api/manager/conversation-templates/[id]
// DELETE /api/manager/conversation-templates/[id]
// =====================================================

export const GET = withManagerContext(async (_request, context, params) => {
  try {
    const supabase = await createSupabaseServerClient()
    if (!context.tenantId) {
      return NextResponse.json({ error: 'Tenant context required' }, { status: 400 })
    }
    const resolvedParams = params?.params as { id?: string } | undefined
    const templateId = resolvedParams?.id
    if (!templateId) {
      return NextResponse.json({ error: 'Template ID required' }, { status: 400 })
    }

    const { data, error } = await supabase.rpc('get_conversation_template', {
      p_tenant_id: context.tenantId,
      p_template_id: templateId,
    })

    if (error) {
      return NextResponse.json({ error: 'Failed to get template' }, { status: 500 })
    }
    const template = Array.isArray(data) ? data[0] : data
    if (!template) {
      return NextResponse.json({ error: 'Template not found' }, { status: 404 })
    }
    return NextResponse.json({ data: template })
  } catch (error) {
    console.error('Get template API error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
})

export const PATCH = withManagerContext(async (request, context, params) => {
  try {
    const supabase = await createSupabaseServerClient()
    if (!context.tenantId) {
      return NextResponse.json({ error: 'Tenant context required' }, { status: 400 })
    }
    const resolvedParams = params?.params as { id?: string } | undefined
    const templateId = resolvedParams?.id
    if (!templateId) {
      return NextResponse.json({ error: 'Template ID required' }, { status: 400 })
    }

    const body = await request.json()

    const { data: success, error } = await supabase.rpc('update_conversation_template', {
      p_tenant_id: context.tenantId,
      p_template_id: templateId,
      p_name: body.name || null,
      p_content: body.content || null,
      p_content_en: body.content_en ?? null,
      p_category_id: body.category_id ?? null,
      p_tags: body.tags ?? null,
      p_platforms: body.platforms ?? null,
      p_shortcut: body.shortcut ?? null,
      p_variables: body.variables ?? null,
      p_is_active: body.is_active ?? null,
      p_sort_order: body.sort_order ?? null,
      p_updated_by: context.userId || null,
    })

    if (error) {
      console.error('Error updating template:', error)
      return NextResponse.json({ error: 'Failed to update template' }, { status: 500 })
    }
    return NextResponse.json({ success: !!success })
  } catch (error) {
    console.error('Update template API error:', error)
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
    const templateId = resolvedParams?.id
    if (!templateId) {
      return NextResponse.json({ error: 'Template ID required' }, { status: 400 })
    }

    const { data: success, error } = await supabase.rpc('delete_conversation_template', {
      p_tenant_id: context.tenantId,
      p_template_id: templateId,
    })

    if (error) {
      console.error('Error deleting template:', error)
      return NextResponse.json({ error: 'Failed to delete template' }, { status: 500 })
    }
    return NextResponse.json({ success: !!success })
  } catch (error) {
    console.error('Delete template API error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
})
