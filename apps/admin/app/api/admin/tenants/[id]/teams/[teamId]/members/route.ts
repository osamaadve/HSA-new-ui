import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseAdminClient, createSupabaseRouteHandlerClient } from '@/lib/supabase'

interface RouteParams {
    params: Promise<{
        id: string      // tenant id
        teamId: string  // team id
    }>
}

/**
 * GET /api/admin/tenants/[id]/teams/[teamId]/members
 * Returns team members with their real stats from database
 */
export async function GET(request: NextRequest, { params }: RouteParams) {
    try {
        const { id: tenantId, teamId } = await params
        const supabase = createSupabaseRouteHandlerClient()

        // Check authentication
        const { data: { session }, error: authError } = await supabase.auth.getSession()
        if (authError || !session) {
            return NextResponse.json(
                { error: 'Unauthorized' },
                { status: 401 }
            )
        }

        // Verify user has admin access
        const userRole = session.user.user_metadata?.role || session.user.app_metadata?.role
        if (!['system_admin', 'support_manager'].includes(userRole)) {
            return NextResponse.json(
                { error: 'Forbidden: Insufficient permissions' },
                { status: 403 }
            )
        }

        // Use admin client to call RPC
        const adminSupabase = createSupabaseAdminClient()

        // Get all users from tenant
        const { data, error } = await adminSupabase.rpc('admin_get_tenant_users', {
            tenant_id_param: tenantId,
            limit_param: 200,
            offset_param: 0,
            search_param: null,
            role_filter: null,
            status_filter: null,
        })

        if (error) {
            console.error('Error fetching tenant users:', error)
            return NextResponse.json(
                { error: 'Failed to fetch team members', details: error.message },
                { status: 500 }
            )
        }

        if (!data || !data.success) {
            return NextResponse.json(
                { error: data?.error || 'Failed to fetch users' },
                { status: 404 }
            )
        }

        // Filter users by team_id
        const allUsers = data.users || []
        const teamMembers = allUsers.filter((user: { team_id: string | null }) => user.team_id === teamId)

        // Fetch real stats for each team member
        const membersWithStats = await Promise.all(
            teamMembers.map(async (member: { id: string; team_id: string | null; full_name?: string; email?: string; avatar_url?: string; role?: string; status?: string; district_id?: string; district_name?: string; is_active?: boolean }) => {
                try {
                    // Get agent dashboard stats for real ticket counts
                    const { data: statsData, error: statsError } = await adminSupabase.rpc(
                        'get_agent_dashboard_stats',
                        {
                            p_tenant_id: tenantId,
                            p_agent_id: member.id
                        }
                    )

                    // Parse stats - the function returns JSON with ticket counts
                    let assignedCount = 0
                    let resolvedCount = 0
                    let avgResponseMinutes = 0

                    if (!statsError && statsData) {
                        // Stats from get_agent_dashboard_stats
                        assignedCount = statsData.assigned_tickets || 0
                        resolvedCount = (statsData.resolved_today || 0) + (statsData.resolved_this_week || 0)
                        avgResponseMinutes = statsData.avg_response_time_minutes || 0
                    }

                    return {
                        ...member,
                        full_name: member.full_name || member.email,
                        assigned_tickets_count: assignedCount,
                        resolved_tickets_count: resolvedCount,
                        avg_response_minutes: avgResponseMinutes,
                        // NEW: District info from admin_get_tenant_users
                        district_id: member.district_id || null,
                        district_name: member.district_name || null,
                        // Status is not tracked in database currently
                        status: member.is_active ? 'offline' : 'offline'
                    }
                } catch (err) {
                    console.error(`Error fetching stats for member ${member.id}:`, err)
                    return {
                        ...member,
                        full_name: member.full_name || member.email,
                        assigned_tickets_count: 0,
                        resolved_tickets_count: 0,
                        avg_response_minutes: 0,
                        // NEW: District info
                        district_id: member.district_id || null,
                        district_name: member.district_name || null,
                        status: 'offline'
                    }
                }
            })
        )

        return NextResponse.json({
            success: true,
            members: membersWithStats,
            total: membersWithStats.length
        })

    } catch (error) {
        console.error('Unexpected error:', error)
        return NextResponse.json(
            { error: 'Internal server error' },
            { status: 500 }
        )
    }
}

/**
 * POST /api/admin/tenants/[id]/teams/[teamId]/members
 * Add users to a team by updating their team_id
 * Body: { user_ids: string[] }
 * 
 * Validation: Only ONE manager allowed per team
 */
