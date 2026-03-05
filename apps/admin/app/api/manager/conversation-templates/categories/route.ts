import { NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase'
import { withManagerContext } from '@/lib/api/with-schema-context'

// =====================================================
// Template Categories API
// =====================================================
// GET  /api/manager/conversation-templates/categories - List categories
// POST /api/manager/conversation-templates/categories - Create category
// =====================================================

export const GET = withManagerContext(async (request, context) => {
  try {
    const supabase = await createSupabaseServerClient()
    if (!context.tenantId) {
      return NextResponse.json({ error: 'Tenant context required' }, { status: 400 })
    }
    const { searchParams } = new URL(request.url)
    const activeOnly = searchParams.get('active_only') !== 'false'

    const { data, error } = await supabase.rpc('list_template_categories', {
      p_tenant_id: context.tenantId,
      p_active_only: activeOnly,
    })

    if (error) {
      console.error('Error listing categories:', error)
      return NextResponse.json({ error: 'Failed to list categories' }, { status: 500 })
    }
    return NextResponse.json({ data: data || [] })
  } catch (error) {
    console.error('List categories API error:', error)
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
    const { name, name_en, icon, color, sort_order } = body

    if (!name) {
      return NextResponse.json({ error: 'Category name is required' }, { status: 400 })
    }

    const { data: categoryId, error } = await supabase.rpc('create_template_category', {
      p_tenant_id: context.tenantId,
      p_name: name,
      p_name_en: name_en || null,
      p_icon: icon || null,
      p_color: color || null,
      p_sort_order: sort_order || 0,
    })

    if (error) {
      console.error('Error creating category:', error)
      return NextResponse.json({ error: 'Failed to create category' }, { status: 500 })
    }
    return NextResponse.json({ success: true, id: categoryId }, { status: 201 })
  } catch (error) {
    console.error('Create category API error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
})
