import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase'
import { withAuthenticatedContext } from '@/lib/api/with-schema-context'

// =====================================================
// Customer Business Hours API
// =====================================================
// GET /api/business-hours - Get business hours for ticket form display
// =====================================================

export const GET = withAuthenticatedContext(async (request: NextRequest, context) => {
    try {
        const supabase = await createSupabaseServerClient()

        if (!context.tenantId) {
            return NextResponse.json(
                { error: 'Tenant context required' },
                { status: 400 }
            )
        }

        // Get business hours from tenant schema
        const { data, error } = await supabase.rpc('get_tenant_business_hours', {
            p_tenant_id: context.tenantId
        })

        if (error) {
            console.error('Error fetching business hours:', error)
            return NextResponse.json(
                { error: 'Failed to fetch business hours' },
                { status: 500 }
            )
        }

        return NextResponse.json(data || {
            working_hours: {},
            holidays: [],
            timezone: 'Asia/Riyadh'
        })
    } catch (error) {
        console.error('Business hours API error:', error)
        return NextResponse.json(
            { error: 'Internal server error' },
            { status: 500 }
        )
    }
})