export async function POST(request: NextRequest, { params }: RouteParams) {
    try {
        const { id: tenantId, teamId } = await params
        const body = await request.json()
        const { user_ids } = body

        if (!Array.isArray(user_ids) || user_ids.length === 0) {
            return NextResponse.json(
                { error: 'user_ids array is required' },
                { status: 400 }
            )
        }

        const supabase = createSupabaseRouteHandlerClient()

        // Check authentication
        const { data: { session }, error: authError } = await supabase.auth.getSession()
        if (authError || !session) {
            return NextResponse.json(
                { error: 'Unauthorized' },
                { status: 401 }
            )
        }

        // Verify user has admin access
        const userRole = session.user.user_metadata?.role || session.user.app_metadata?.role
        if (!['system_admin', 'support_manager'].includes(userRole)) {
            return NextResponse.json(
                { error: 'Forbidden: Insufficient permissions' },
                { status: 403 }
            )
        }

        const adminSupabase = createSupabaseAdminClient()

        // Get users being added to check their roles
        const { data: usersData } = await adminSupabase.rpc('admin_get_tenant_users', {
            tenant_id_param: tenantId,
            limit_param: 200,
            offset_param: 0,
            search_param: null,
            role_filter: null,
            status_filter: null,
        })

        const allUsers = usersData?.users || []
        type UserRecord = { id: string; team_id: string | null; role: string; is_active: boolean; full_name?: string; email?: string }
        const usersToAdd = allUsers.filter((u: UserRecord) => user_ids.includes(u.id))
        const managersToAdd = usersToAdd.filter((u: UserRecord) => u.role === 'support_manager' && u.is_active)

        // If adding a manager, check if team already has one
        if (managersToAdd.length > 0) {
            const teamMembers = allUsers.filter((u: UserRecord) => u.team_id === teamId)
            const existingManager = teamMembers.find((u: UserRecord) =>
                u.role === 'support_manager' &&
                u.is_active &&
                !user_ids.includes(u.id)
            )

            if (existingManager) {
                return NextResponse.json(
                    {
                        error: `هذا الفريق لديه مدير بالفعل (${existingManager.full_name || existingManager.email})`,
                        hint: 'يمكنك إلغاء تفعيل المدير الحالي أولاً أو اختيار فريق آخر'
                    },
                    { status: 400 }
                )
            }

            // Also check if adding multiple managers at once
            if (managersToAdd.length > 1) {
                return NextResponse.json(
                    {
                        error: 'لا يمكن إضافة أكثر من مدير واحد للفريق',
                        hint: 'يرجى اختيار مدير واحد فقط'
                    },
                    { status: 400 }
                )
            }
        }

        const results = []

        // Update each user's team_id using the existing admin_update_tenant_user function
        for (const userId of user_ids) {
            const { data, error } = await adminSupabase.rpc('admin_update_tenant_user', {
                tenant_id_param: tenantId,
                user_id_param: userId,
                user_data: { team_id: teamId }
            })

            if (error) {
                console.error(`Error adding user ${userId} to team:`, error)
                results.push({ userId, success: false, error: error.message })
            } else if (!data?.success) {
                results.push({ userId, success: false, error: data?.error })
            } else {
                results.push({ userId, success: true })
            }
        }

        // If a manager was successfully added, also set them as teams.manager_id
        if (managersToAdd.length === 1) {
            const managerUserId = managersToAdd[0].id
            const managerResult = results.find(r => r.userId === managerUserId && r.success)

            if (managerResult) {
                // Update team's manager_id to this manager
                const { error: teamUpdateError } = await adminSupabase.rpc('admin_update_tenant_team', {
                    tenant_id_param: tenantId,
                    team_id_param: teamId,
                    team_data: { manager_id: managerUserId }
                })

                if (teamUpdateError) {
                    console.error('Failed to update team manager_id:', teamUpdateError)
                    // Don't fail the request, the user was added to team
                } else {
                    console.log(`✅ Set manager_id for team ${teamId} to ${managerUserId}`)
                }
            }
        }

        const successCount = results.filter(r => r.success).length

        return NextResponse.json({
            success: true,
            added_count: successCount,
            message: `${successCount} member(s) added to team`,
            results
        })

    } catch (error) {
        console.error('Unexpected error:', error)
        return NextResponse.json(
            { error: 'Internal server error' },
            { status: 500 }
        )
    }
}

/**
 * DELETE /api/admin/tenants/[id]/teams/[teamId]/members
 * Remove a user from a team by setting team_id to null
 * Body: { user_id: string }
 */
export async function DELETE(request: NextRequest, { params }: RouteParams) {
    try {
        const { id: tenantId } = await params
        const body = await request.json()
        const { user_id } = body

        if (!user_id) {
            return NextResponse.json(
                { error: 'user_id is required' },
                { status: 400 }
            )
        }

        const supabase = createSupabaseRouteHandlerClient()

        // Check authentication
        const { data: { session }, error: authError } = await supabase.auth.getSession()
        if (authError || !session) {
            return NextResponse.json(
                { error: 'Unauthorized' },
                { status: 401 }
            )
        }

        // Verify user has admin access
        const userRole = session.user.user_metadata?.role || session.user.app_metadata?.role
        if (!['system_admin', 'support_manager'].includes(userRole)) {
            return NextResponse.json(
                { error: 'Forbidden: Insufficient permissions' },
                { status: 403 }
            )
        }

        const adminSupabase = createSupabaseAdminClient()

        // Remove user from team by setting team_id to null
        const { data, error } = await adminSupabase.rpc('admin_update_tenant_user', {
            tenant_id_param: tenantId,
            user_id_param: user_id,
            user_data: { team_id: null }
        })

        if (error) {
            console.error('Error removing team member:', error)
            return NextResponse.json(
                { error: error.message || 'Failed to remove team member' },
                { status: 500 }
            )
        }

        if (!data?.success) {
            return NextResponse.json(
                { error: data?.error || 'Failed to remove team member' },
                { status: 400 }
            )
        }

        return NextResponse.json({
            success: true,
            message: 'Member removed from team'
        })

    } catch (error) {
        console.error('Unexpected error:', error)
        return NextResponse.json(
            { error: 'Internal server error' },
            { status: 500 }
        )
    }
}
