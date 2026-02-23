import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseAdminClient } from '@/lib/supabase'
import { withSystemAdminContext, getRouteId, RouteParams } from '@/lib/api/with-schema-context'
import { z } from 'zod'

const updateDistrictSchema = z.object({
    code: z.string().min(2).max(50).optional(),
    name_ar: z.string().min(2).max(100).optional(),
    name_en: z.string().max(100).optional().nullable(),
    display_order: z.number().int().optional(),
    is_active: z.boolean().optional(),
})

/**
 * GET /api/admin/tenants/[id]/districts/[districtId]
 * Get a single district by ID from tenant's isolated schema
 */
export const GET = withSystemAdminContext(async (request: NextRequest, context, routeParams) => {
    try {
        const tenantId = getRouteId(routeParams)
        const districtId = (routeParams as RouteParams)?.params?.districtId

        console.log('🔍 Fetching tenant district:', {
            tenantId,
            districtId,
            adminUserId: context.userId
        })

        const supabase = createSupabaseAdminClient()

        const { data, error } = await supabase.rpc('admin_get_tenant_district_by_id', {
            p_tenant_id: tenantId,
            p_district_id: districtId,
        })

        if (error) {
            console.error('❌ Error fetching tenant district:', error)
            return NextResponse.json(
                { error: 'Failed to fetch district', details: error.message },
                { status: 500 }
            )
        }

        if (!data || !data.success) {
            return NextResponse.json(
                { error: data?.error || 'District not found' },
                { status: 404 }
            )
        }

        console.log('✅ Fetched tenant district:', { districtId })

        return NextResponse.json(data)

    } catch (error) {
        console.error('❌ Unexpected error in GET /api/admin/tenants/[id]/districts/[districtId]:', error)
        return NextResponse.json(
            { error: 'Internal server error' },
            { status: 500 }
        )
    }
})

/**
 * PATCH /api/admin/tenants/[id]/districts/[districtId]
 * Update a district in tenant's isolated schema
 */
export const PATCH = withSystemAdminContext(async (request: NextRequest, context, routeParams) => {
    try {
        const tenantId = getRouteId(routeParams)
        const districtId = (routeParams as RouteParams)?.params?.districtId
        const body = await request.json()
        const validated = updateDistrictSchema.parse(body)

        console.log('✏️ Updating tenant district:', {
            tenantId,
            districtId,
            updates: Object.keys(validated),
            adminUserId: context.userId
        })

        const supabase = createSupabaseAdminClient()

        const { data, error } = await supabase.rpc('admin_update_tenant_district', {
            p_tenant_id: tenantId,
            p_district_id: districtId,
            p_data: validated as Record<string, unknown>,
        })

        if (error) {
            console.error('❌ Error updating tenant district:', error)
            return NextResponse.json(
                { error: 'Failed to update district', details: error.message },
                { status: 500 }
            )
        }

        if (!data || !data.success) {
            return NextResponse.json(
                { error: data?.error || 'Failed to update district' },
                { status: 400 }
            )
        }

        console.log('✅ Updated tenant district:', { districtId })

        return NextResponse.json(data)

    } catch (error) {
        console.error('❌ Unexpected error in PATCH /api/admin/tenants/[id]/districts/[districtId]:', error)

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
 * DELETE /api/admin/tenants/[id]/districts/[districtId]
 * Delete a district from tenant's isolated schema
 */
export const DELETE = withSystemAdminContext(async (request: NextRequest, context, routeParams) => {
    try {
        const tenantId = getRouteId(routeParams)
        const districtId = (routeParams as RouteParams)?.params?.districtId

        console.log('🗑️ Deleting tenant district:', {
            tenantId,
            districtId,
            adminUserId: context.userId
        })

        const supabase = createSupabaseAdminClient()

        const { data, error } = await supabase.rpc('admin_delete_tenant_district', {
            p_tenant_id: tenantId,
            p_district_id: districtId,
        })

        if (error) {
            console.error('❌ Error deleting tenant district:', error)
            return NextResponse.json(
                { error: 'Failed to delete district', details: error.message },
                { status: 500 }
            )
        }

        if (!data || !data.success) {
            return NextResponse.json(
                { error: data?.error || 'Failed to delete district' },
                { status: 400 }
            )
        }

        console.log('✅ Deleted tenant district:', { districtId })

        return NextResponse.json(data)

    } catch (error) {
        console.error('❌ Unexpected error in DELETE /api/admin/tenants/[id]/districts/[districtId]:', error)
        return NextResponse.json(
            { error: 'Internal server error' },
            { status: 500 }
        )
    }
})
