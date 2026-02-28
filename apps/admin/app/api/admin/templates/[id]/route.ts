import { NextResponse } from 'next/server'
import { withPermissionCheck } from '@/lib/auth/api-permission-guard'
import { z } from 'zod'

// Validation schemas
const updateTemplateSchema = z.object({
  name: z.string().min(2).max(100).optional(),
  description: z.string().max(500).optional(),
  industry: z.string().max(50).optional(),
  icon: z.string().max(50).optional(),
  is_active: z.boolean().optional(),
  is_default: z.boolean().optional(),
  seed_data_tables: z.array(z.string()).optional(),
  metadata: z.record(z.unknown()).optional(),
})

/**
 * GET /api/admin/templates/[id]
 * Get a single template by ID (system admin only)
 */
export const GET = withPermissionCheck(
  'templates.view',
  async (request, { admin, supabase }) => {
    try {
      // Extract ID from pathname
      const pathMatch = request.nextUrl.pathname.match(/\/templates\/([^/]+)/)
      const id = pathMatch?.[1]

      // Validate UUID
      if (!id || !z.string().uuid().safeParse(id).success) {
        return NextResponse.json(
          { error: 'Invalid template ID' },
          { status: 400 }
        )
      }

      // Use database function to get template with stats
      const { data: result, error } = await supabase.rpc('get_template', {
        template_id_param: id
      })

      if (error) {
        console.error('Error fetching template:', error)
        return NextResponse.json(
          { error: 'Failed to fetch template' },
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
      console.error('Template fetch error:', error)
      return NextResponse.json(
        { error: 'Internal server error' },
        { status: 500 }
      )
    }
  },
  { logAccess: true }
)

/**
 * PATCH /api/admin/templates/[id]
 * Update a template (system admin only)
 */
export const PATCH = withPermissionCheck(
  'templates.edit',
  async (request, { admin, supabase }) => {
    try {
      // Extract ID from pathname
      const pathMatch = request.nextUrl.pathname.match(/\/templates\/([^/]+)/)
      const id = pathMatch?.[1]

      // Validate UUID
      if (!id || !z.string().uuid().safeParse(id).success) {
        return NextResponse.json(
          { error: 'Invalid template ID' },
          { status: 400 }
        )
      }

      // Parse and validate request body
      const body = await request.json()
      const validatedData = updateTemplateSchema.parse(body)

      // Call update_template function
      const { data: result, error } = await supabase.rpc('update_template', {
        template_id_param: id,
        name_param: validatedData.name || null,
        description_param: validatedData.description || null,
        industry_param: validatedData.industry || null,
        icon_param: validatedData.icon || null,
        is_active_param: validatedData.is_active ?? null,
        is_default_param: validatedData.is_default ?? null,
        seed_data_tables_param: validatedData.seed_data_tables || null,
        metadata_param: validatedData.metadata || null
      })

      if (error) {
        console.error('Template update failed:', error)
        return NextResponse.json(
          { error: 'Failed to update template', details: error.message },
          { status: 500 }
        )
      }

      if (!result?.success) {
        return NextResponse.json(
          { error: result?.error || 'Update failed' },
          { status: 400 }
        )
      }

      return NextResponse.json(result)

    } catch (error) {
      console.error('Template update error:', error)
      
      if (error instanceof z.ZodError) {
        return NextResponse.json(
          { 
            error: 'Validation failed',
            details: error.errors
          },
          { status: 400 }
        )
      }

      return NextResponse.json(
        { error: 'Failed to update template' },
        { status: 500 }
      )
    }
  },
  { logAccess: true }
)

/**
 * DELETE /api/admin/templates/[id]
 * Delete (deactivate) a template (system admin only)
 */
export const DELETE = withPermissionCheck(
  'templates.delete',
  async (request, { admin, supabase }) => {
    try {
      // Extract ID from pathname
      const pathMatch = request.nextUrl.pathname.match(/\/templates\/([^/]+)/)
      const id = pathMatch?.[1]

      // Validate UUID
      if (!id || !z.string().uuid().safeParse(id).success) {
        return NextResponse.json(
          { error: 'Invalid template ID' },
          { status: 400 }
        )
      }

      // Get force_delete and drop_schema from query params
      const { searchParams } = new URL(request.url)
      const forceDelete = searchParams.get('force') === 'true'
      const dropSchema = searchParams.get('drop_schema') === 'true'

      // Call delete_template function
      const { data: result, error } = await supabase.rpc('delete_template', {
        template_id_param: id,
        force_delete: forceDelete,
        drop_schema: dropSchema
      })

      if (error) {
        console.error('Template deletion failed:', error)
        return NextResponse.json(
          { error: 'Failed to delete template', details: error.message },
          { status: 500 }
        )
      }

      if (!result?.success) {
        return NextResponse.json(
          { error: result?.error || 'Delete failed', tenant_count: result?.tenant_count },
          { status: 400 }
        )
      }

      return NextResponse.json(result)

    } catch (error) {
      console.error('Template deletion error:', error)
      return NextResponse.json(
        { error: 'Failed to delete template' },
        { status: 500 }
      )
    }
  },
  { logAccess: true }
)
