import { NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase'
import { withSystemAdminContext } from '@/lib/api/with-schema-context'
import { z } from 'zod'

// Validation schema for updating a user
const updateUserSchema = z.object({
    email: z.string().email().optional(),
    name: z.string().min(2).optional(),
    role: z.enum(['customer', 'support_agent', 'support_manager', 'system_admin']).optional(),
    team_id: z.string().uuid().nullable().optional(),
    status: z.enum(['active', 'inactive', 'suspended']).optional(),
    phone: z.string().optional(),
    avatar_url: z.string().url().optional(),
    settings: z.record(z.any()).optional(),
})

/**
 * GET /api/admin/tenants/[id]/users/[userId]
 * Get a single user's details
 */
export const GET = withSystemAdminContext(async (request, context, params) => {
    try {
        const tenantId = params.params.id
        const userId = params.params.userId
        const supabase = await createSupabaseServerClient()

        const { data: result, error } = await supabase.rpc('get_tenant_user', {
            p_tenant_id: tenantId,
            p_user_id: userId
        })

        if (error) {
            console.error('Error fetching tenant user:', error)
            return NextResponse.json(
                { error: 'Failed to fetch user details' },
                { status: 500 }
            )
        }

        return NextResponse.json({ user: result })

    } catch (error) {
        console.error('Get tenant user error:', error)
        return NextResponse.json(
            { error: 'Internal server error' },
            { status: 500 }
        )
    }
})

/**
 * PATCH /api/admin/tenants/[id]/users/[userId]
 * Update a user's details
 */
export const PATCH = withSystemAdminContext(async (request, context, params) => {
    try {
        const tenantId = params.params.id
        const userId = params.params.userId
        const supabase = await createSupabaseServerClient()

        // Parse and validate request body
        const body = await request.json()
        const validatedData = updateUserSchema.parse(body)

        const { data: result, error } = await supabase.rpc('update_tenant_user', {
            p_tenant_id: tenantId,
            p_user_id: userId,
            p_updates: validatedData,
            p_updater_id: context.userId
        })

        if (error) {
            console.error('Error updating tenant user:', error)
            return NextResponse.json(
                { error: error.message || 'Failed to update user' },
                { status: 500 }
            )
        }

        return NextResponse.json({
            success: true,
            user: result
        })

    } catch (error) {
        console.error('Update tenant user error:', error)

        if (error instanceof z.ZodError) {
            return NextResponse.json(
                { error: 'Validation failed', details: error.errors },
                { status: 400 }
            )
        }

        return NextResponse.json(
            { error: 'Failed to update user' },
            { status: 500 }
        )
    }
})

/**
 * DELETE /api/admin/tenants/[id]/users/[userId]
 * Deactivate a user (Soft Delete)
 */
export const DELETE = withSystemAdminContext(async (request, context, params) => {
    try {
        const tenantId = params.params.id
        const userId = params.params.userId
        const supabase = await createSupabaseServerClient()

        const { data: result, error } = await supabase.rpc('deactivate_tenant_user', {
            p_tenant_id: tenantId,
            p_user_id: userId,
            p_deactivator_id: context.userId
        })

        if (error) {
            console.error('Error deactivating tenant user:', error)
            return NextResponse.json(
                { error: error.message || 'Failed to deactivate user' },
                { status: 500 }
            )
        }

        return NextResponse.json({
            success: true,
            message: 'User deactivated successfully'
        })

    } catch (error) {
        console.error('Deactivate tenant user error:', error)
        return NextResponse.json(
            { error: 'Failed to deactivate user' },
            { status: 500 }
        )
    }
})
