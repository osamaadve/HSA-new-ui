/**
 * POST /api/agent/transfer/request
 * Create a transfer request from Agent A to Agent B
 */

import { NextRequest, NextResponse } from 'next/server'
import { withAgentContext } from '@/lib/api/with-schema-context'
import { createSupabaseServerClient } from '@/lib/supabase'

export const POST = withAgentContext(async (request, context) => {
    try {
        const supabase = await createSupabaseServerClient()
        const body = await request.json()

        const { ticket_id, to_agent_id, reason } = body

        if (!ticket_id || !to_agent_id || !reason) {
            return NextResponse.json(
                { error: 'ticket_id, to_agent_id, and reason are required' },
                { status: 400 }
            )
        }

        const { data, error } = await supabase.rpc('request_transfer', {
            tenant_id_param: context.tenantId,
            p_ticket_id: ticket_id,
            p_to_agent_id: to_agent_id,
            p_reason: reason
        })

        if (error) {
            console.error('Error creating transfer request:', error)
            return NextResponse.json(
                { error: error.message },
                { status: 500 }
            )
        }

        if (!data?.success) {
            return NextResponse.json(
                { error: data?.error || 'Failed to create transfer request' },
                { status: 400 }
            )
        }

        return NextResponse.json(data)
    } catch (error) {
        console.error('Transfer request error:', error)
        return NextResponse.json(
            { error: 'Internal server error' },
            { status: 500 }
        )
    }
})
