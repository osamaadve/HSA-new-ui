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
        const transformedCategories = (categories || []).map((c: any) => ({
            id: c.id,
            name: c.name,
            description: c.description,
            is_active: c.is_active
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
