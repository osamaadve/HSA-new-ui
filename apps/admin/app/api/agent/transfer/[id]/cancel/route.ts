/**
 * POST /api/agent/transfer/[id]/cancel
 * Cancel a pending transfer request (by requester)
 */

import { NextRequest, NextResponse } from 'next/server'
import { withAgentContext, getRouteId } from '@/lib/api/with-schema-context'
import { createSupabaseServerClient } from '@/lib/supabase'

export const POST = withAgentContext(async (request, context, routeParams) => {
    try {
        const supabase = await createSupabaseServerClient()
        const requestId = getRouteId(routeParams)

        if (!requestId) {
            return NextResponse.json(
                { error: 'Request ID is required' },
                { status: 400 }
            )
        }

        const { data, error } = await supabase.rpc('cancel_transfer_request', {
            tenant_id_param: context.tenantId,
            p_request_id: requestId
        })

        if (error) {
            console.error('Error cancelling transfer:', error)
            return NextResponse.json(
                { error: error.message },
                { status: 500 }
            )
        }

        if (!data?.success) {
            return NextResponse.json(
                { error: data?.error || 'Failed to cancel transfer request' },
                { status: 400 }
            )
        }

        return NextResponse.json(data)
    } catch (error) {
        console.error('Cancel transfer error:', error)
        return NextResponse.json(
            { error: 'Internal server error' },
            { status: 500 }
        )
    }
})
