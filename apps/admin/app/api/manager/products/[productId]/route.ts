/**
 * API Route: Manager Product by ID
 * 
 * GET - Get single product
 * PATCH - Update product
 * DELETE - Delete product
 */

import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase'
import { withManagerContext } from '@/lib/api/with-schema-context'
import { z } from 'zod'

const updateProductSchema = z.object({
    name_ar: z.string().min(2).max(200).optional(),
    name_en: z.string().max(200).optional().nullable(),
    description_ar: z.string().optional().nullable(),
    description_en: z.string().optional().nullable(),
    short_description_ar: z.string().max(500).optional().nullable(),
    category_id: z.string().uuid().optional().nullable(),
    price: z.number().positive().optional().nullable(),
    sale_price: z.number().positive().optional().nullable(),
    currency: z.string().max(3).optional(),
    thumbnail_url: z.string().url().optional().nullable(),
    images: z.array(z.object({
        url: z.string().url(),
        alt_ar: z.string().optional(),
        order: z.number().optional()
    })).optional(),
    video_url: z.string().url().optional().nullable(),
    sku: z.string().max(50).optional().nullable(),
    stock_quantity: z.number().int().optional(),
    track_inventory: z.boolean().optional(),
    low_stock_threshold: z.number().int().optional(),
    tags: z.array(z.string()).optional(),
    specifications: z.array(z.object({
        key_ar: z.string(),
        value_ar: z.string()
    })).optional(),
    is_featured: z.boolean().optional(),
    is_active: z.boolean().optional(),
    display_order: z.number().int().optional(),
})

/**
 * GET /api/manager/products/[productId]
 * Get single product
 */
export const GET = withManagerContext(async (_request: NextRequest, context, params) => {
    try {
        if (!context.tenantId) {
            return NextResponse.json(
                { error: 'Tenant context required' },
                { status: 400 }
            )
        }

        const resolvedParams = params?.params as { productId?: string } | undefined
        const productId = resolvedParams?.productId

        if (!productId) {
            return NextResponse.json(
                { error: 'Product ID required' },
                { status: 400 }
            )
        }

        const supabase = await createSupabaseServerClient()

        const { data, error } = await supabase.rpc('get_tenant_product_detail', {
            p_tenant_id: context.tenantId,
            p_product_id: productId,
        })

        if (error) {
            console.error('❌ Error fetching product:', error)
            return NextResponse.json(
                { error: 'Failed to fetch product', details: error.message },
                { status: 500 }
            )
        }

        if (!data || !data.success) {
            return NextResponse.json(
                { error: 'Product not found' },
                { status: 404 }
            )
        }

        return NextResponse.json(data)

    } catch (error) {
        console.error('❌ Unexpected error in GET /api/manager/products/[productId]:', error)
        return NextResponse.json(
            { error: 'Internal server error' },
            { status: 500 }
        )
    }
})

/**
 * PATCH /api/manager/products/[productId]
 * Update product
 */
export const PATCH = withManagerContext(async (request: NextRequest, context, params) => {
    try {
        if (!context.tenantId) {
            return NextResponse.json(
                { error: 'Tenant context required' },
                { status: 400 }
            )
        }

        const resolvedParams = params?.params as { productId?: string } | undefined
        const productId = resolvedParams?.productId

        if (!productId) {
            return NextResponse.json(
                { error: 'Product ID required' },
                { status: 400 }
            )
        }

        const body = await request.json()
        const validated = updateProductSchema.parse(body)

        console.log('✏️ Manager: Updating product:', {
            tenantId: context.tenantId,
            productId,
            userId: context.userId
        })

        const supabase = await createSupabaseServerClient()

        const { data, error } = await supabase.rpc('admin_update_product', {
            p_tenant_id: context.tenantId,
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

        console.log('✅ Updated product:', { id: productId })

        return NextResponse.json(data)

    } catch (error) {
        console.error('❌ Unexpected error in PATCH /api/manager/products/[productId]:', error)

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
 * DELETE /api/manager/products/[productId]
 * Delete product
 */
export const DELETE = withManagerContext(async (_request: NextRequest, context, params) => {
    try {
        if (!context.tenantId) {
            return NextResponse.json(
                { error: 'Tenant context required' },
                { status: 400 }
            )
        }

        const resolvedParams = params?.params as { productId?: string } | undefined
        const productId = resolvedParams?.productId

        if (!productId) {
            return NextResponse.json(
                { error: 'Product ID required' },
                { status: 400 }
            )
        }

        console.log('🗑️ Manager: Deleting product:', {
            tenantId: context.tenantId,
            productId,
            userId: context.userId
        })

        const supabase = await createSupabaseServerClient()

        const { data, error } = await supabase.rpc('admin_delete_product', {
            p_tenant_id: context.tenantId,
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

        console.log('✅ Deleted product:', { id: productId })

        return NextResponse.json(data)

    } catch (error) {
        console.error('❌ Unexpected error in DELETE /api/manager/products/[productId]:', error)
        return NextResponse.json(
            { error: 'Internal server error' },
            { status: 500 }
        )
    }
})
