import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseAdminClient } from '@/lib/supabase'
import { withSystemAdminContext, getRouteId } from '@/lib/api/with-schema-context'
import { withPermissionCheck } from '@/lib/auth/api-permission-guard'
import { z } from 'zod'

const createDistrictSchema = z.object({
    code: z.string().min(2, 'Code must be at least 2 characters').max(50),
    name_ar: z.string().min(2, 'Arabic name must be at least 2 characters').max(100),
    name_en: z.string().max(100).optional().nullable(),
    display_order: z.number().int().optional().default(0),
    is_active: z.boolean().optional().default(true),
})

/**
 * GET /api/admin/tenants/[id]/districts
 * List all districts in tenant's isolated schema
 * Requires: tenant_settings.districts permission
 */
export const GET = withPermissionCheck(
  'tenant_settings.districts',
  withSystemAdminContext(async (request: NextRequest, context, routeParams) => {
    try {
        const tenantId = getRouteId(routeParams)
        const searchParams = request.nextUrl.searchParams
        const activeOnly = searchParams.get('active_only') === 'true'

        console.log('📋 Fetching tenant districts:', {
            tenantId,
            activeOnly,
            adminUserId: context.userId
        })

        const supabase = createSupabaseAdminClient()

        const { data, error } = await supabase.rpc('admin_get_tenant_districts', {
            p_tenant_id: tenantId,
            p_active_only: activeOnly,
        })

        if (error) {
            console.error('❌ Error fetching tenant districts:', error)
            return NextResponse.json(
                { error: 'Failed to fetch districts', details: error.message },
                { status: 500 }
            )
        }

        console.log('✅ Fetched tenant districts:', { count: data?.data?.length || 0 })

        return NextResponse.json(data)

    } catch (error) {
        console.error('❌ Unexpected error in GET /api/admin/tenants/[id]/districts:', error)
        return NextResponse.json(
            { error: 'Internal server error' },
            { status: 500 }
        )
    }
}),
{ logAccess: true }
)

/**
 * POST /api/admin/tenants/[id]/districts
 * Create a new district in tenant's isolated schema
 * Requires: tenant_settings.districts permission
 */
export const POST = withPermissionCheck(
  'tenant_settings.districts',
  withSystemAdminContext(async (request: NextRequest, context, routeParams) => {
    try {
        const tenantId = getRouteId(routeParams)
        const body = await request.json()
        const validated = createDistrictSchema.parse(body)

        console.log('➕ Creating tenant district:', {
            tenantId,
            code: validated.code,
            name_ar: validated.name_ar,
            adminUserId: context.userId
        })

        const supabase = createSupabaseAdminClient()

        const { data, error } = await supabase.rpc('admin_create_tenant_district', {
            p_tenant_id: tenantId,
            p_code: validated.code,
            p_name_ar: validated.name_ar,
            p_name_en: validated.name_en,
            p_display_order: validated.display_order,
            p_is_active: validated.is_active,
        })

        if (error) {
            console.error('❌ Error creating tenant district:', error)
            return NextResponse.json(
                { error: 'Failed to create district', details: error.message },
                { status: 500 }
            )
        }

        if (!data || !data.success) {
            return NextResponse.json(
                { error: data?.error || 'Failed to create district' },
                { status: 400 }
            )
        }

        console.log('✅ Created tenant district:', { id: data.id })

        return NextResponse.json(data, { status: 201 })

    } catch (error) {
        console.error('❌ Unexpected error in POST /api/admin/tenants/[id]/districts:', error)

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
