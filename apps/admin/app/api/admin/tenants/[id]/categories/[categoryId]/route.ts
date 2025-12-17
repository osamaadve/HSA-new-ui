import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseAdminClient } from '@/lib/supabase'
import { withSystemAdminContext } from '@/lib/api/with-schema-context'
import { z } from 'zod'

// Validation schema for updating a category
const updateCategorySchema = z.object({
    name: z.string().min(2, 'Name must be at least 2 characters').max(100).optional(),
    description: z.string().optional(),
    parent_id: z.string().uuid('Must be a valid UUID').optional().nullable(),
    is_active: z.boolean().optional(),
    default_priority_id: z.string().uuid('Must be a valid UUID').optional().nullable(),
    default_team_id: z.string().uuid('Must be a valid UUID').optional().nullable(),
})

/**
 * PATCH /api/admin/tenants/[id]/categories/[categoryId]
 * Update a category in tenant's isolated schema
 */
export const PATCH = withSystemAdminContext(async (request: NextRequest, context, { params }) => {
    try {
        const tenantId = params.id
        const categoryId = params.categoryId

        const body = await request.json()
        const validated = updateCategorySchema.parse(body)

        console.log('✏️ Updating tenant category:', {
            tenantId,
            categoryId,
            updates: Object.keys(validated),
            adminUserId: context.userId
        })

        const supabase = createSupabaseAdminClient()

        const { data, error } = await supabase.rpc('admin_update_tenant_category', {
            tenant_id_param: tenantId,
            category_id_param: categoryId,
            category_data: validated as any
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
                { error: data?.error || 'Failed to update category' },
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
export const DELETE = withSystemAdminContext(async (request: NextRequest, context, { params }) => {
    try {
        const tenantId = params.id
        const categoryId = params.categoryId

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
