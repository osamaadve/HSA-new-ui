import { NextResponse } from 'next/server'
import { createSupabaseAdminClient } from '@/lib/supabase'
import { withSystemAdminContext, getRouteId } from '@/lib/api/with-schema-context'
import { withPermissionCheck } from '@/lib/auth/api-permission-guard'

// GET /api/admin/tenants/[id]/media/categories — List media categories
// Requires: tenant_settings.media permission
export const GET = withPermissionCheck(
  'tenant_settings.media',
  withSystemAdminContext(async (request, context, params) => {
  try {
    const supabase = createSupabaseAdminClient()
    const tenantId = getRouteId(params)

    if (!tenantId) {
      return NextResponse.json({ error: 'Tenant ID is required' }, { status: 400 })
    }

    const { data, error } = await supabase.rpc('list_media_categories', {
      p_tenant_id: tenantId,
    })

    if (error) {
      console.error('[Admin Media Categories API] list error:', error)
      return NextResponse.json({ error: 'Failed to list categories' }, { status: 500 })
    }

    const result = data as { success: boolean; data?: unknown; error?: string }
    if (!result?.success) {
      return NextResponse.json({ error: result?.error || 'Failed to list categories' }, { status: 400 })
    }

    return NextResponse.json({ data: result.data })
  } catch (error) {
    console.error('[Admin Media Categories API] GET error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}))

// POST /api/admin/tenants/[id]/media/categories — Create custom category
// Requires: tenant_settings.media permission
export const POST = withPermissionCheck(
  'tenant_settings.media',
  withSystemAdminContext(async (request, context, params) => {
  try {
    const supabase = createSupabaseAdminClient()
    const tenantId = getRouteId(params)

    if (!tenantId) {
      return NextResponse.json({ error: 'Tenant ID is required' }, { status: 400 })
    }

    const body = await request.json()

    if (!body.name_en && !body.name_ar) {
      return NextResponse.json({ error: 'At least one of name_en or name_ar is required' }, { status: 400 })
    }

    const { data, error } = await supabase.rpc('create_media_category', {
      p_tenant_id: tenantId,
      p_data: {
        name_ar: body.name_ar || body.name_en,
        name_en: body.name_en || body.name_ar,
        description: body.description || null,
        parent_id: body.parent_id || null,
        icon: body.icon || null,
        color: body.color || null,
        display_order: body.display_order ?? 0,
      },
      p_user_id: context.userId,
    })

    if (error) {
      console.error('[Admin Media Categories API] create error:', error)
      return NextResponse.json({ error: 'Failed to create category' }, { status: 500 })
    }

    const result = data as { success: boolean; data?: unknown; error?: string }
    if (!result?.success) {
      return NextResponse.json({ error: result?.error || 'Failed to create category' }, { status: 400 })
    }

    return NextResponse.json({ success: true, data: result.data }, { status: 201 })
  } catch (error) {
    console.error('[Admin Media Categories API] POST error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}))
