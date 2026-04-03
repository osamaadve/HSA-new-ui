import { NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase'
import { withManagerContext } from '@/lib/api/with-schema-context'

// GET /api/manager/media/categories — List all categories with file counts
export const GET = withManagerContext(async (request, context) => {
  try {
    const supabase = await createSupabaseServerClient()

    const { data, error } = await supabase.rpc('list_media_categories', {
      p_tenant_id: context.tenantId,
    })

    if (error) {
      console.error('[Media Categories API] list error:', error)
      return NextResponse.json({ error: 'Failed to list categories' }, { status: 500 })
    }

    const result = data as { success: boolean; data?: unknown; error?: string }
    if (!result?.success) {
      return NextResponse.json({ error: result?.error || 'Failed to list categories' }, { status: 400 })
    }

    return NextResponse.json({ success: true, data: result.data })
  } catch (error) {
    console.error('[Media Categories API] GET error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
})

// POST /api/manager/media/categories — Create custom category
export const POST = withManagerContext(async (request, context) => {
  try {
    const supabase = await createSupabaseServerClient()
    const body = await request.json()

    if (!body.name_en && !body.name_ar) {
      return NextResponse.json({ error: 'At least one of name_en or name_ar is required' }, { status: 400 })
    }

    const { data, error } = await supabase.rpc('create_media_category', {
      p_tenant_id: context.tenantId,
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
      console.error('[Media Categories API] create error:', error)
      return NextResponse.json({ error: 'Failed to create category' }, { status: 500 })
    }

    const result = data as { success: boolean; data?: unknown; error?: string }
    if (!result?.success) {
      return NextResponse.json({ error: result?.error || 'Failed to create category' }, { status: 400 })
    }

    return NextResponse.json({ success: true, data: result.data }, { status: 201 })
  } catch (error) {
    console.error('[Media Categories API] POST error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
})
