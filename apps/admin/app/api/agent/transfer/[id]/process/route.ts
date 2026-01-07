/**
 * POST /api/agent/transfer/[id]/process
 * Process (approve/reject) a transfer request
 */

import { NextRequest, NextResponse } from 'next/server'
import { withAgentContext } from '@/lib/api/with-schema-context'
import { createSupabaseServerClient } from '@/lib/supabase'

export const POST = withAgentContext(async (request, context, params) => {
    try {
        const supabase = await createSupabaseServerClient()
        const resolvedParams = await params
        const requestId = resolvedParams?.params?.id

        if (!requestId) {
            return NextResponse.json(
                { error: 'Request ID is required' },
                { status: 400 }
            )
        }

        const body = await request.json()
        const { action, notes } = body

        if (!action || !['approve', 'reject'].includes(action)) {
            return NextResponse.json(
                { error: 'Valid action (approve/reject) is required' },
                { status: 400 }
            )
        }

        const { data, error } = await supabase.rpc('process_transfer_request', {
            tenant_id_param: context.tenantId,
            p_request_id: requestId,
            p_action: action,
            p_notes: notes || null
        })

        if (error) {
            console.error('Error processing transfer:', error)
            return NextResponse.json(
                { error: error.message },
                { status: 500 }
            )
        }

        if (!data?.success) {
            return NextResponse.json(
                { error: data?.error || 'Failed to process transfer request' },
                { status: 400 }
            )
        }

        return NextResponse.json(data)
    } catch (error) {
        console.error('Process transfer error:', error)
        return NextResponse.json(
            { error: 'Internal server error' },
            { status: 500 }
        )
    }
})
