import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseAdminClient } from '@/lib/supabase'
import { withSystemAdminContext, getRouteId } from '@/lib/api/with-schema-context'
import { withPermissionCheck } from '@/lib/auth/api-permission-guard'
import { z } from 'zod'

// Validation schema for creating a priority
const createPrioritySchema = z.object({
    name: z.string().min(2, 'Name must be at least 2 characters').max(50),
    level: z.coerce.number().int().min(1).max(10),
    color: z.string().regex(/^#[0-9A-Fa-f]{6}$/, 'Must be a valid hex color').optional(),
    response_time_hours: z.coerce.number().int().min(1).max(720),
    resolution_time_hours: z.coerce.number().int().min(1).max(720),
    is_default: z.boolean().optional(),
})

/**
 * GET /api/admin/tenants/[id]/priorities
 * Get all priorities from tenant's isolated schema
 * Requires: tenant_settings.priorities permission
 */
export const GET = withPermissionCheck(
  'tenant_settings.priorities',
  withSystemAdminContext(async (request: NextRequest, context, routeParams) => {
    try {
        const tenantId = getRouteId(routeParams)
        
        console.log('🔍 Fetching tenant priorities:', {
            tenantId,
            adminUserId: context.userId
        })
        
        const supabase = createSupabaseAdminClient()
        
        const { data, error } = await supabase.rpc('admin_get_tenant_priorities', {
            tenant_id_param: tenantId,
        })
        
        if (error) {
            console.error('❌ Error fetching tenant priorities:', error)
            return NextResponse.json(
                { error: 'Failed to fetch priorities', details: error.message },
                { status: 500 }
            )
        }
        
        if (!data || !data.success) {
            return NextResponse.json(
                { error: data?.error || 'Failed to fetch priorities' },
                { status: 404 }
            )
        }
        
        console.log('✅ Fetched tenant priorities:', {
            count: data.priorities?.length || 0
        })
        
        return NextResponse.json(data)
        
    } catch (error) {
        console.error('❌ Unexpected error in GET /api/admin/tenants/[id]/priorities:', error)
        return NextResponse.json(
            { error: 'Internal server error' },
            { status: 500 }
        )
    }
}),
{ logAccess: true }
)

/**
 * POST /api/admin/tenants/[id]/priorities
 * Create a new priority in tenant's isolated schema
 * Requires: tenant_settings.priorities permission
 */
export const POST = withPermissionCheck(
  'tenant_settings.priorities',
  withSystemAdminContext(async (request: NextRequest, context, routeParams) => {
    try {
        const tenantId = getRouteId(routeParams)
        const body = await request.json()
        
        // Validate request body
        const validated = createPrioritySchema.parse(body)
        
        console.log('➕ Creating tenant priority:', {
            tenantId,
            name: validated.name,
            level: validated.level,
            adminUserId: context.userId
        })
        
        const supabase = createSupabaseAdminClient()
        
        const { data, error } = await supabase.rpc('admin_create_tenant_priority', {
            tenant_id_param: tenantId,
            priority_data: validated as Record<string, unknown>,
        })
        
        if (error) {
            console.error('❌ Error creating tenant priority:', error)
            return NextResponse.json(
                { error: 'Failed to create priority', details: error.message },
                { status: 500 }
            )
        }
        
        if (!data || !data.success) {
            return NextResponse.json(
                { error: data?.error || 'Failed to create priority' },
                { status: 400 }
            )
        }
        
        console.log('✅ Created tenant priority:', {
            priorityId: data.priority?.id
        })
        
        return NextResponse.json(data, { status: 201 })
        
    } catch (error) {
        console.error('❌ Unexpected error in POST /api/admin/tenants/[id]/priorities:', error)
        
        if (error instanceof z.ZodError) {
            return NextResponse.json(
                { error: 'Invalid request body', details: error.errors },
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
