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
 * Returns team members from junction table with their real stats from database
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

        const adminSupabase = createSupabaseAdminClient()

        // NEW: Use admin_get_team_members RPC to fetch from junction table
        const { data, error } = await adminSupabase.rpc('admin_get_team_members', {
            tenant_id_param: tenantId,
            team_id_param: teamId,
            limit_param: 200,
            offset_param: 0
        })

        if (error) {
            console.error('Error fetching team members:', error)
            return NextResponse.json(
                { error: 'Failed to fetch team members', details: error.message },
                { status: 500 }
            )
        }

        if (!data || !data.success) {
            return NextResponse.json(
                { error: data?.error || 'Failed to fetch team members' },
                { status: 404 }
            )
        }

        // Fetch real stats for each team member
        const membersWithStats = await Promise.all(
            (data.members || []).map(async (member: { id: string; full_name?: string; email?: string; avatar_url?: string; role?: string; is_active?: boolean; role_in_team?: string; is_primary_manager?: boolean; district_id?: string }) => {
                try {
                    // Get agent dashboard stats for real ticket counts
                    const { data: statsData, error: statsError } = await adminSupabase.rpc(
                        'get_agent_dashboard_stats',
                        {
                            p_tenant_id: tenantId,
                            p_agent_id: member.id
                        }
                    )

                    // Parse stats
                    let assignedCount = 0
                    let resolvedCount = 0
                    let avgResponseMinutes = 0

                    if (!statsError && statsData) {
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
                        district_id: member.district_id || null,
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
                        district_id: member.district_id || null,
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
 * Add users to a team using junction table
 * Body: { 
 *   user_ids: string[], 
 *   role_in_team?: 'manager' | 'agent',
 *   is_primary_manager?: boolean  // Only applies if role_in_team is 'manager'
 * }
 * 
 * Supports multiple managers per team via junction table
 */
export async function POST(request: NextRequest, { params }: RouteParams) {
    try {
        const { id: tenantId, teamId } = await params
        const body = await request.json()
        const { user_ids, role_in_team = 'agent', is_primary_manager = false } = body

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
        const results = []

        // NEW: Use admin_add_team_member RPC for each user
        for (const userId of user_ids) {
            const { data, error } = await adminSupabase.rpc('admin_add_team_member', {
                tenant_id_param: tenantId,
                team_id_param: teamId,
                user_id_param: userId,
                role_in_team_param: role_in_team,
                is_primary_manager_param: is_primary_manager
            })

            if (error) {
                console.error(`Error adding user ${userId} to team:`, error)
                results.push({ userId, success: false, error: error.message })
            } else if (!data?.success) {
                results.push({ userId, success: false, error: data?.error })
            } else {
                results.push({ 
                    userId, 
                    success: true,
                    role_in_team: data?.role_in_team,
                    is_primary_manager: data?.is_primary_manager,
                    warning: data?.warning,
                    replaced_primary_manager: data?.replaced_primary_manager
                })
            }
        }

        const successCount = results.filter(r => r.success).length

        const warnings = results.filter(r => r.warning).map(r => r.warning)

        return NextResponse.json({
            success: true,
            added_count: successCount,
            message: `${successCount} member(s) added to team`,
            warnings: warnings.length > 0 ? warnings : undefined,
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
 * PATCH /api/admin/tenants/[id]/teams/[teamId]/members
 * Update a member's role in the team
 * Body: { 
 *   user_id: string,
 *   role_in_team: 'manager' | 'agent',
 *   is_primary_manager?: boolean  // Only applies if role_in_team is 'manager'
 * }
 */
export async function PATCH(request: NextRequest, { params }: RouteParams) {
    try {
        const { id: tenantId, teamId } = await params
        const body = await request.json()
        const { user_id, role_in_team, is_primary_manager = false } = body

        if (!user_id) {
            return NextResponse.json(
                { error: 'user_id is required' },
                { status: 400 }
            )
        }

        if (!role_in_team || !['manager', 'agent'].includes(role_in_team)) {
            return NextResponse.json(
                { error: 'role_in_team must be manager or agent' },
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

        // NEW: Use admin_update_team_member RPC
        const { data, error } = await adminSupabase.rpc('admin_update_team_member', {
            tenant_id_param: tenantId,
            team_id_param: teamId,
            user_id_param: user_id,
            role_in_team_param: role_in_team,
            is_primary_manager_param: is_primary_manager && role_in_team === 'manager'
        })

        if (error) {
            console.error('Error updating team member:', error)
            return NextResponse.json(
                { error: error.message || 'Failed to update team member' },
                { status: 500 }
            )
        }

        if (!data?.success) {
            console.error('RPC returned error:', data)
            return NextResponse.json(
                { error: data?.error || 'Failed to update team member', details: data },
                { status: 400 }
            )
        }

        return NextResponse.json({
            success: true,
            message: 'Member role updated',
            role_in_team: data?.role_in_team,
            is_primary_manager: data?.is_primary_manager,
            warning: data?.warning,
            replaced_primary_manager: data?.replaced_primary_manager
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
 * Remove a user from a team using junction table
 * Body: { user_id: string }
 */
export async function DELETE(request: NextRequest, { params }: RouteParams) {
    try {
        const { id: tenantId, teamId } = await params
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

        // NEW: Use admin_remove_team_member RPC
        const { data, error } = await adminSupabase.rpc('admin_remove_team_member', {
            tenant_id_param: tenantId,
            team_id_param: teamId,
            user_id_param: user_id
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
            message: 'Member removed from team',
            was_primary_manager: data?.was_primary_manager
        })

    } catch (error) {
        console.error('Unexpected error:', error)
        return NextResponse.json(
            { error: 'Internal server error' },
            { status: 500 }
        )
    }
}
