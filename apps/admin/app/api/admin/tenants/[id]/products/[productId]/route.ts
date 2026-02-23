import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseAdminClient } from '@/lib/supabase'
import { withSystemAdminContext, getRouteId, RouteParams } from '@/lib/api/with-schema-context'
import { z } from 'zod'

const updateProductSchema = z.object({
    name_ar: z.string().min(2).max(200).optional(),
    name_en: z.string().max(200).optional().nullable(),
    description_ar: z.string().optional().nullable(),
    description_en: z.string().optional().nullable(),
    short_description_ar: z.string().max(500).optional().nullable(),
    category_id: z.string().uuid().optional().nullable(),
    // Pricing
    price: z.number().positive().optional().nullable(),
    sale_price: z.number().positive().optional().nullable(),
    currency: z.string().max(3).optional(),
    // Media
    thumbnail_url: z.string().url().optional().nullable(),
    images: z.array(z.object({
        url: z.string().url(),
        alt_ar: z.string().optional(),
        alt_en: z.string().optional(),
        order: z.number().optional()
    })).optional(),
    video_url: z.string().url().optional().nullable(),
    // Inventory
    sku: z.string().max(50).optional().nullable(),
    stock_quantity: z.number().int().optional(),
    track_inventory: z.boolean().optional(),
    low_stock_threshold: z.number().int().optional(),
    // Metadata
    tags: z.array(z.string()).optional(),
    specifications: z.array(z.object({
        key_ar: z.string(),
        value_ar: z.string(),
        key_en: z.string().optional(),
        value_en: z.string().optional()
    })).optional(),
    // Display
    is_featured: z.boolean().optional(),
    is_active: z.boolean().optional(),
    display_order: z.number().int().optional(),
})

/**
 * GET /api/admin/tenants/[id]/products/[productId]
 * Get a single product by ID
 */
export const GET = withSystemAdminContext(async (request: NextRequest, context, routeParams) => {
    try {
        const tenantId = getRouteId(routeParams)
        const productId = (routeParams as RouteParams)?.params?.productId

        console.log('🔍 Fetching product:', {
            tenantId,
            productId,
            adminUserId: context.userId
        })

        const supabase = createSupabaseAdminClient()

        const { data, error } = await supabase.rpc('get_tenant_product_detail', {
            p_tenant_id: tenantId,
            p_product_id: productId,
        })

        if (error) {
            console.error('❌ Error fetching product:', error)
            return NextResponse.json(
                { error: 'Failed to fetch product', details: error.message },
                { status: 500 }
            )
        }

        if (!data || data.error) {
            return NextResponse.json(
                { error: data?.error || 'Product not found' },
                { status: 404 }
            )
        }

        console.log('✅ Fetched product:', { productId })

        return NextResponse.json({
            success: true,
            data: data
        })

    } catch (error) {
        console.error('❌ Unexpected error in GET /api/admin/tenants/[id]/products/[productId]:', error)
        return NextResponse.json(
            { error: 'Internal server error' },
            { status: 500 }
        )
    }
})

/**
 * PATCH /api/admin/tenants/[id]/products/[productId]
 * Update a product
 */
export const PATCH = withSystemAdminContext(async (request: NextRequest, context, routeParams) => {
    try {
        const tenantId = getRouteId(routeParams)
        const productId = (routeParams as RouteParams)?.params?.productId
        const body = await request.json()
        const validated = updateProductSchema.parse(body)

        console.log('✏️ Updating product:', {
            tenantId,
            productId,
            updates: Object.keys(validated),
            adminUserId: context.userId
        })

        const supabase = createSupabaseAdminClient()

        const { data, error } = await supabase.rpc('admin_update_product', {
            p_tenant_id: tenantId,
            p_product_id: productId,
            p_data: validated as Record<string, unknown>,
        })

        if (error) {
            console.error('❌ Error updating product:', error)
            return NextResponse.json(
                { error: 'Failed to update product', details: error.message },
                { status: 500 }
            )
        }

        if (!data || !data.success) {
            return NextResponse.json(
                { error: data?.error || 'Failed to update product' },
                { status: 400 }
            )
        }

        console.log('✅ Updated product:', { productId })

        return NextResponse.json(data)

    } catch (error) {
        console.error('❌ Unexpected error in PATCH /api/admin/tenants/[id]/products/[productId]:', error)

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
 * DELETE /api/admin/tenants/[id]/products/[productId]
 * Delete a product
 */
export const DELETE = withSystemAdminContext(async (request: NextRequest, context, routeParams) => {
    try {
        const tenantId = getRouteId(routeParams)
        const productId = (routeParams as RouteParams)?.params?.productId

        console.log('🗑️ Deleting product:', {
            tenantId,
            productId,
            adminUserId: context.userId
        })

        const supabase = createSupabaseAdminClient()

        const { data, error } = await supabase.rpc('admin_delete_product', {
            p_tenant_id: tenantId,
            p_product_id: productId,
        })

        if (error) {
            console.error('❌ Error deleting product:', error)
            return NextResponse.json(
                { error: 'Failed to delete product', details: error.message },
                { status: 500 }
            )
        }

        if (!data || !data.success) {
            return NextResponse.json(
                { error: data?.error || 'Failed to delete product' },
                { status: 400 }
            )
        }

        console.log('✅ Deleted product:', { productId })

        return NextResponse.json(data)

    } catch (error) {
        console.error('❌ Unexpected error in DELETE /api/admin/tenants/[id]/products/[productId]:', error)
        return NextResponse.json(
            { error: 'Internal server error' },
            { status: 500 }
        )
    }
})
