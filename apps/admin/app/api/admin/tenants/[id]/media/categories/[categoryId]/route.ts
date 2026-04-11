import { NextResponse } from 'next/server'
import { createSupabaseAdminClient } from '@/lib/supabase'
import { withSystemAdminContext, getRouteId } from '@/lib/api/with-schema-context'
import { withPermissionCheck } from '@/lib/auth/api-permission-guard'

function getCategoryId(params: Record<string, unknown> | undefined): string | undefined {
  const p = params as { params?: { categoryId?: string }; categoryId?: string } | undefined
  return p?.params?.categoryId || p?.categoryId
}

// PATCH /api/admin/tenants/[id]/media/categories/[categoryId] — Update category
// Requires: tenant_settings.media permission
export const PATCH = withPermissionCheck(
  'tenant_settings.media',
  withSystemAdminContext(async (request, context, params) => {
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

    const body = await request.json()

    const { data, error } = await supabase.rpc('update_media_category', {
      p_tenant_id: tenantId,
      p_category_id: categoryId,
      p_data: body,
    })

    if (error) {
      console.error('[Admin Media Categories API] update error:', error)
      return NextResponse.json({ error: 'Failed to update category' }, { status: 500 })
    }

    const result = data as { success: boolean; data?: unknown; error?: string }
    if (!result?.success) {
      const status = result?.error === 'Category not found' ? 404 : 400
      return NextResponse.json({ error: result?.error || 'Failed to update category' }, { status })
    }

    return NextResponse.json({ success: true, data: result.data })
  } catch (error) {
    console.error('[Admin Media Categories API] PATCH error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}))

// DELETE /api/admin/tenants/[id]/media/categories/[categoryId] — Delete category
// Requires: tenant_settings.media_delete permission
export const DELETE = withPermissionCheck(
  'tenant_settings.media_delete',
  withSystemAdminContext(async (request, context, params) => {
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
}))
