import { NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase'
import { withManagerContext } from '@/lib/api/with-schema-context'

// GET /api/manager/media/assign/service — Get media assigned to a service
export const GET = withManagerContext(async (request, context) => {
  try {
    const supabase = await createSupabaseServerClient()
    const { searchParams } = new URL(request.url)
    const serviceId = searchParams.get('service_id')

    if (!serviceId) {
      return NextResponse.json({ error: 'service_id is required' }, { status: 400 })
    }

    const { data, error } = await supabase.rpc('get_service_media', {
      p_tenant_id: context.tenantId,
      p_service_id: serviceId,
    })

    if (error) {
      console.error('[Media Assign Service API] get error:', error)
      return NextResponse.json({ error: 'Failed to get service media' }, { status: 500 })
    }

    const result = data as { success: boolean; data?: unknown; error?: string }
    if (!result?.success) {
      return NextResponse.json({ error: result?.error || 'Failed to get service media' }, { status: 400 })
    }

    return NextResponse.json({ success: true, data: result.data })
  } catch (error) {
    console.error('[Media Assign Service API] GET error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
})

// POST /api/manager/media/assign/service — Assign media to service
export const POST = withManagerContext(async (request, context) => {
  try {
    const supabase = await createSupabaseServerClient()
    const body = await request.json()

    if (!body.service_id || !body.media_file_id) {
      return NextResponse.json(
        { error: 'service_id and media_file_id are required' },
        { status: 400 }
      )
    }

    const { data, error } = await supabase.rpc('assign_media_to_service', {
      p_tenant_id: context.tenantId,
      p_service_id: body.service_id,
      p_media_file_id: body.media_file_id,
      p_usage_type: body.usage_type || 'gallery',
      p_display_order: body.display_order ?? 0,
      p_is_primary: body.is_primary ?? false,
      p_alt_text_ar: body.alt_text_ar || null,
      p_alt_text_en: body.alt_text_en || null,
    })

    if (error) {
      console.error('[Media Assign Service API] error:', error)
      return NextResponse.json({ error: 'Failed to assign media to service' }, { status: 500 })
    }

    const result = data as { success: boolean; data?: unknown; error?: string }
    if (!result?.success) {
      return NextResponse.json({ error: result?.error || 'Failed to assign media' }, { status: 400 })
    }

    return NextResponse.json({ success: true, data: result.data }, { status: 201 })
  } catch (error) {
    console.error('[Media Assign Service API] POST error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
})

// DELETE /api/manager/media/assign/service — Remove media from service
export const DELETE = withManagerContext(async (request, context) => {
  try {
    const supabase = await createSupabaseServerClient()
    const body = await request.json()

    if (!body.service_id || !body.media_file_id) {
      return NextResponse.json(
        { error: 'service_id and media_file_id are required' },
        { status: 400 }
      )
    }

    const { data, error } = await supabase.rpc('remove_media_from_service', {
      p_tenant_id: context.tenantId,
      p_service_id: body.service_id,
      p_media_file_id: body.media_file_id,
      p_usage_type: body.usage_type || null,
    })

    if (error) {
      console.error('[Media Assign Service API] remove error:', error)
      return NextResponse.json({ error: 'Failed to remove media from service' }, { status: 500 })
    }

    const result = data as { success: boolean; deleted?: number }
    return NextResponse.json({ success: true, deleted: result?.deleted || 0 })
  } catch (error) {
    console.error('[Media Assign Service API] DELETE error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
})
