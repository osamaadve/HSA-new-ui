import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseAdminClient } from '@/lib/supabase'
import { withSystemAdminContext, getRouteId, RouteParams } from '@/lib/api/with-schema-context'
import { z } from 'zod'

const updateCategorySchema = z.object({
    name_ar: z.string().min(2).max(100).optional(),
    name_en: z.string().max(100).optional().nullable(),
    description_ar: z.string().optional().nullable(),
    description_en: z.string().optional().nullable(),
    parent_id: z.string().uuid().optional().nullable(),
    icon: z.string().max(50).optional().nullable(),
    color: z.string().max(20).optional().nullable(),
    image_media_id: z.string().uuid().optional().nullable(),
    display_order: z.number().int().optional(),
    is_featured: z.boolean().optional(),
    is_active: z.boolean().optional(),
    metadata: z.record(z.unknown()).optional(),
})

/**
 * GET /api/admin/tenants/[id]/product-categories/[categoryId]
 * Get a single product category by ID
 */
export const GET = withSystemAdminContext(async (request: NextRequest, context, routeParams) => {
    try {
        const tenantId = getRouteId(routeParams)
        const categoryId = (routeParams as RouteParams)?.params?.categoryId

        console.log('🔍 Fetching product category:', {
            tenantId,
            categoryId,
            adminUserId: context.userId
        })

        const supabase = createSupabaseAdminClient()

        const { data, error } = await supabase.rpc('admin_get_product_category_by_id', {
            p_tenant_id: tenantId,
            p_category_id: categoryId,
        })

        if (error) {
            console.error('❌ Error fetching product category:', error)
            return NextResponse.json(
                { error: 'Failed to fetch category', details: error.message },
                { status: 500 }
            )
        }

        if (!data || !data.success) {
            return NextResponse.json(
                { error: data?.error || 'Category not found' },
                { status: 404 }
            )
        }

        console.log('✅ Fetched product category:', { categoryId })

        return NextResponse.json(data)

    } catch (error) {
        console.error('❌ Unexpected error in GET /api/admin/tenants/[id]/product-categories/[categoryId]:', error)
        return NextResponse.json(
            { error: 'Internal server error' },
            { status: 500 }
        )
    }
})

/**
 * PATCH /api/admin/tenants/[id]/product-categories/[categoryId]
 * Update a product category
 */
export const PATCH = withSystemAdminContext(async (request: NextRequest, context, routeParams) => {
    try {
        const tenantId = getRouteId(routeParams)
        const categoryId = (routeParams as RouteParams)?.params?.categoryId
        const body = await request.json()
        const validated = updateCategorySchema.parse(body)

        console.log('✏️ Updating product category:', {
            tenantId,
            categoryId,
            updates: Object.keys(validated),
            adminUserId: context.userId
        })

        const supabase = createSupabaseAdminClient()

        const { data, error } = await supabase.rpc('admin_update_product_category', {
            p_tenant_id: tenantId,
            p_category_id: categoryId,
            p_data: validated as Record<string, unknown>,
        })

        if (error) {
            console.error('❌ Error updating product category:', error)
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

        console.log('✅ Updated product category:', { categoryId })

        return NextResponse.json(data)

    } catch (error) {
        console.error('❌ Unexpected error in PATCH /api/admin/tenants/[id]/product-categories/[categoryId]:', error)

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
 * DELETE /api/admin/tenants/[id]/product-categories/[categoryId]
 * Delete a product category
 */
export const DELETE = withSystemAdminContext(async (request: NextRequest, context, routeParams) => {
    try {
        const tenantId = getRouteId(routeParams)
        const categoryId = (routeParams as RouteParams)?.params?.categoryId

        console.log('🗑️ Deleting product category:', {
            tenantId,
            categoryId,
            adminUserId: context.userId
        })

        const supabase = createSupabaseAdminClient()

        const { data, error } = await supabase.rpc('admin_delete_product_category', {
            p_tenant_id: tenantId,
            p_category_id: categoryId,
        })

        if (error) {
            console.error('❌ Error deleting product category:', error)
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

        console.log('✅ Deleted product category:', { categoryId })

        return NextResponse.json(data)

    } catch (error) {
        console.error('❌ Unexpected error in DELETE /api/admin/tenants/[id]/product-categories/[categoryId]:', error)
        return NextResponse.json(
            { error: 'Internal server error' },
            { status: 500 }
        )
    }
})
