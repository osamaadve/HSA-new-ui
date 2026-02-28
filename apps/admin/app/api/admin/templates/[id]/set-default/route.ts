import { NextResponse } from 'next/server'
import { withPermissionCheck } from '@/lib/auth/api-permission-guard'
import { z } from 'zod'

/**
 * POST /api/admin/templates/[id]/set-default
 * Set a template as the default (system admin only)
 */
export const POST = withPermissionCheck(
  'templates.set_default',
  async (request, { admin, supabase }) => {
    try {
      // Extract ID from pathname
      const pathMatch = request.nextUrl.pathname.match(/\/templates\/([^/]+)\/set-default/)
      const id = pathMatch?.[1]

      // Validate UUID
      if (!id || !z.string().uuid().safeParse(id).success) {
        return NextResponse.json(
          { error: 'Invalid template ID' },
          { status: 400 }
        )
      }

      // Call set_default_template function
      const { data: result, error } = await supabase.rpc('set_default_template', {
        template_id_param: id
      })

      if (error) {
        console.error('Error setting default template:', error)
        return NextResponse.json(
          { error: 'Failed to set default template', details: error.message },
          { status: 500 }
        )
      }

      if (!result?.success) {
        return NextResponse.json(
          { error: result?.error || 'Failed to set default template' },
          { status: 400 }
        )
      }

      return NextResponse.json(result)

    } catch (error) {
      console.error('Set default template error:', error)
      return NextResponse.json(
        { error: 'Internal server error' },
        { status: 500 }
      )
    }
  },
  { logAccess: true }
)
