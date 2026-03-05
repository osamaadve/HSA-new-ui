import { NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase'
import { withManagerContext } from '@/lib/api/with-schema-context'

// =====================================================
// Conversation Tags API
// =====================================================
// GET  /api/manager/social-conversations/tags - List tags
// POST /api/manager/social-conversations/tags - Create tag
// =====================================================

export const GET = withManagerContext(async (_request, context) => {
  try {
    const supabase = await createSupabaseServerClient()
    if (!context.tenantId) {
      return NextResponse.json({ error: 'Tenant context required' }, { status: 400 })
    }
    const { data, error } = await supabase.rpc('list_conversation_tags', {
      p_tenant_id: context.tenantId,
    })
    if (error) {
      return NextResponse.json({ error: 'Failed to list tags' }, { status: 500 })
    }
    return NextResponse.json({ data: data || [] })
  } catch (error) {
    console.error('List tags API error:', error)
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
    if (!body.name) {
      return NextResponse.json({ error: 'Tag name required' }, { status: 400 })
    }
    const { data: tagId, error } = await supabase.rpc('create_conversation_tag', {
      p_tenant_id: context.tenantId,
      p_name: body.name,
      p_color: body.color || 'gray',
      p_sort_order: body.sort_order || 0,
    })
    if (error) {
      return NextResponse.json({ error: 'Failed to create tag' }, { status: 500 })
    }
    return NextResponse.json({ success: true, id: tagId }, { status: 201 })
  } catch (error) {
    console.error('Create tag API error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
})
