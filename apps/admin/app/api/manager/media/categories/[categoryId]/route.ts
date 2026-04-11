import { NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase'
import { withManagerContext } from '@/lib/api/with-schema-context'

function getCategoryId(params: Record<string, unknown> | undefined): string | undefined {
  const p = params as { params?: { categoryId?: string }; categoryId?: string } | undefined
  return p?.params?.categoryId || p?.categoryId
}

// PATCH /api/manager/media/categories/[categoryId] — Update category
export const PATCH = withManagerContext(async (request, context, params) => {
  try {
    const supabase = await createSupabaseServerClient()
    const categoryId = getCategoryId(params)

    if (!categoryId) {
      return NextResponse.json({ error: 'Category ID is required' }, { status: 400 })
    }

    const body = await request.json()

    const { data, error } = await supabase.rpc('update_media_category', {
      p_tenant_id: context.tenantId,
      p_category_id: categoryId,
      p_data: body,
    })

    if (error) {
      console.error('[Media Categories API] update error:', error)
      return NextResponse.json({ error: 'Failed to update category' }, { status: 500 })
    }

    const result = data as { success: boolean; data?: unknown; error?: string }
    if (!result?.success) {
      const status = result?.error === 'Category not found' ? 404 : 400
      return NextResponse.json({ error: result?.error || 'Failed to update category' }, { status })
    }

    return NextResponse.json({ success: true, data: result.data })
  } catch (error) {
    console.error('[Media Categories API] PATCH error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
})

// DELETE /api/manager/media/categories/[categoryId] — Delete custom category
export const DELETE = withManagerContext(async (request, context, params) => {
  try {
    const supabase = await createSupabaseServerClient()
    const categoryId = getCategoryId(params)

    if (!categoryId) {
      return NextResponse.json({ error: 'Category ID is required' }, { status: 400 })
    }

    const { searchParams } = new URL(request.url)
    const moveFilesTo = searchParams.get('move_files_to') || null

    const { data, error } = await supabase.rpc('delete_media_category', {
      p_tenant_id: context.tenantId,
      p_category_id: categoryId,
      p_move_files_to: moveFilesTo,
    })

    if (error) {
      console.error('[Media Categories API] delete error:', error)
      return NextResponse.json({ error: 'Failed to delete category' }, { status: 500 })
    }

    const result = data as { success: boolean; error?: string }
    if (!result?.success) {
      return NextResponse.json({ error: result?.error || 'Failed to delete category' }, { status: 400 })
    }

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error('[Media Categories API] DELETE error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
})
