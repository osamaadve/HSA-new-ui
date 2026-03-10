import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseAdminClient } from '@/lib/supabase'
import { withSystemAdminContext, getRouteId, RouteParams } from '@/lib/api/with-schema-context'
import { z } from 'zod'

const updateServiceSchema = z.object({
    section_code: z.string().min(2).max(20).optional(),
    section_name_ar: z.string().min(2).max(100).optional(),
    service_name_ar: z.string().min(2).max(200).optional(),
    description_ar: z.string().optional().nullable(),
    agency_name_ar: z.string().max(200).optional().nullable(),
    conditions: z.array(z.string()).optional(),
    required_documents: z.array(z.string()).optional(),
    fees_text: z.string().max(100).optional().nullable(),
    fees_amount: z.number().int().optional().nullable(),
    duration_text: z.string().max(100).optional().nullable(),
    duration_hours: z.number().int().optional().nullable(),
    workflow: z.array(z.object({
        step: z.number(),
        text: z.string()
    })).optional(),
    legal_reference: z.string().optional().nullable(),
    category_id: z.string().uuid().optional().nullable(),
    display_order: z.number().int().nonnegative().optional().nullable(),
    is_active: z.boolean().optional(),
    // Media fields for Product & Service Display
    thumbnail_url: z.preprocess(
        (v) => (v === '' ? null : v),
        z.string().url().optional().nullable()
    ),
    images: z.array(z.object({
        url: z.string().url(),
        alt_ar: z.string().optional(),
        alt_en: z.string().optional(),
        order: z.number().optional()
    })).optional(),
    video_url: z.preprocess(
        (v) => (v === '' ? null : v),
        z.string().url().optional().nullable()
    ),
    gallery_enabled: z.boolean().optional(),
    is_featured: z.boolean().optional(),
})

/**
 * GET /api/admin/tenants/[id]/services/[serviceId]
 * Get a single service by ID from tenant's service catalog
 */
export const GET = withSystemAdminContext(async (request: NextRequest, context, routeParams) => {
    try {
        const tenantId = getRouteId(routeParams)
        const serviceId = (routeParams as RouteParams)?.params?.serviceId

        console.log('🔍 Fetching tenant service:', {
            tenantId,
            serviceId,
            adminUserId: context.userId
        })

        const supabase = createSupabaseAdminClient()

        const { data, error } = await supabase.rpc('admin_get_tenant_service_by_id', {
            p_tenant_id: tenantId,
            p_service_id: serviceId,
        })

        if (error) {
            console.error('❌ Error fetching tenant service:', error)
            return NextResponse.json(
                { error: 'Failed to fetch service', details: error.message },
                { status: 500 }
            )
        }

        if (!data || !data.success) {
            return NextResponse.json(
                { error: data?.error || 'Service not found' },
                { status: 404 }
            )
        }

        console.log('✅ Fetched tenant service:', { serviceId })

        return NextResponse.json(data)

    } catch (error) {
        console.error('❌ Unexpected error in GET /api/admin/tenants/[id]/services/[serviceId]:', error)
        return NextResponse.json(
            { error: 'Internal server error' },
            { status: 500 }
        )
    }
})

/**
 * PATCH /api/admin/tenants/[id]/services/[serviceId]
 * Update a service in tenant's service catalog
 */
export const PATCH = withSystemAdminContext(async (request: NextRequest, context, routeParams) => {
    try {
        const tenantId = getRouteId(routeParams)
        const serviceId = (routeParams as RouteParams)?.params?.serviceId
        const body = await request.json()
        const validated = updateServiceSchema.parse(body)

        console.log('✏️ Updating tenant service:', {
            tenantId,
            serviceId,
            updates: Object.keys(validated),
            adminUserId: context.userId
        })

        const supabase = createSupabaseAdminClient()

        const { data, error } = await supabase.rpc('admin_update_tenant_service', {
            p_tenant_id: tenantId,
            p_service_id: serviceId,
            p_data: validated as Record<string, unknown>,
        })

        if (error) {
            console.error('❌ Error updating tenant service:', error)
            return NextResponse.json(
                { error: 'Failed to update service', details: error.message },
                { status: 500 }
            )
        }

        if (!data || !data.success) {
            return NextResponse.json(
                { error: data?.error || 'Failed to update service' },
                { status: 400 }
            )
        }

        console.log('✅ Updated tenant service:', { serviceId })

        return NextResponse.json(data)

    } catch (error) {
        console.error('❌ Unexpected error in PATCH /api/admin/tenants/[id]/services/[serviceId]:', error)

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
 * DELETE /api/admin/tenants/[id]/services/[serviceId]
 * Delete a service from tenant's service catalog
 */
export const DELETE = withSystemAdminContext(async (request: NextRequest, context, routeParams) => {
    try {
        const tenantId = getRouteId(routeParams)
        const serviceId = (routeParams as RouteParams)?.params?.serviceId

        console.log('🗑️ Deleting tenant service:', {
            tenantId,
            serviceId,
            adminUserId: context.userId
        })

        const supabase = createSupabaseAdminClient()

        const { data, error } = await supabase.rpc('admin_delete_tenant_service', {
            p_tenant_id: tenantId,
            p_service_id: serviceId,
        })

        if (error) {
            console.error('❌ Error deleting tenant service:', error)
            return NextResponse.json(
                { error: 'Failed to delete service', details: error.message },
                { status: 500 }
            )
        }

        if (!data || !data.success) {
            return NextResponse.json(
                { error: data?.error || 'Failed to delete service' },
                { status: 400 }
            )
        }

        console.log('✅ Deleted tenant service:', { serviceId })

        return NextResponse.json(data)

    } catch (error) {
        console.error('❌ Unexpected error in DELETE /api/admin/tenants/[id]/services/[serviceId]:', error)
        return NextResponse.json(
            { error: 'Internal server error' },
            { status: 500 }
        )
    }
})
