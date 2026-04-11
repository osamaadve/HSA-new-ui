/**
 * API Route: Manager Product Category by ID
 * 
 * GET - Get single product category
 * PATCH - Update product category
 * DELETE - Delete product category
 */

import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase'
import { withManagerContext } from '@/lib/api/with-schema-context'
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
 * GET /api/manager/product-categories/[categoryId]
 * Get single product category
 */
export const GET = withManagerContext(async (_request: NextRequest, context, params) => {
    try {
        if (!context.tenantId) {
            return NextResponse.json(
                { error: 'Tenant context required' },
                { status: 400 }
            )
        }

        const resolvedParams = params?.params as { categoryId?: string } | undefined
        const categoryId = resolvedParams?.categoryId

        if (!categoryId) {
            return NextResponse.json(
                { error: 'Category ID required' },
                { status: 400 }
            )
        }

        console.log('🔍 Manager: Fetching product category:', {
            tenantId: context.tenantId,
            categoryId,
            userId: context.userId
        })

        const supabase = await createSupabaseServerClient()

        const { data, error } = await supabase.rpc('admin_get_product_category_by_id', {
            p_tenant_id: context.tenantId,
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
        console.error('❌ Unexpected error in GET /api/manager/product-categories/[categoryId]:', error)
        return NextResponse.json(
            { error: 'Internal server error' },
            { status: 500 }
        )
    }
})

/**
 * PATCH /api/manager/product-categories/[categoryId]
 * Update product category
 */
export const PATCH = withManagerContext(async (request: NextRequest, context, params) => {
    try {
        if (!context.tenantId) {
            return NextResponse.json(
                { error: 'Tenant context required' },
                { status: 400 }
            )
        }

        const resolvedParams = params?.params as { categoryId?: string } | undefined
        const categoryId = resolvedParams?.categoryId

        if (!categoryId) {
            return NextResponse.json(
                { error: 'Category ID required' },
                { status: 400 }
            )
        }

        const body = await request.json()
        const validated = updateCategorySchema.parse(body)

        console.log('✏️ Manager: Updating product category:', {
            tenantId: context.tenantId,
            categoryId,
            userId: context.userId
        })

        const supabase = await createSupabaseServerClient()

        const { data, error } = await supabase.rpc('admin_update_product_category', {
            p_tenant_id: context.tenantId,
            p_category_id: categoryId,
            p_data: validated as Record<string, unknown>,
        })

        if (error) {
            console.error('❌ Error updating product category:', error)
            return NextResponse.json(
                { error: 'Failed to update product category', details: error.message },
                { status: 500 }
            )
        }

        if (!data || !data.success) {
            return NextResponse.json(
                { error: data?.error || 'Failed to update product category' },
                { status: 400 }
            )
        }

        console.log('✅ Updated product category:', { id: categoryId })

        return NextResponse.json(data)

    } catch (error) {
        console.error('❌ Unexpected error in PATCH /api/manager/product-categories/[categoryId]:', error)

        if (error instanceof z.ZodError) {
            return NextResponse.json(
                { error: 'Validation failed', details: error.errors },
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
 * DELETE /api/manager/product-categories/[categoryId]
 * Delete product category
 */
export const DELETE = withManagerContext(async (_request: NextRequest, context, params) => {
    try {
        if (!context.tenantId) {
            return NextResponse.json(
                { error: 'Tenant context required' },
                { status: 400 }
            )
        }

        const resolvedParams = params?.params as { categoryId?: string } | undefined
        const categoryId = resolvedParams?.categoryId

        if (!categoryId) {
            return NextResponse.json(
                { error: 'Category ID required' },
                { status: 400 }
            )
        }

        console.log('🗑️ Manager: Deleting product category:', {
            tenantId: context.tenantId,
            categoryId,
            userId: context.userId
        })

        const supabase = await createSupabaseServerClient()

        const { data, error } = await supabase.rpc('admin_delete_product_category', {
            p_tenant_id: context.tenantId,
            p_category_id: categoryId,
        })

        if (error) {
            console.error('❌ Error deleting product category:', error)
            return NextResponse.json(
                { error: 'Failed to delete product category', details: error.message },
                { status: 500 }
            )
        }

        if (!data || !data.success) {
            return NextResponse.json(
                { error: data?.error || 'Failed to delete product category' },
                { status: 400 }
            )
        }

        console.log('✅ Deleted product category:', { id: categoryId })

        return NextResponse.json(data)

    } catch (error) {
        console.error('❌ Unexpected error in DELETE /api/manager/product-categories/[categoryId]:', error)
        return NextResponse.json(
            { error: 'Internal server error' },
            { status: 500 }
        )
    }
})
