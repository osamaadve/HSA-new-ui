import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseAdminClient } from '@/lib/supabase'
import { withSystemAdminContext, getRouteId } from '@/lib/api/with-schema-context'
import { withPermissionCheck } from '@/lib/auth/api-permission-guard'
import { z } from 'zod'

// Validation schema for creating a category
const createCategorySchema = z.object({
    name: z.string().min(2, 'Name must be at least 2 characters').max(100),
    description: z.string().optional(),
    parent_id: z.string().uuid('Must be a valid UUID').optional().nullable(),
    is_active: z.boolean().optional(),
    default_priority_id: z.string().uuid('Must be a valid UUID').optional().nullable(),
    default_team_id: z.string().uuid('Must be a valid UUID').optional().nullable(),
    // Phase 2: SLA fields
    sla_response_hours: z.number().int().positive().optional().nullable(),
    sla_resolution_hours: z.number().int().positive().optional().nullable(),
    icon: z.string().max(50).optional().nullable(),
    section_code: z.string().max(20).optional().nullable(),
}).refine((data) => {
    // If parent_id is provided (subcategory), default_priority_id is required
    if (data.parent_id && !data.default_priority_id) {
        return false;
    }
    return true;
}, {
    message: "Subcategories must have a default priority",
    path: ["default_priority_id"],
});

/**
 * GET /api/admin/tenants/[id]/categories
 * Get all categories from tenant's isolated schema
 * Requires: tenant_settings.categories permission
 */
export const GET = withPermissionCheck(
  'tenant_settings.categories',
  withSystemAdminContext(async (request: NextRequest, context, routeParams) => {
    try {
        const tenantId = getRouteId(routeParams)
        
        console.log('🔍 Fetching tenant categories:', {
            tenantId,
            adminUserId: context.userId
        })
        
        const supabase = createSupabaseAdminClient()
        
        const { data, error } = await supabase.rpc('admin_get_tenant_categories', {
            tenant_id_param: tenantId,
        })
        
        if (error) {
            console.error('❌ Error fetching tenant categories:', error)
            return NextResponse.json(
                { error: 'Failed to fetch categories', details: error.message },
                { status: 500 }
            )
        }
        
        if (!data || !data.success) {
            return NextResponse.json(
                { error: data?.error || 'Failed to fetch categories' },
                { status: 404 }
            )
        }
        
        console.log('✅ Fetched tenant categories:', {
            count: data.categories?.length || 0
        })
        
        return NextResponse.json(data)
        
    } catch (error) {
        console.error('❌ Unexpected error in GET /api/admin/tenants/[id]/categories:', error)
        return NextResponse.json(
            { error: 'Internal server error' },
            { status: 500 }
        )
    }
}),
{ logAccess: true }
)

/**
 * POST /api/admin/tenants/[id]/categories
 * Create a new category in tenant's isolated schema
 * Requires: tenant_settings.categories permission
 */
export const POST = withPermissionCheck(
  'tenant_settings.categories',
  withSystemAdminContext(async (request: NextRequest, context, routeParams) => {
    try {
        const tenantId = getRouteId(routeParams)
        const body = await request.json()
        
        // Validate request body
        const validated = createCategorySchema.parse(body)
        
        console.log('➕ Creating tenant category:', {
            tenantId,
            name: validated.name,
            parent_id: validated.parent_id,
            adminUserId: context.userId
        })
        
        const supabase = createSupabaseAdminClient()
        
        const { data, error } = await supabase.rpc('admin_create_tenant_category', {
            tenant_id_param: tenantId,
            category_data: validated as Record<string, unknown>,
        })
        
        if (error) {
            console.error('❌ Error creating tenant category:', error)
            return NextResponse.json(
                { error: 'Failed to create category', details: error.message },
                { status: 500 }
            )
        }
        
        if (!data || !data.success) {
            return NextResponse.json(
                { error: data?.error || 'Failed to create category' },
                { status: 400 }
            )
        }
        
        console.log('✅ Created tenant category:', {
            categoryId: data.category?.id
        })
        
        return NextResponse.json(data, { status: 201 })
        
    } catch (error) {
        console.error('❌ Unexpected error in POST /api/admin/tenants/[id]/categories:', error)
        
        if (error instanceof z.ZodError) {
            return NextResponse.json(
                { error: 'Invalid request body', details: error.errors },
                { status: 400 }
            )
        }
        
        if (error instanceof SyntaxError) {
            return NextResponse.json(
                { error: 'Invalid JSON in request body' },
                { status: 400 }
            )
        }
        
        return NextResponse.json(
            { error: 'Internal server error' },
            { status: 500 }
        )
    }
}),
{ logAccess: true }
)
