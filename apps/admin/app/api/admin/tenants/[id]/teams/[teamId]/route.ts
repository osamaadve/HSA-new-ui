import { NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase'
import { withSystemAdminContext } from '@/lib/api/with-schema-context'
import { z } from 'zod'

// Validation schema for updating a team
const updateTeamSchema = z.object({
    name: z.string().min(2).optional(),
    description: z.string().optional(),
    settings: z.record(z.any()).optional(),
    is_active: z.boolean().optional(),
})

/**
 * GET /api/admin/tenants/[id]/teams/[teamId]
 * Get a single team's details
 */
export const GET = withSystemAdminContext(async (request, context, params) => {
    try {
        const tenantId = params.params.id
        const teamId = params.params.teamId
        const supabase = await createSupabaseServerClient()

        const { data: result, error } = await supabase.rpc('get_team', {
            p_tenant_id: tenantId,
            p_team_id: teamId
        })

        if (error) {
            console.error('Error fetching tenant team:', error)
            return NextResponse.json(
                { error: 'Failed to fetch team details' },
                { status: 500 }
            )
        }

        return NextResponse.json({ team: result })

    } catch (error) {
        console.error('Get tenant team error:', error)
        return NextResponse.json(
            { error: 'Internal server error' },
            { status: 500 }
        )
    }
})

/**
 * PATCH /api/admin/tenants/[id]/teams/[teamId]
 * Update a team's details
 */
export const PATCH = withSystemAdminContext(async (request, context, params) => {
    try {
        const tenantId = params.params.id
        const teamId = params.params.teamId
        const supabase = await createSupabaseServerClient()

        // Parse and validate request body
        const body = await request.json()
        const validatedData = updateTeamSchema.parse(body)

        const { data: result, error } = await supabase.rpc('update_team', {
            p_tenant_id: tenantId,
            p_team_id: teamId,
            p_updates: validatedData,
            p_user_id: context.userId
        })

        if (error) {
            console.error('Error updating tenant team:', error)
            return NextResponse.json(
                { error: error.message || 'Failed to update team' },
                { status: 500 }
            )
        }

        return NextResponse.json({
            success: true,
            team: result
        })

    } catch (error) {
        console.error('Update tenant team error:', error)

        if (error instanceof z.ZodError) {
            return NextResponse.json(
                { error: 'Validation failed', details: error.errors },
                { status: 400 }
            )
        }

        return NextResponse.json(
            { error: 'Failed to update team' },
            { status: 500 }
        )
    }
})

/**
 * DELETE /api/admin/tenants/[id]/teams/[teamId]
 * Soft delete a team
 */
export const DELETE = withSystemAdminContext(async (request, context, params) => {
    try {
        const tenantId = params.params.id
        const teamId = params.params.teamId
        const supabase = await createSupabaseServerClient()

        const { data: result, error } = await supabase.rpc('delete_team', {
            p_tenant_id: tenantId,
            p_team_id: teamId,
            p_user_id: context.userId
        })

        if (error) {
            console.error('Error deleting tenant team:', error)
            return NextResponse.json(
                { error: error.message || 'Failed to delete team' },
                { status: 500 }
            )
        }

        return NextResponse.json({
            success: true,
            message: 'Team deleted successfully'
        })

    } catch (error) {
        console.error('Delete tenant team error:', error)
        return NextResponse.json(
            { error: 'Failed to delete team' },
            { status: 500 }
        )
    }
})
