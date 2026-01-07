/**
 * GET /api/agent/transfer/pending
 * Get pending transfer requests for current agent
 */

import { NextRequest, NextResponse } from 'next/server'
import { withAgentContext } from '@/lib/api/with-schema-context'
import { createSupabaseServerClient } from '@/lib/supabase'

export const GET = withAgentContext(async (request, context) => {
    try {
        const supabase = await createSupabaseServerClient()

        const { data, error } = await supabase.rpc('get_pending_transfer_requests', {
            tenant_id_param: context.tenantId
        })

        if (error) {
            console.error('Error fetching pending transfers:', error)
            return NextResponse.json(
                { error: error.message },
                { status: 500 }
            )
        }

        if (!data?.success) {
            return NextResponse.json(
                { error: data?.error || 'Failed to fetch pending transfers' },
                { status: 400 }
            )
        }

        return NextResponse.json(data)
    } catch (error) {
        console.error('Pending transfers error:', error)
        return NextResponse.json(
            { error: 'Internal server error' },
            { status: 500 }
        )
    }
})
