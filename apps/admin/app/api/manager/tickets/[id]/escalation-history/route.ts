import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase'
import { withManagerContext } from '@/lib/api/with-schema-context'

// =====================================================
// Get Ticket Escalation History API for Manager
// =====================================================
// GET /api/manager/tickets/[id]/escalation-history
// =====================================================

export const GET = withManagerContext(async (
    request: NextRequest,
    context: any
) => {
    try {
        const supabase = await createSupabaseServerClient()

        // Extract ticket ID from URL
        const url = new URL(request.url)
        const pathParts = url.pathname.split('/')
        // URL is /api/manager/tickets/[id]/escalation-history
        const ticketId = pathParts[pathParts.length - 2]

        if (!context.tenantId || !ticketId) {
            return NextResponse.json(
                { error: 'Tenant context and ticket ID required' },
                { status: 400 }
            )
        }

        // Call the get_ticket_escalation_history RPC function
        const { data, error } = await supabase.rpc('get_ticket_escalation_history', {
            tenant_id_param: context.tenantId,
            p_ticket_id: ticketId
        })

        if (error) {
            console.error('Error getting escalation history:', error)
            return NextResponse.json({
                success: true,
                history: [],
                total_escalations: 0,
                message: 'Could not fetch escalation history'
            })
        }

        return NextResponse.json({
            success: true,
            history: data?.history || [],
            total_escalations: data?.total_escalations || 0
        })

    } catch (error) {
        console.error('Get escalation history API error:', error)
        return NextResponse.json(
            { error: 'Internal server error' },
            { status: 500 }
        )
    }
})
