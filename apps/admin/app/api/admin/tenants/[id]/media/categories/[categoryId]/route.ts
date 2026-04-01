import { NextResponse } from 'next/server'
import { createSupabaseAdminClient } from '@/lib/supabase'
import { withSystemAdminContext, getRouteId } from '@/lib/api/with-schema-context'

function getCategoryId(params: Record<string, unknown> | undefined): string | undefined {
  const p = params as { params?: { categoryId?: string }; categoryId?: string } | undefined
  return p?.params?.categoryId || p?.categoryId
}

// DELETE /api/admin/tenants/[id]/media/categories/[categoryId] — Delete category
export const DELETE = withSystemAdminContext(async (request, context, params) => {
  try {
    const supabase = createSupabaseAdminClient()
    const tenantId = getRouteId(params)
    const categoryId = getCategoryId(params)

    if (!tenantId) {
      return NextResponse.json({ error: 'Tenant ID is required' }, { status: 400 })
    }
    if (!categoryId) {
      return NextResponse.json({ error: 'Category ID is required' }, { status: 400 })
    }

    const { searchParams } = new URL(request.url)
    const moveFilesTo = searchParams.get('move_files_to') || null

    const { data, error } = await supabase.rpc('delete_media_category', {
      p_tenant_id: tenantId,
      p_category_id: categoryId,
      p_move_files_to: moveFilesTo,
    })

    if (error) {
      console.error('[Admin Media Categories API] delete error:', error)
      return NextResponse.json({ error: 'Failed to delete category' }, { status: 500 })
    }

    const result = data as { success: boolean; error?: string }
    if (!result?.success) {
      return NextResponse.json({ error: result?.error || 'Failed to delete category' }, { status: 400 })
    }

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error('[Admin Media Categories API] DELETE error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
})
