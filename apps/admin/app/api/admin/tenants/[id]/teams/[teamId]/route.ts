import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseAdminClient } from '@/lib/supabase'
import { withSystemAdminContext, getRouteId, RouteParams } from '@/lib/api/with-schema-context'
import { z } from 'zod'

// Validation schema for escalation settings
const escalationSettingsSchema = z.object({
    allow_agent_escalation: z.boolean().optional(),
    allowed_target_teams: z.array(z.string().uuid()).optional(),
    require_manager_approval: z.boolean().optional(),
    auto_assign_on_receive: z.boolean().optional(),
    notify_on_incoming_escalation: z.array(z.enum(['manager', 'all_agents'])).optional(),
})

// Validation schema for updating a team
const updateTeamSchema = z.object({
    name: z.string().min(2, 'Name must be at least 2 characters').max(255).optional(),
    description: z.string().optional(),
    manager_id: z.string().uuid('Valid manager ID required').optional().nullable(),
    settings: z.record(z.unknown()).optional(),
    escalation_settings: escalationSettingsSchema.optional(),
    is_active: z.boolean().optional(),
})

/**
 * GET /api/admin/tenants/[id]/teams/[teamId]
 * Get a single team's details from tenant's isolated schema
 */
export const GET = withSystemAdminContext(async (request: NextRequest, context, routeParams) => {
    try {
        const tenantId = getRouteId(routeParams)
        const teamId = (routeParams as RouteParams)?.params?.teamId

        console.log('🔍 Fetching tenant team:', {
            tenantId,
            teamId,
            adminUserId: context.userId
        })

        const supabase = createSupabaseAdminClient()

        const { data, error } = await supabase.rpc('admin_get_tenant_team_by_id', {
            tenant_id_param: tenantId,
            team_id_param: teamId
        })

        if (error) {
            console.error('❌ Error fetching tenant team:', error)
            return NextResponse.json(
                { error: 'Failed to fetch team details', details: error.message },
                { status: 500 }
            )
        }

        if (!data || !data.success) {
            return NextResponse.json(
                { error: data?.error || 'Team not found' },
                { status: 404 }
            )
        }

        console.log('✅ Fetched tenant team:', { teamId: data.team?.id })

        return NextResponse.json(data)

    } catch (error) {
        console.error('❌ Unexpected error in GET /api/admin/tenants/[id]/teams/[teamId]:', error)
        return NextResponse.json(
            { error: 'Internal server error' },
            { status: 500 }
        )
    }
})

/**
 * PATCH /api/admin/tenants/[id]/teams/[teamId]
 * Update a team's details in tenant's isolated schema
 */
export const PATCH = withSystemAdminContext(async (request: NextRequest, context, routeParams) => {
    try {
        const tenantId = getRouteId(routeParams)
        const teamId = (routeParams as RouteParams)?.params?.teamId

        // Parse and validate request body
        const body = await request.json()
        const validated = updateTeamSchema.parse(body)

        console.log('✏️ Updating tenant team:', {
            tenantId,
            teamId,
            updates: Object.keys(validated),
            adminUserId: context.userId
        })

        const supabase = createSupabaseAdminClient()

        // If manager_id is being changed, add new manager to team_members first
        if (validated.manager_id) {
            const { data: addResult, error: addError } = await supabase.rpc('admin_add_team_member', {
                tenant_id_param: tenantId,
                team_id_param: teamId,
                user_id_param: validated.manager_id,
                role_in_team_param: 'manager',
                is_primary_manager_param: true  // Manager set via team update is primary
            })

            if (addError) {
                console.error('❌ Error adding manager to team_members:', addError)
                // Continue with team update even if this fails - the RPC will handle validation
            } else if (addResult?.success) {
                console.log('✅ Manager added to team_members:', { manager_id: validated.manager_id })
            }
        }

        const { data, error } = await supabase.rpc('admin_update_tenant_team', {
            tenant_id_param: tenantId,
            team_id_param: teamId,
            team_data: validated as Record<string, unknown>
        })

        if (error) {
            console.error('❌ Error updating tenant team:', error)
            return NextResponse.json(
                { error: 'Failed to update team', details: error.message },
                { status: 500 }
            )
        }

        if (!data || !data.success) {
            return NextResponse.json(
                { error: data?.error || 'Failed to update team' },
                { status: 400 }
            )
        }

        console.log('✅ Updated tenant team:', { teamId })

        return NextResponse.json(data)

    } catch (error) {
        console.error('❌ Unexpected error in PATCH /api/admin/tenants/[id]/teams/[teamId]:', error)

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
 * DELETE /api/admin/tenants/[id]/teams/[teamId]
 * Deactivate/delete a team from tenant's isolated schema
 * 
 * Query params:
 * - hard: boolean (if true, permanently delete; default: soft delete)
 */
export const DELETE = withSystemAdminContext(async (request: NextRequest, context, routeParams) => {
    try {
        const tenantId = getRouteId(routeParams)
        const teamId = (routeParams as RouteParams)?.params?.teamId
        const { searchParams } = new URL(request.url)
        const hardDelete = searchParams.get('hard') === 'true'

        console.log('🗑️ Deleting tenant team:', {
            tenantId,
            teamId,
            hardDelete,
            adminUserId: context.userId
        })

        const supabase = createSupabaseAdminClient()

        const { data, error } = await supabase.rpc('admin_delete_tenant_team', {
            tenant_id_param: tenantId,
            team_id_param: teamId,
            hard_delete: hardDelete
        })

        if (error) {
            console.error('❌ Error deleting tenant team:', error)
            return NextResponse.json(
                { error: 'Failed to delete team', details: error.message },
                { status: 500 }
            )
        }

        if (!data || !data.success) {
            return NextResponse.json(
                { error: data?.error || 'Failed to delete team' },
                { status: 400 }
            )
        }

        console.log('✅ Deleted tenant team:', { teamId, hardDelete })

        return NextResponse.json(data)

    } catch (error) {
        console.error('❌ Unexpected error in DELETE /api/admin/tenants/[id]/teams/[teamId]:', error)
        return NextResponse.json(
            { error: 'Internal server error' },
            { status: 500 }
        )
    }
})
