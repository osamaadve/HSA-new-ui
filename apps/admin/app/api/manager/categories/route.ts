/**
 * API Route: Get Ticket Categories
 * 
 * Returns list of all active ticket categories from the database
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

        // Call RPC function to get categories
        const { data: categories, error } = await supabase.rpc('list_ticket_categories', {
            p_tenant_id: context.tenantId
        })

        if (error) {
            console.error('Error fetching categories:', error)
            return NextResponse.json(
                { error: 'Failed to fetch categories' },
                { status: 500 }
            )
        }

        // Transform to format expected by UI
        const transformedCategories = (categories || []).map((c: { id: string; name: string; description?: string; is_active: boolean; sla_response_hours?: number; sla_resolution_hours?: number; icon?: string; section_code?: string; service_count?: number; default_priority_id?: string; default_team_id?: string }) => ({
            id: c.id,
            name: c.name,
            description: c.description,
            is_active: c.is_active,
            // NEW: SLA fields from list_ticket_categories
            sla_response_hours: c.sla_response_hours,
            sla_resolution_hours: c.sla_resolution_hours,
            icon: c.icon,
            section_code: c.section_code,
            service_count: c.service_count,
            default_priority_id: c.default_priority_id,
            default_team_id: c.default_team_id
        }))

        return NextResponse.json({
            data: transformedCategories
        })

    } catch (error) {
        console.error('Categories API error:', error)
        return NextResponse.json(
            { error: 'Internal server error' },
            { status: 500 }
        )
    }
})
