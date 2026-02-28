import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseAdminClient } from '@/lib/supabase'
import { withSystemAdminContext, getRouteId } from '@/lib/api/with-schema-context'
import { withPermissionCheck } from '@/lib/auth/api-permission-guard'
import { z } from 'zod'

const createProductSchema = z.object({
    name_ar: z.string().min(2, 'الاسم العربي مطلوب').max(200),
    name_en: z.string().max(200).optional().nullable(),
    description_ar: z.string().optional().nullable(),
    description_en: z.string().optional().nullable(),
    short_description_ar: z.string().max(500).optional().nullable(),
    category_id: z.string().uuid().optional().nullable(),
    // Pricing
    price: z.number().positive().optional().nullable(),
    sale_price: z.number().positive().optional().nullable(),
    currency: z.string().max(3).optional().default('SAR'),
    // Media
    thumbnail_url: z.string().url().optional().nullable(),
    images: z.array(z.object({
        url: z.string().url(),
        alt_ar: z.string().optional(),
        alt_en: z.string().optional(),
        order: z.number().optional()
    })).optional().default([]),
    video_url: z.string().url().optional().nullable(),
    // Inventory
    sku: z.string().max(50).optional().nullable(),
    stock_quantity: z.number().int().optional().default(0),
    track_inventory: z.boolean().optional().default(false),
    low_stock_threshold: z.number().int().optional().default(5),
    // Metadata
    tags: z.array(z.string()).optional().default([]),
    specifications: z.array(z.object({
        key_ar: z.string(),
        value_ar: z.string(),
        key_en: z.string().optional(),
        value_en: z.string().optional()
    })).optional().default([]),
    // Display
    is_featured: z.boolean().optional().default(false),
    is_active: z.boolean().optional().default(true),
    display_order: z.number().int().optional().default(0),
})

/**
 * GET /api/admin/tenants/[id]/products
 * List all products for a tenant
 * Requires: tenant_settings.products permission
 */
export const GET = withPermissionCheck(
  'tenant_settings.products',
  withSystemAdminContext(async (request: NextRequest, context, routeParams) => {
    try {
        const tenantId = getRouteId(routeParams)
        const searchParams = request.nextUrl.searchParams

        console.log('📋 Fetching products:', {
            tenantId,
            categoryId: searchParams.get('category_id'),
            search: searchParams.get('search'),
            adminUserId: context.userId
        })

        const supabase = createSupabaseAdminClient()

        const { data, error } = await supabase.rpc('search_tenant_products', {
            p_tenant_id: tenantId,
            p_query: searchParams.get('search') || null,
            p_category_id: searchParams.get('category_id') || null,
            p_featured_only: searchParams.get('featured_only') === 'true',
            p_min_price: searchParams.get('min_price') ? parseFloat(searchParams.get('min_price')!) : null,
            p_max_price: searchParams.get('max_price') ? parseFloat(searchParams.get('max_price')!) : null,
            p_max_results: parseInt(searchParams.get('limit') || '50'),
        })

        if (error) {
            console.error('❌ Error fetching products:', error)
            return NextResponse.json(
                { error: 'Failed to fetch products', details: error.message },
                { status: 500 }
            )
        }

        console.log('✅ Fetched products:', { count: data?.length || 0 })

        return NextResponse.json({
            success: true,
            data: data || []
        })

    } catch (error) {
        console.error('❌ Unexpected error in GET /api/admin/tenants/[id]/products:', error)
        return NextResponse.json(
            { error: 'Internal server error' },
            { status: 500 }
        )
    }
}),
{ logAccess: true }
)

/**
 * POST /api/admin/tenants/[id]/products
 * Create a new product
 * Requires: tenant_settings.products permission
 */
export const POST = withPermissionCheck(
  'tenant_settings.products',
  withSystemAdminContext(async (request: NextRequest, context, routeParams) => {
    try {
        const tenantId = getRouteId(routeParams)
        const body = await request.json()
        const validated = createProductSchema.parse(body)

        console.log('➕ Creating product:', {
            tenantId,
            name: validated.name_ar,
            sku: validated.sku,
            adminUserId: context.userId
        })

        const supabase = createSupabaseAdminClient()

        const { data, error } = await supabase.rpc('admin_create_product', {
            p_tenant_id: tenantId,
            p_name_ar: validated.name_ar,
            p_name_en: validated.name_en,
            p_description_ar: validated.description_ar,
            p_description_en: validated.description_en,
            p_short_description_ar: validated.short_description_ar,
            p_category_id: validated.category_id,
            p_price: validated.price,
            p_sale_price: validated.sale_price,
            p_currency: validated.currency,
            p_thumbnail_url: validated.thumbnail_url,
            p_images: validated.images,
            p_video_url: validated.video_url,
            p_sku: validated.sku,
            p_stock_quantity: validated.stock_quantity,
            p_track_inventory: validated.track_inventory,
            p_low_stock_threshold: validated.low_stock_threshold,
            p_tags: validated.tags,
            p_specifications: validated.specifications,
            p_is_featured: validated.is_featured,
            p_is_active: validated.is_active,
            p_display_order: validated.display_order,
        })

        if (error) {
            console.error('❌ Error creating product:', error)
            return NextResponse.json(
                { error: 'Failed to create product', details: error.message },
                { status: 500 }
            )
        }

        if (!data || !data.success) {
            return NextResponse.json(
                { error: data?.error || 'Failed to create product' },
                { status: 400 }
            )
        }

        console.log('✅ Created product:', { id: data.id })

        return NextResponse.json(data, { status: 201 })

    } catch (error) {
        console.error('❌ Unexpected error in POST /api/admin/tenants/[id]/products:', error)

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
}),
{ logAccess: true }
)
