import { NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase'
import { withAuthenticatedContext, getRouteId } from '@/lib/api/with-schema-context'

// =====================================================
// GET /api/tickets/[id]/status-history
// =====================================================
// Get chronological history of status changes for a ticket

export const GET = withAuthenticatedContext(async (request, context, params) => {
    try {
        const supabase = await createSupabaseServerClient()
        const ticketId = getRouteId(params)

        // First verify user has access to this ticket
        const { data: ticket, error: ticketError } = await supabase.rpc('get_ticket', {
            p_tenant_id: context.tenantId,
            p_ticket_id: ticketId,
            p_user_id: context.userId,
            p_user_role: context.userRole
        })

        if (ticketError || !ticket) {
            return NextResponse.json(
                { error: 'Ticket not found or access denied' },
                { status: 404 }
            )
        }

        // Get status history
        const { data, error } = await supabase.rpc('get_ticket_status_history', {
            p_tenant_id: context.tenantId,
            p_ticket_id: ticketId
        })

        if (error) {
            console.error('Database error:', error)
            return NextResponse.json(
                { error: 'Failed to fetch status history' },
                { status: 500 }
            )
        }

        // Filter sensitive information for customers
        let filteredData = data
        if (context.userRole === 'customer') {
            filteredData = data.map((entry: { from_status: string; to_status: string; changed_by: string; changed_at: string; notes?: string; reason?: string; solution_summary?: string; client_evaluation?: string; client_evaluation_notes?: string; client_evaluation_rating?: number }) => ({
                ...entry,
                // Hide internal reasons from customers
                reason: entry.to_status === 'closed' && entry.reason ? 'مغلق من قبل الإدارة' : entry.reason,
                // Keep solution summary and evaluation visible
                solution_summary: entry.solution_summary,
                client_evaluation: entry.client_evaluation,
                client_evaluation_notes: entry.client_evaluation_notes,
                client_evaluation_rating: entry.client_evaluation_rating,
            }))
        }

        return NextResponse.json({
            data: filteredData,
            count: filteredData?.length || 0
        })

    } catch (error) {
        console.error('API Error:', error)
        return NextResponse.json(
            { error: 'Internal server error' },
            { status: 500 }
        )
    }
})
