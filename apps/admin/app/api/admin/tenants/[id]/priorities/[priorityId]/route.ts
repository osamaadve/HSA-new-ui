import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseAdminClient } from '@/lib/supabase'
import { withSystemAdminContext, getRouteId, RouteParams } from '@/lib/api/with-schema-context'
import { z } from 'zod'

// Validation schema for updating a priority
const updatePrioritySchema = z.object({
    name: z.string().min(2, 'Name must be at least 2 characters').max(50).optional(),
    level: z.coerce.number().int().min(1).max(10).optional(),
    color: z.string().regex(/^#[0-9A-Fa-f]{6}$/, 'Must be a valid hex color').optional(),
    response_time_hours: z.coerce.number().int().min(1).max(720).optional(),
    resolution_time_hours: z.coerce.number().int().min(1).max(720).optional(),
    is_default: z.boolean().optional(),
})

/**
 * PATCH /api/admin/tenants/[id]/priorities/[priorityId]
 * Update a priority in tenant's isolated schema
 */
export const PATCH = withSystemAdminContext(async (request: NextRequest, context, routeParams) => {
    try {
        const tenantId = getRouteId(routeParams)
        const priorityId = (routeParams as RouteParams)?.params?.priorityId

        const body = await request.json()
        const validated = updatePrioritySchema.parse(body)

        console.log('✏️ Updating tenant priority:', {
            tenantId,
            priorityId,
            updates: Object.keys(validated),
            adminUserId: context.userId
        })

        const supabase = createSupabaseAdminClient()

        const { data, error } = await supabase.rpc('admin_update_tenant_priority', {
            tenant_id_param: tenantId,
            priority_id_param: priorityId,
            priority_data: validated as Record<string, unknown>
        })

        if (error) {
            console.error('❌ Error updating tenant priority:', error)
            return NextResponse.json(
                { error: 'Failed to update priority', details: error.message },
                { status: 500 }
            )
        }

        if (!data || !data.success) {
            return NextResponse.json(
                { error: data?.error || 'Failed to update priority' },
                { status: 400 }
            )
        }

        console.log('✅ Updated tenant priority:', { priorityId })

        return NextResponse.json(data)

    } catch (error) {
        console.error('❌ Unexpected error in PATCH /api/admin/tenants/[id]/priorities/[priorityId]:', error)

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
 * DELETE /api/admin/tenants/[id]/priorities/[priorityId]
 * Delete a priority from tenant's isolated schema
 * 
 * Returns 409 Conflict if priority has dependencies (subcategories or active tickets)
 */
export const DELETE = withSystemAdminContext(async (request: NextRequest, context, routeParams) => {
    try {
        const tenantId = getRouteId(routeParams)
        const priorityId = (routeParams as RouteParams)?.params?.priorityId

        console.log('🗑️ Deleting tenant priority:', {
            tenantId,
            priorityId,
            adminUserId: context.userId
        })

        const supabase = createSupabaseAdminClient()

        const { data, error } = await supabase.rpc('admin_delete_tenant_priority', {
            tenant_id_param: tenantId,
            priority_id_param: priorityId,
        })

        if (error) {
            console.error('❌ Error deleting tenant priority:', error)
            return NextResponse.json(
                { error: 'Failed to delete priority', details: error.message },
                { status: 500 }
            )
        }

        if (!data || !data.success) {
            // Check for dependency-related errors - return 409 Conflict
            const dependencyErrorCodes = [
                'PRIORITY_HAS_CATEGORY_DEPENDENCIES',
                'PRIORITY_HAS_ACTIVE_TICKETS',
                'CANNOT_DELETE_DEFAULT',
                'FOREIGN_KEY_VIOLATION'
            ]
            
            const statusCode = dependencyErrorCodes.includes(data?.code) ? 409 : 400
            
            console.warn('⚠️ Priority deletion blocked:', {
                priorityId,
                code: data?.code,
                categoryCount: data?.category_count,
                ticketCount: data?.active_ticket_count
            })
            
            return NextResponse.json({
                error: data?.error || 'Failed to delete priority',
                code: data?.code,
                category_count: data?.category_count,
                categories: data?.categories,
                active_ticket_count: data?.active_ticket_count
            }, { status: statusCode })
        }

        console.log('✅ Deleted tenant priority:', { priorityId })

        return NextResponse.json(data)

    } catch (error) {
        console.error('❌ Unexpected error in DELETE /api/admin/tenants/[id]/priorities/[priorityId]:', error)
        return NextResponse.json(
            { error: 'Internal server error' },
            { status: 500 }
        )
    }
})
