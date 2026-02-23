import { NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase'
import { withSystemAdminContext, getRouteId } from '@/lib/api/with-schema-context'
import { z } from 'zod'

/**
 * GET /api/admin/templates/[id]/preview
 * Get preview of template seed data (system admin only)
 */
export const GET = withSystemAdminContext(async (request, context, params) => {
  try {
    const supabase = await createSupabaseServerClient()
    const id = getRouteId(params)

    // Validate UUID
    if (!id || !z.string().uuid().safeParse(id).success) {
      return NextResponse.json(
        { error: 'Invalid template ID' },
        { status: 400 }
      )
    }

    // Use database function to get template preview
    const { data: result, error } = await supabase.rpc('get_template_preview', {
      template_id_param: id
    })

    if (error) {
      console.error('Error fetching template preview:', error)
      return NextResponse.json(
        { error: 'Failed to fetch template preview' },
        { status: 500 }
      )
    }

    if (!result?.success) {
      return NextResponse.json(
        { error: result?.error || 'Template not found' },
        { status: 404 }
      )
    }

    return NextResponse.json(result)

  } catch (error) {
    console.error('Template preview error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
})
