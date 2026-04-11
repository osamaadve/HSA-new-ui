import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseAdminClient } from '@/lib/supabase'
import { withSystemAdminContext, getRouteId, RouteParams } from '@/lib/api/with-schema-context'
import { withPermissionCheck } from '@/lib/auth/api-permission-guard'
import { z } from 'zod'

// Validation schema for updating a user
const updateUserSchema = z.object({
    email: z.string().email('Invalid email address').optional(),
    full_name: z.string().min(1).max(255).optional(),
    phone: z.string().max(20, 'Phone number too long').nullable().optional(),
    role: z.enum(['customer', 'support_agent', 'support_manager']).optional(),
    team_id: z.string().uuid('Invalid team ID').nullable().optional(),
    avatar_url: z.string().url('Invalid avatar URL').nullable().optional(),
    is_active: z.boolean().optional(),
    password: z.string().min(8, 'Password must be at least 8 characters').optional(),
    // Phase 2: District support
    district_id: z.string().uuid('Invalid district ID').nullable().optional(),
})

/**
 * GET /api/admin/tenants/[id]/users/[userId]
 * Get a single user's details from tenant's isolated schema
 * Requires: tenant_settings.users permission
 */
export const GET = withPermissionCheck(
  'tenant_settings.users',
  withSystemAdminContext(async (request: NextRequest, context, routeParams) => {
    try {
        const tenantId = getRouteId(routeParams)
        const userId = (routeParams as RouteParams)?.params?.userId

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
}),
{ logAccess: true }
)

/**
 * PATCH /api/admin/tenants/[id]/users/[userId]
 * Update a user's details in tenant's isolated schema
 * Requires: tenant_settings.users permission
 */
export const PATCH = withPermissionCheck(
  'tenant_settings.users',
  withSystemAdminContext(async (request: NextRequest, context, routeParams) => {
    try {
        const tenantId = getRouteId(routeParams)
        const userId = (routeParams as RouteParams)?.params?.userId

        // Parse and validate request body
        const body = await request.json()
        const validated = updateUserSchema.parse(body)

        console.log('✏️ Updating tenant user:', {
            tenantId,
            userId,
            updates: Object.keys(validated),
            adminUserId: context.userId
        })

        const supabase = createSupabaseAdminClient()

        // Handle password update separately using auth.admin API
        const hasPasswordUpdate = validated.password && validated.password.trim().length >= 8
        if (hasPasswordUpdate) {
            // First, get the user's auth_user_id from the tenant schema
            const { data: tenantUser } = await supabase.rpc('admin_get_tenant_user_by_id', {
                tenant_id_param: tenantId,
                user_id_param: userId
            })

            if (tenantUser?.success && tenantUser.user?.auth_user_id) {
                // Update password using Supabase Auth Admin API
                const { error: passwordError } = await supabase.auth.admin.updateUserById(
                    tenantUser.user.auth_user_id,
                    { password: validated.password }
                )

                if (passwordError) {
                    console.error('❌ Error updating password:', passwordError)
                    return NextResponse.json(
                        { error: 'Failed to update password', details: passwordError.message },
                        { status: 500 }
                    )
                }

                console.log('✅ Password updated successfully for user:', userId)
            }
        }

        // Remove password from validated data before sending to RPC
        // eslint-disable-next-line @typescript-eslint/no-unused-vars
        const { password, ...userDataWithoutPassword } = validated as Record<string, unknown>

        // If only password was updated and no other fields, return success
        if (hasPasswordUpdate && Object.keys(userDataWithoutPassword).length === 0) {
            console.log('✅ Only password was updated, no other fields to update')
            return NextResponse.json({
                success: true,
                message: 'Password updated successfully'
            })
        }

        // Fetch current user data BEFORE update (needed for junction table diff)
        const teamOrRoleChanging = validated.team_id !== undefined || validated.role !== undefined
        let oldTeamId: string | null = null
        let oldRole: string | null = null
        if (teamOrRoleChanging) {
            const { data: beforeUser } = await supabase.rpc('admin_get_tenant_user_by_id', {
                tenant_id_param: tenantId,
                user_id_param: userId
            })
            if (beforeUser?.success && beforeUser.user) {
                oldTeamId = beforeUser.user.team_id || null
                oldRole = beforeUser.user.role || null
            }
        }

        // If role is changing to customer, auto-clear team_id (customers don't belong to teams)
        if (validated.role === 'customer' && oldTeamId && validated.team_id === undefined) {
            userDataWithoutPassword.team_id = null
        }

        // Update other user fields if present
        const { data, error } = await supabase.rpc('admin_update_tenant_user', {
            tenant_id_param: tenantId,
            user_id_param: userId,
            user_data: userDataWithoutPassword
        })

        // Sync team_members junction table if team or role changed
        if (data?.success && teamOrRoleChanging) {
            const newTeamId = validated.team_id !== undefined ? validated.team_id : oldTeamId
            const newRole = validated.role || oldRole
            const isNewRoleTeamRole = newRole === 'support_agent' || newRole === 'support_manager'
            const isOldRoleTeamRole = oldRole === 'support_agent' || oldRole === 'support_manager'

            // Determine role_in_team for junction table
            const roleInTeam = newRole === 'support_manager' ? 'manager' : 'agent'

            // Remove from old team if:
            // - team changed (old team is different from new team)
            // - OR role changed to customer (no longer belongs in any team's junction)
            if (oldTeamId && (oldTeamId !== newTeamId || (isOldRoleTeamRole && !isNewRoleTeamRole))) {
                const { data: removeResult, error: removeError } = await supabase.rpc('admin_remove_team_member', {
                    tenant_id_param: tenantId,
                    team_id_param: oldTeamId,
                    user_id_param: userId
                })

                if (removeError) {
                    console.error('❌ Error removing user from old team in junction table:', removeError)
                } else if (removeResult?.success) {
                    console.log('✅ User removed from old team in junction table:', {
                        user_id: userId,
                        team_id: oldTeamId
                    })
                }
            }

            // Add to new team if:
            // - there IS a new team
            // - AND role is agent or manager (customers don't go in junction table)
            // - AND it's a different team than old (or was just removed above)
            if (newTeamId && isNewRoleTeamRole && newTeamId !== oldTeamId) {
                const { data: addResult, error: addError } = await supabase.rpc('admin_add_team_member', {
                    tenant_id_param: tenantId,
                    team_id_param: newTeamId,
                    user_id_param: userId,
                    role_in_team_param: roleInTeam
                })

                if (addError) {
                    console.error('❌ Error adding user to new team in junction table:', addError)
                } else if (addResult?.success) {
                    console.log('✅ User added to new team in junction table:', {
                        user_id: userId,
                        team_id: newTeamId,
                        role_in_team: roleInTeam
                    })
                }
            }

            // If only role changed (same team), update the role_in_team in junction table
            if (newTeamId && newTeamId === oldTeamId && isNewRoleTeamRole && newRole !== oldRole) {
                const { data: updateResult, error: updateError } = await supabase.rpc('admin_add_team_member', {
                    tenant_id_param: tenantId,
                    team_id_param: newTeamId,
                    user_id_param: userId,
                    role_in_team_param: roleInTeam
                })

                if (updateError) {
                    console.error('❌ Error updating role in junction table:', updateError)
                } else if (updateResult?.success) {
                    console.log('✅ Updated role_in_team in junction table:', {
                        user_id: userId,
                        team_id: newTeamId,
                        role_in_team: roleInTeam
                    })
                }
            }
        }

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
}),
{ logAccess: true }
)

/**
 * DELETE /api/admin/tenants/[id]/users/[userId]
 * Deactivate/delete a user from tenant's isolated schema
 * 
 * Query params:
 * - hard: boolean (if true, permanently delete; default: soft delete)
 * 
 * Requires: tenant_settings.users permission
 */
export const DELETE = withPermissionCheck(
  'tenant_settings.users',
  withSystemAdminContext(async (request: NextRequest, context, routeParams) => {
    try {
        const tenantId = getRouteId(routeParams)
        const userId = (routeParams as RouteParams)?.params?.userId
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
}),
{ logAccess: true }
)