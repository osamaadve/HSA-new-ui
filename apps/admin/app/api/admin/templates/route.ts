import { NextResponse } from 'next/server'
import { withPermissionCheck } from '@/lib/auth/api-permission-guard'
import { z } from 'zod'

// Validation schemas
const createTemplateSchema = z.object({
  name: z.string().min(2).max(100),
  slug: z.string().min(2).max(50).regex(/^[a-z0-9-]+$/, 'Slug must contain only lowercase letters, numbers, and hyphens'),
  description: z.string().max(500).optional(),
  industry: z.string().max(50).optional(),
  icon: z.string().max(50).optional(),
  seed_data_tables: z.array(z.string()).optional(),
  metadata: z.record(z.unknown()).optional(),
  base_template_id: z.string().uuid().optional(),
})

/**
 * GET /api/admin/templates
 * List all templates (system admin only)
 */
export const GET = withPermissionCheck(
  'templates.view',
  async (request, { admin, supabase }) => {
    try {
      // Get query parameters
      const { searchParams } = new URL(request.url)
      const includeInactive = searchParams.get('include_inactive') === 'true'

      // Use database function for listing templates
      const { data: result, error } = await supabase.rpc('list_templates', {
        include_inactive: includeInactive
      })

      if (error) {
        console.error('Error fetching templates:', error)
        return NextResponse.json(
          { error: 'Failed to fetch templates' },
          { status: 500 }
        )
      }

      return NextResponse.json({
        templates: result || []
      })

    } catch (error) {
      console.error('Template list error:', error)
      return NextResponse.json(
        { error: 'Internal server error' },
        { status: 500 }
      )
    }
  },
  { logAccess: true }
)

/**
 * POST /api/admin/templates
 * Create a new template (system admin only)
 */
export const POST = withPermissionCheck(
  'templates.create',
  async (request, { admin, supabase }) => {
    try {
      // Parse and validate request body
      const body = await request.json()
      const validatedData = createTemplateSchema.parse(body)

      // Check if slug is available
      const { data: existingTemplate } = await supabase
        .from('tenant_templates')
        .select('id')
        .eq('slug', validatedData.slug)
        .single()

      if (existingTemplate) {
        return NextResponse.json(
          { error: 'Template slug already exists' },
          { status: 409 }
        )
      }

      // Call create_template function
      const { data: result, error } = await supabase.rpc('create_template', {
        name_param: validatedData.name,
        slug_param: validatedData.slug,
        description_param: validatedData.description || null,
        industry_param: validatedData.industry || 'general',
        icon_param: validatedData.icon || 'building-2',
        seed_data_tables_param: validatedData.seed_data_tables || ['teams', 'ticket_priorities', 'ticket_categories'],
        metadata_param: validatedData.metadata || {},
        base_template_id: validatedData.base_template_id || null
      })

      if (error) {
        console.error('Template creation failed:', error)
        return NextResponse.json(
          { error: 'Failed to create template', details: error.message },
          { status: 500 }
        )
      }

      if (!result?.success) {
        return NextResponse.json(
          { error: result?.error || 'Template creation failed' },
          { status: 400 }
        )
      }

      return NextResponse.json(result, { status: 201 })

    } catch (error) {
      console.error('Template creation error:', error)
      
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
        { error: 'Failed to create template' },
        { status: 500 }
      )
    }
  },
  { logAccess: true }
)
