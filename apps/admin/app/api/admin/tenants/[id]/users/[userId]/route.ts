import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseAdminClient } from '@/lib/supabase'
import { withSystemAdminContext } from '@/lib/api/with-schema-context'
import { z } from 'zod'

// Validation schema for updating a user
const updateUserSchema = z.object({
    email: z.string().email('Invalid email address').optional(),
    full_name: z.string().min(1).max(255).optional(),
    role: z.enum(['customer', 'support_agent', 'support_manager', 'system_admin']).optional(),
    team_id: z.string().uuid('Invalid team ID').nullable().optional(),
    avatar_url: z.string().url('Invalid avatar URL').nullable().optional(),
    is_active: z.boolean().optional(),
})

/**
 * GET /api/admin/tenants/[id]/users/[userId]
 * Get a single user's details from tenant's isolated schema
 */
export const GET = withSystemAdminContext(async (request: NextRequest, context, { params }) => {
    try {
        const tenantId = params.id
        const userId = params.userId
        
        console.log('🔍 Fetching tenant user:', {
            tenantId,
            userId,
            adminUserId: context.userId
        })
        
        const supabase = createSupabaseAdminClient()

        const { data, error } = await supabase.rpc('admin_get_tenant_user_by_id', {
            tenant_id_param: tenantId,
            user_id_param: userId
        })

        if (error) {
            console.error('❌ Error fetching tenant user:', error)
            return NextResponse.json(
                { error: 'Failed to fetch user details', details: error.message },
                { status: 500 }
            )
        }

        if (!data || !data.success) {
            return NextResponse.json(
                { error: data?.error || 'User not found' },
                { status: 404 }
            )
        }

        console.log('✅ Fetched tenant user:', { userId: data.user?.id })

        return NextResponse.json(data)

    } catch (error) {
        console.error('❌ Unexpected error in GET /api/admin/tenants/[id]/users/[userId]:', error)
        return NextResponse.json(
            { error: 'Internal server error' },
            { status: 500 }
        )
    }
})

/**
 * PATCH /api/admin/tenants/[id]/users/[userId]
 * Update a user's details in tenant's isolated schema
 */
export const PATCH = withSystemAdminContext(async (request: NextRequest, context, { params }) => {
    try {
        const tenantId = params.id
        const userId = params.userId

        // Parse and validate request body
        const body = await request.json()
        const validated = updateUserSchema.parse(body)

        console.log('✏️ Updating tenant user:', {
            tenantId,
            userId,
            updates: Object.keys(validated),
            admin: context.user?.email
        })

        const supabase = createSupabaseAdminClient()

        const { data, error } = await supabase.rpc('admin_update_tenant_user', {
            tenant_id_param: tenantId,
            user_id_param: userId,
            user_data: validated as any
        })

        if (error) {
            console.error('❌ Error updating tenant user:', error)
            return NextResponse.json(
                { error: 'Failed to update user', details: error.message },
                { status: 500 }
            )
        }

        if (!data || !data.success) {
            return NextResponse.json(
                { error: data?.error || 'Failed to update user' },
                { status: 400 }
            )
        }

        console.log('✅ Updated tenant user:', { userId })

        return NextResponse.json(data)

    } catch (error) {
        console.error('❌ Unexpected error in PATCH /api/admin/tenants/[id]/users/[userId]:', error)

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
 * DELETE /api/admin/tenants/[id]/users/[userId]
 * Deactivate/delete a user from tenant's isolated schema
 * 
 * Query params:
 * - hard: boolean (if true, permanently delete; default: soft delete)
 */
export const DELETE = withSystemAdminContext(async (request: NextRequest, context, { params }) => {
    try {
        const tenantId = params.id
        const userId = params.userId
        const { searchParams } = new URL(request.url)
        const hardDelete = searchParams.get('hard') === 'true'

        console.log('🗑️ Deleting tenant user:', {
            tenantId,
            userId,
            hardDelete,
            adminUserId: context.userId
        })

        const supabase = createSupabaseAdminClient()

        const { data, error } = await supabase.rpc('admin_delete_tenant_user', {
            tenant_id_param: tenantId,
            user_id_param: userId,
            hard_delete: hardDelete
        })

        if (error) {
            console.error('❌ Error deleting tenant user:', error)
            return NextResponse.json(
                { error: 'Failed to delete user', details: error.message },
                { status: 500 }
            )
        }

        if (!data || !data.success) {
            return NextResponse.json(
                { error: data?.error || 'Failed to delete user' },
                { status: 400 }
            )
        }

        console.log('✅ Deleted tenant user:', { userId, hardDelete })

        return NextResponse.json(data)

    } catch (error) {
        console.error('❌ Unexpected error in DELETE /api/admin/tenants/[id]/users/[userId]:', error)
        return NextResponse.json(
            { error: 'Internal server error' },
            { status: 500 }
        )
    }
})
