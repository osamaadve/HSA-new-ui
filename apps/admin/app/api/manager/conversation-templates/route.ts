import { NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase'
import { withManagerContext } from '@/lib/api/with-schema-context'

// =====================================================
// Conversation Templates API
// =====================================================
// GET  /api/manager/conversation-templates - List templates
// POST /api/manager/conversation-templates - Create template
// =====================================================

export const GET = withManagerContext(async (request, context) => {
  try {
    const supabase = await createSupabaseServerClient()
    if (!context.tenantId) {
      return NextResponse.json({ error: 'Tenant context required' }, { status: 400 })
    }

    const { searchParams } = new URL(request.url)
    const categoryId = searchParams.get('category_id') || undefined
    const platform = searchParams.get('platform') || undefined
    const search = searchParams.get('search') || undefined
    const activeOnly = searchParams.get('active_only') !== 'false'
    const limit = Math.min(parseInt(searchParams.get('limit') || '100'), 500)

    const { data, error } = await supabase.rpc('list_conversation_templates', {
      p_tenant_id: context.tenantId,
      p_category_id: categoryId || null,
      p_platform: platform || null,
      p_search: search || null,
      p_active_only: activeOnly,
      p_limit: limit,
    })

    if (error) {
      console.error('Error listing templates:', error)
      return NextResponse.json({ error: 'Failed to list templates', details: error.message }, { status: 500 })
    }

    return NextResponse.json({ data: data || [] })
  } catch (error) {
    console.error('List templates API error:', error)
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
    const { name, content, content_en, category_id, tags, platforms, shortcut, variables, sort_order } = body

    if (!name || !content) {
      return NextResponse.json({ error: 'Name and content are required' }, { status: 400 })
    }

    const { data: templateId, error } = await supabase.rpc('create_conversation_template', {
      p_tenant_id: context.tenantId,
      p_name: name,
      p_content: content,
      p_content_en: content_en || null,
      p_category_id: category_id || null,
      p_tags: tags || [],
      p_platforms: platforms || ['whatsapp', 'messenger', 'instagram', 'telegram', 'tiktok'],
      p_shortcut: shortcut || null,
      p_variables: variables || [],
      p_sort_order: sort_order || 0,
      p_created_by: context.userId || null,
    })

    if (error) {
      console.error('Error creating template:', error)
      return NextResponse.json({ error: 'Failed to create template', details: error.message }, { status: 500 })
    }

    return NextResponse.json({ success: true, id: templateId }, { status: 201 })
  } catch (error) {
    console.error('Create template API error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
})
