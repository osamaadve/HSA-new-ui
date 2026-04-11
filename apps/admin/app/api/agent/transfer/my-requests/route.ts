/**
 * GET /api/agent/transfer/my-requests
 * Get transfer requests created by the current agent
 */

import { NextRequest, NextResponse } from 'next/server'
import { withAgentContext } from '@/lib/api/with-schema-context'
import { createSupabaseServerClient } from '@/lib/supabase'

export const GET = withAgentContext(async (request, context) => {
    try {
        const supabase = await createSupabaseServerClient()

        const { data, error } = await supabase.rpc('get_my_transfer_requests', {
            tenant_id_param: context.tenantId
        })

        if (error) {
            console.error('Error fetching my transfers:', error)
            return NextResponse.json(
                { error: error.message },
                { status: 500 }
            )
        }

        if (!data?.success) {
            return NextResponse.json(
                { error: data?.error || 'Failed to fetch transfer requests' },
                { status: 400 }
            )
        }

        return NextResponse.json(data)
    } catch (error) {
        console.error('My transfers error:', error)
        return NextResponse.json(
            { error: 'Internal server error' },
            { status: 500 }
        )
    }
})
