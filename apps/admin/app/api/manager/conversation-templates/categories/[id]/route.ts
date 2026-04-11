import { NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase'
import { withManagerContext } from '@/lib/api/with-schema-context'

// =====================================================
// Single Template Category API
// =====================================================
// PATCH  /api/manager/conversation-templates/categories/[id]
// DELETE /api/manager/conversation-templates/categories/[id]
// =====================================================

export const PATCH = withManagerContext(async (request, context, params) => {
  try {
    const supabase = await createSupabaseServerClient()
    if (!context.tenantId) {
      return NextResponse.json({ error: 'Tenant context required' }, { status: 400 })
    }
    const resolvedParams = params?.params as { id?: string } | undefined
    const categoryId = resolvedParams?.id
    if (!categoryId) {
      return NextResponse.json({ error: 'Category ID required' }, { status: 400 })
    }

    const body = await request.json()

    const { data: success, error } = await supabase.rpc('update_template_category', {
      p_tenant_id: context.tenantId,
      p_category_id: categoryId,
      p_name: body.name || null,
      p_name_en: body.name_en ?? null,
      p_icon: body.icon ?? null,
      p_color: body.color ?? null,
      p_sort_order: body.sort_order ?? null,
      p_is_active: body.is_active ?? null,
    })

    if (error) {
      console.error('Error updating category:', error)
      return NextResponse.json({ error: 'Failed to update category' }, { status: 500 })
    }
    return NextResponse.json({ success: !!success })
  } catch (error) {
    console.error('Update category API error:', error)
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
    const categoryId = resolvedParams?.id
    if (!categoryId) {
      return NextResponse.json({ error: 'Category ID required' }, { status: 400 })
    }

    const { data: success, error } = await supabase.rpc('delete_template_category', {
      p_tenant_id: context.tenantId,
      p_category_id: categoryId,
    })

    if (error) {
      console.error('Error deleting category:', error)
      return NextResponse.json({ error: 'Failed to delete category' }, { status: 500 })
    }
    return NextResponse.json({ success: !!success })
  } catch (error) {
    console.error('Delete category API error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
})
