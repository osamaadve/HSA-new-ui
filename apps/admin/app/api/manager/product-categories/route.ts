/**
 * API Route: Manager Product Categories
 * 
 * GET - List all product categories in tenant
 * POST - Create a new product category
 */

import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase'
import { withManagerContext } from '@/lib/api/with-schema-context'
import { z } from 'zod'

const createCategorySchema = z.object({
    name_ar: z.string().min(2, 'Category name must be at least 2 characters').max(100),
    name_en: z.string().max(100).optional().nullable(),
    description_ar: z.string().optional().nullable(),
    description_en: z.string().optional().nullable(),
    parent_id: z.string().uuid().optional().nullable(),
    icon: z.string().max(50).optional().nullable(),
    color: z.string().max(20).optional().nullable(),
    image_media_id: z.string().uuid().optional().nullable(),
    display_order: z.number().int().default(0),
    is_featured: z.boolean().default(false),
    is_active: z.boolean().default(true),
    metadata: z.record(z.unknown()).optional().default({}),
})

/**
 * GET /api/manager/product-categories
 * List all product categories in tenant
 */
export const GET = withManagerContext(async (request: NextRequest, context) => {
    try {
        if (!context.tenantId) {
            return NextResponse.json(
                { error: 'Tenant context required' },
                { status: 400 }
            )
        }

        const searchParams = request.nextUrl.searchParams
        const includeInactive = searchParams.get('include_inactive') === 'true'

        console.log('📂 Manager: Fetching product categories:', {
            tenantId: context.tenantId,
            includeInactive,
            userId: context.userId
        })

        const supabase = await createSupabaseServerClient()

        const { data, error } = await supabase.rpc('get_tenant_product_categories', {
            p_tenant_id: context.tenantId,
            p_parent_id: searchParams.get('parent_id') || null,
            p_include_inactive: includeInactive,
            p_fetch_all: searchParams.get('fetch_all') !== 'false', // Default to true for admin UI
        })

        if (error) {
            console.error('❌ Error fetching product categories:', error)
            return NextResponse.json(
                { error: 'Failed to fetch product categories', details: error.message },
                { status: 500 }
            )
        }

        console.log('✅ Fetched product categories:', { count: data?.length || 0 })

        return NextResponse.json({
            success: true,
            data: data || []
        })

    } catch (error) {
        console.error('❌ Unexpected error in GET /api/manager/product-categories:', error)
        return NextResponse.json(
            { error: 'Internal server error' },
            { status: 500 }
        )
    }
})

/**
 * POST /api/manager/product-categories
 * Create a new product category
 */
export const POST = withManagerContext(async (request: NextRequest, context) => {
    try {
        if (!context.tenantId) {
            return NextResponse.json(
                { error: 'Tenant context required' },
                { status: 400 }
            )
        }

        const body = await request.json()
        const validated = createCategorySchema.parse(body)

        console.log('➕ Manager: Creating product category:', {
            tenantId: context.tenantId,
            categoryName: validated.name_ar,
            userId: context.userId
        })

        const supabase = await createSupabaseServerClient()

        const { data, error } = await supabase.rpc('admin_create_product_category', {
            p_tenant_id: context.tenantId,
            p_name_ar: validated.name_ar,
            p_name_en: validated.name_en,
            p_description_ar: validated.description_ar,
            p_description_en: validated.description_en,
            p_parent_id: validated.parent_id,
            p_icon: validated.icon,
            p_color: validated.color,
            p_image_media_id: validated.image_media_id,
            p_display_order: validated.display_order,
            p_is_featured: validated.is_featured,
            p_is_active: validated.is_active,
            p_metadata: validated.metadata,
        })

        if (error) {
            console.error('❌ Error creating product category:', error)
            return NextResponse.json(
                { error: 'Failed to create product category', details: error.message },
                { status: 500 }
            )
        }

        if (!data || !data.success) {
            return NextResponse.json(
                { error: data?.error || 'Failed to create product category' },
                { status: 400 }
            )
        }

        console.log('✅ Created product category:', { id: data.id })

        return NextResponse.json(data, { status: 201 })

    } catch (error) {
        console.error('❌ Unexpected error in POST /api/manager/product-categories:', error)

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
