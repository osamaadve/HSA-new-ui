import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseAdminClient } from '@/lib/supabase'
import { withSystemAdminContext, getRouteId, RouteParams } from '@/lib/api/with-schema-context'
import { z } from 'zod'

// Validation schema for updating a category
const updateCategorySchema = z.object({
    name: z.string().min(2, 'Name must be at least 2 characters').max(100).optional(),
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
})

/**
 * PATCH /api/admin/tenants/[id]/categories/[categoryId]
 * Update a category in tenant's isolated schema
 * 
 * VALIDATION: Subcategories (parent_id IS NOT NULL) MUST have a default_priority_id.
 * This validation checks the RESULTING state after applying the update.
 */
export const PATCH = withSystemAdminContext(async (request: NextRequest, context, routeParams) => {
    try {
        const tenantId = getRouteId(routeParams)
        const categoryId = (routeParams as RouteParams)?.params?.categoryId

        const body = await request.json()
        const validated = updateCategorySchema.parse(body)

        console.log('✏️ Updating tenant category:', {
            tenantId,
            categoryId,
            updates: Object.keys(validated),
            adminUserId: context.userId
        })

        const supabase = createSupabaseAdminClient()

        // Step 1: Fetch existing category to compute resulting state
        const { data: existingData, error: fetchError } = await supabase.rpc('admin_get_tenant_category_by_id', {
            tenant_id_param: tenantId,
            category_id_param: categoryId
        })

        if (fetchError || !existingData?.success) {
            console.error('❌ Error fetching existing category:', fetchError || existingData?.error)
            return NextResponse.json(
                { error: existingData?.error || 'Category not found' },
                { status: 404 }
            )
        }

        const existingCategory = existingData.category

        // Step 2: Compute resulting state (new value if provided, else existing)
        const resultingParentId = validated.parent_id !== undefined 
            ? validated.parent_id 
            : existingCategory.parent_id

        const resultingPriorityId = validated.default_priority_id !== undefined
            ? validated.default_priority_id
            : existingCategory.default_priority_id

        // Step 3: Validate subcategory rule - subcategories MUST have priority
        if (resultingParentId !== null && resultingPriorityId === null) {
            console.warn('⚠️ Blocked invalid update: subcategory without priority', {
                categoryId,
                resultingParentId,
                resultingPriorityId
            })
            return NextResponse.json({
                error: 'Subcategories must have a default priority',
                field: 'default_priority_id',
                code: 'SUBCATEGORY_REQUIRES_PRIORITY',
                details: 'Either provide a default_priority_id or remove the parent_id to make this a root category.'
            }, { status: 400 })
        }

        // Step 4: Proceed with update
        const { data, error } = await supabase.rpc('admin_update_tenant_category', {
            tenant_id_param: tenantId,
            category_id_param: categoryId,
            category_data: validated as Record<string, unknown>
        })

        if (error) {
            console.error('❌ Error updating tenant category:', error)
            return NextResponse.json(
                { error: 'Failed to update category', details: error.message },
                { status: 500 }
            )
        }

        if (!data || !data.success) {
            return NextResponse.json(
                { error: data?.error || 'Failed to update category', code: data?.code, field: data?.field },
                { status: 400 }
            )
        }

        console.log('✅ Updated tenant category:', { categoryId })

        return NextResponse.json(data)

    } catch (error) {
        console.error('❌ Unexpected error in PATCH /api/admin/tenants/[id]/categories/[categoryId]:', error)

        if (error instanceof z.ZodError) {
            return NextResponse.json(
                { error: 'Validation failed', details: error.errors },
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
})

/**
 * DELETE /api/admin/tenants/[id]/categories/[categoryId]
 * Delete a category from tenant's isolated schema
 */
export const DELETE = withSystemAdminContext(async (request: NextRequest, context, routeParams) => {
    try {
        const tenantId = getRouteId(routeParams)
        const categoryId = (routeParams as RouteParams)?.params?.categoryId

        console.log('🗑️ Deleting tenant category:', {
            tenantId,
            categoryId,
            adminUserId: context.userId
        })

        const supabase = createSupabaseAdminClient()

        const { data, error } = await supabase.rpc('admin_delete_tenant_category', {
            tenant_id_param: tenantId,
            category_id_param: categoryId,
        })

        if (error) {
            console.error('❌ Error deleting tenant category:', error)
            return NextResponse.json(
                { error: 'Failed to delete category', details: error.message },
                { status: 500 }
            )
        }

        if (!data || !data.success) {
            return NextResponse.json(
                { error: data?.error || 'Failed to delete category' },
                { status: 400 }
            )
        }

        console.log('✅ Deleted tenant category:', { categoryId })

        return NextResponse.json(data)

    } catch (error) {
        console.error('❌ Unexpected error in DELETE /api/admin/tenants/[id]/categories/[categoryId]:', error)
        return NextResponse.json(
            { error: 'Internal server error' },
            { status: 500 }
        )
    }
})
