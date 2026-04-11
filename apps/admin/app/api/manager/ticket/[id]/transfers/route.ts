/**
 * GET /api/manager/ticket/[id]/transfers
 * Get transfer history for a ticket (for managers)
 */

import { NextResponse } from 'next/server'
import { withManagerContext } from '@/lib/api/with-schema-context'
import { createSupabaseServerClient } from '@/lib/supabase'

export const GET = withManagerContext(async (request, context, params) => {
    try {
        const ticketId = params?.id as string

        if (!ticketId) {
            return NextResponse.json(
                { error: 'Ticket ID is required' },
                { status: 400 }
            )
        }

        const supabase = await createSupabaseServerClient()

        // Get all transfer requests for this ticket
        const { data, error } = await supabase
            .schema(context.schemaName as 'public')
            .from('pending_transfer_requests')
            .select(`
                id,
                ticket_id,
                status,
                reason,
                review_notes,
                requested_at,
                reviewed_at,
                from_agent:from_agent_id(id, full_name),
                to_agent:to_agent_id(id, full_name)
            `)
            .eq('ticket_id', ticketId)
            .order('requested_at', { ascending: false })

        if (error) {
            console.error('Error fetching transfers:', error)
            return NextResponse.json(
                { error: error.message },
                { status: 500 }
            )
        }

        // Transform to appropriate format
        const transfers = (data || []).map((t: { id: string; ticket_id: string; from_agent: { id: string; full_name: string }[]; to_agent: { id: string; full_name: string }[]; status: string; reason?: string; review_notes?: string; requested_at: string; reviewed_at?: string }) => ({
            id: t.id,
            ticket_id: t.ticket_id,
            from_agent_name: t.from_agent?.[0]?.full_name || 'Unknown',
            to_agent_name: t.to_agent?.[0]?.full_name || 'Unknown',
            status: t.status,
            reason: t.reason,
            review_notes: t.review_notes,
            requested_at: t.requested_at,
            reviewed_at: t.reviewed_at
        }))

        return NextResponse.json({
            success: true,
            transfers
        })
    } catch (error) {
        console.error('Transfer history error:', error)
        return NextResponse.json(
            { error: 'Internal server error' },
            { status: 500 }
        )
    }
})
