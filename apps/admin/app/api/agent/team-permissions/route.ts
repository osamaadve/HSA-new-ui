import { NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase'
import { withAgentContext } from '@/lib/api/with-schema-context'

/**
 * GET /api/agent/team-permissions
 * Get team status permissions for the current agent's team
 */
export const GET = withAgentContext(async (request, context) => {
    try {
        const supabase = await createSupabaseServerClient()

        if (!context.userId || !context.tenantId || !context.schemaName) {
            return NextResponse.json(
                { error: 'Authentication required' },
                { status: 401 }
            )
        }

        // Get agent's user info using existing RPC (queries correct tenant schema)
        const { data: userData, error: userError } = await supabase.rpc('admin_get_tenant_user_by_id', {
            tenant_id_param: context.tenantId,
            user_id_param: context.userId
        })

        if (userError) {
            console.error('Error fetching agent user info:', userError)
            // Return default permissions on error
            return NextResponse.json({
                success: true,
                permissions: { allow_agent_pending: true, allow_agent_close: false }
            })
        }

        // Extract team_id from user data
        const teamId = userData?.user?.team_id
        if (!teamId) {
            // Agent not in any team - return default permissions
            console.log('Agent has no team_id, returning defaults')
            return NextResponse.json({
                success: true,
                permissions: { allow_agent_pending: true, allow_agent_close: false }
            })
        }

        // Get team permissions using existing RPC
        const { data, error } = await supabase.rpc('get_team_status_permissions', {
            p_tenant_id: context.schemaName,
            p_team_id: teamId
        })

        if (error) {
            console.error('Error fetching team permissions:', error)
            // Return defaults on error
            return NextResponse.json({
                success: true,
                permissions: { allow_agent_pending: true, allow_agent_close: false }
            })
        }

        console.log('✅ Team permissions fetched:', { teamId, permissions: data })

        return NextResponse.json({
            success: true,
            permissions: data || { allow_agent_pending: true, allow_agent_close: false }
        })
    } catch (error: unknown) {
        console.error('Error in agent team permissions API:', error)
        return NextResponse.json(
            { error: error instanceof Error ? error.message : 'Internal server error' },
            { status: 500 }
        )
    }
})
