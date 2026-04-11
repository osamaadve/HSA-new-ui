import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase'
import { withAgentContext, getRouteId } from '@/lib/api/with-schema-context'

// GET /api/agent/teams/[id]/sla-settings - Get team SLA settings (agent view)
export const GET = withAgentContext(async (request: NextRequest, context, params) => {
    try {
        const teamId = getRouteId(params)
        const supabase = await createSupabaseServerClient()

        const { data, error } = await supabase.rpc('get_team_sla_settings', {
            p_team_id: teamId,
            p_tenant_id: context.tenantId
        })

        if (error) {
            console.error('Error fetching team SLA settings:', error)
            return NextResponse.json({ error: 'Failed to fetch settings' }, { status: 500 })
        }

        if (!data?.success) {
            return NextResponse.json({ error: data?.error || 'Team not found' }, { status: 404 })
        }

        // Return just the use_team_sla_settings flag for simplicity
        return NextResponse.json({
            use_team_sla_settings: data.data?.use_team_sla_settings || false
        })
    } catch (error) {
        console.error('API Error:', error)
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
    }
})
