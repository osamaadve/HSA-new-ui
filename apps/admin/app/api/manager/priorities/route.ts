/**
 * API Route: Get Ticket Priorities
 * 
 * Returns list of all active ticket priorities from the database
 */

import { NextResponse } from 'next/server'
import { withManagerContext } from '@/lib/api/with-schema-context'
import { createSupabaseServerClient } from '@/lib/supabase'

export const GET = withManagerContext(async (request, context) => {
    try {
        const supabase = await createSupabaseServerClient()

        if (!context.tenantId) {
            return NextResponse.json(
                { error: 'Tenant context required' },
                { status: 400 }
            )
        }

        // Call RPC function to get priorities
        const { data: priorities, error } = await supabase.rpc('list_ticket_priorities', {
            p_tenant_id: context.tenantId
        })

        if (error) {
            console.error('Error fetching priorities:', error)
            return NextResponse.json(
                { error: 'Failed to fetch priorities' },
                { status: 500 }
            )
        }

        // Transform to format expected by UI
        const transformedPriorities = (priorities || []).map((p: { id: string; name: string; level: number; color: string; response_time_hours: number; is_default: boolean }) => ({
            id: p.id,
            name: p.name,
            level: p.level,
            color: p.color,
            response_time_hours: p.response_time_hours,
            is_default: p.is_default
        }))

        return NextResponse.json({
            data: transformedPriorities
        })

    } catch (error) {
        console.error('Priorities API error:', error)
        return NextResponse.json(
            { error: 'Internal server error' },
            { status: 500 }
        )
    }
})
