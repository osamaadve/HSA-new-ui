import { NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase'
import { withManagerContext, getRouteId } from '@/lib/api/with-schema-context'

/**
 * GET /api/manager/team-permissions/[teamId]
 * Get team status permissions
 */
export const GET = withManagerContext(async (request, context, routeParams) => {
    try {
        const supabase = await createSupabaseServerClient()
        const teamId = getRouteId(routeParams)

        if (!context.schemaName) {
            return NextResponse.json(
                { error: 'Tenant context required' },
                { status: 400 }
            )
        }

        const { data, error } = await supabase.rpc('get_team_status_permissions', {
            p_tenant_id: context.schemaName,
            p_team_id: teamId
        })

        if (error) {
            console.error('Error fetching team permissions:', error)
            return NextResponse.json(
                { error: error.message },
                { status: 500 }
            )
        }

        return NextResponse.json({
            success: true,
            permissions: data || { allow_agent_pending: true, allow_agent_close: false }
        })
    } catch (error: unknown) {
        console.error('Error in team permissions API:', error)
        return NextResponse.json(
            { error: error instanceof Error ? error.message : 'Internal server error' },
            { status: 500 }
        )
    }
})

/**
 * POST /api/manager/team-permissions/[teamId]
 * Update team status permissions
 */
export const POST = withManagerContext(async (request, context, routeParams) => {
    try {
        const supabase = await createSupabaseServerClient()
        const teamId = getRouteId(routeParams)

        if (!context.schemaName) {
            return NextResponse.json(
                { error: 'Tenant context required' },
                { status: 400 }
            )
        }

        const body = await request.json()
        const { allow_agent_pending, allow_agent_close } = body

        const permissions = {
            allow_agent_pending: allow_agent_pending ?? true,
            allow_agent_close: allow_agent_close ?? false
        }

        const { data, error } = await supabase.rpc('update_team_status_permissions', {
            p_tenant_id: context.schemaName,
            p_team_id: teamId,
            p_permissions: permissions
        })

        if (error) {
            console.error('Error updating team permissions:', error)
            return NextResponse.json(
                { error: error.message },
                { status: 500 }
            )
        }

        return NextResponse.json({
            success: true,
            result: data
        })
    } catch (error: unknown) {
        console.error('Error in team permissions update API:', error)
        return NextResponse.json(
            { error: error instanceof Error ? error.message : 'Internal server error' },
            { status: 500 }
        )
    }
})
