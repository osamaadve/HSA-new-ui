import { NextResponse } from 'next/server'
import { createSupabaseAdminClient } from '@/lib/supabase'
import { withSystemAdminContext, getRouteId } from '@/lib/api/with-schema-context'
import { withPermissionCheck } from '@/lib/auth/api-permission-guard'

// GET /api/admin/tenants/[id]/media/assign/product — Get media assigned to a product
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

    const { searchParams } = new URL(request.url)
    const productId = searchParams.get('product_id')

    if (!productId) {
      return NextResponse.json({ error: 'product_id is required' }, { status: 400 })
    }

    const { data, error } = await supabase.rpc('get_product_media', {
      p_tenant_id: tenantId,
      p_product_id: productId,
    })

    if (error) {
      console.error('[Admin Media Assign Product API] get error:', error)
      return NextResponse.json({ error: 'Failed to get product media' }, { status: 500 })
    }

    const result = data as { success: boolean; data?: unknown; error?: string }
    if (!result?.success) {
      return NextResponse.json({ error: result?.error || 'Failed to get product media' }, { status: 400 })
    }

    return NextResponse.json({ success: true, data: result.data })
  } catch (error) {
    console.error('[Admin Media Assign Product API] GET error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}))

// POST /api/admin/tenants/[id]/media/assign/product — Assign media to product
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

    if (!body.product_id || !body.media_file_id) {
      return NextResponse.json(
        { error: 'product_id and media_file_id are required' },
        { status: 400 }
      )
    }

    const { data, error } = await supabase.rpc('assign_media_to_product', {
      p_tenant_id: tenantId,
      p_product_id: body.product_id,
      p_media_file_id: body.media_file_id,
      p_usage_type: body.usage_type || 'gallery',
      p_display_order: body.display_order ?? 0,
      p_is_primary: body.is_primary ?? false,
      p_alt_text_ar: body.alt_text_ar || null,
      p_alt_text_en: body.alt_text_en || null,
    })

    if (error) {
      console.error('[Admin Media Assign Product API] error:', error)
      return NextResponse.json({ error: 'Failed to assign media to product' }, { status: 500 })
    }

    const result = data as { success: boolean; data?: unknown; error?: string }
    if (!result?.success) {
      return NextResponse.json({ error: result?.error || 'Failed to assign media' }, { status: 400 })
    }

    return NextResponse.json({ success: true, data: result.data }, { status: 201 })
  } catch (error) {
    console.error('[Admin Media Assign Product API] POST error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}))

// DELETE /api/admin/tenants/[id]/media/assign/product — Remove media from product
// Requires: tenant_settings.media permission
export const DELETE = withPermissionCheck(
  'tenant_settings.media',
  withSystemAdminContext(async (request, context, params) => {
  try {
    const supabase = createSupabaseAdminClient()
    const tenantId = getRouteId(params)

    if (!tenantId) {
      return NextResponse.json({ error: 'Tenant ID is required' }, { status: 400 })
    }

    const body = await request.json()

    if (!body.product_id || !body.media_file_id) {
      return NextResponse.json(
        { error: 'product_id and media_file_id are required' },
        { status: 400 }
      )
    }

    const { data, error } = await supabase.rpc('remove_media_from_product', {
      p_tenant_id: tenantId,
      p_product_id: body.product_id,
      p_media_file_id: body.media_file_id,
      p_usage_type: body.usage_type || null,
    })

    if (error) {
      console.error('[Admin Media Assign Product API] remove error:', error)
      return NextResponse.json({ error: 'Failed to remove media from product' }, { status: 500 })
    }

    const result = data as { success: boolean; deleted?: number }
    return NextResponse.json({ success: true, deleted: result?.deleted || 0 })
  } catch (error) {
    console.error('[Admin Media Assign Product API] DELETE error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}))
