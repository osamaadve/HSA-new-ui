/**
 * GET /api/agent/users/agents
 * List eligible agents for transfer dropdown
 */

import { NextRequest, NextResponse } from 'next/server'
import { withAgentContext } from '@/lib/api/with-schema-context'
import { createSupabaseServerClient } from '@/lib/supabase'

export const GET = withAgentContext(async (request, context) => {
    try {
        const supabase = await createSupabaseServerClient()

        const { data, error } = await supabase.rpc('list_eligible_agents', {
            tenant_id_param: context.tenantId
        })

        if (error) {
            console.error('Error fetching agents:', error)
            return NextResponse.json(
                { error: error.message },
                { status: 500 }
            )
        }

        if (!data?.success) {
            return NextResponse.json(
                { error: data?.error || 'Failed to fetch agents' },
                { status: 400 }
            )
        }

        return NextResponse.json(data)
    } catch (error) {
        console.error('List agents error:', error)
        return NextResponse.json(
            { error: 'Internal server error' },
            { status: 500 }
        )
    }
})
