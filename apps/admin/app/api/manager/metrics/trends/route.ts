import { NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase'
import { withManagerContext } from '@/lib/api/with-schema-context'

// =====================================================
// Manager Ticket Trends API
// =====================================================
// GET /api/manager/metrics/trends - Get ticket trends for dashboard chart
// =====================================================

export const GET = withManagerContext(async (request, context) => {
    try {
        const supabase = await createSupabaseServerClient()

        if (!context.tenantId) {
            return NextResponse.json(
                { error: 'Tenant context required' },
                { status: 400 }
            )
        }

        // Parse query parameters
        const { searchParams } = new URL(request.url)
        const districtId = searchParams.get('district_id') || null  // NEW: district filter

        // Use existing RPC function with correct parameter name (p_days_back)
        const { data, error } = await supabase.rpc('get_ticket_trends', {
            p_tenant_id: context.tenantId,
            p_days_back: 7,
            p_district_id: districtId  // NEW: district filter
        })

        if (error) {
            console.error('Error fetching ticket trends:', error)
            return NextResponse.json({
                success: true,
                data: []
            })
        }

        // Transform the response to match chart expectations
        // Existing function returns: { date, count, opened, resolved }
        // Chart expects: { date, created, resolved, open }
        const transformedData = (data || []).map((item: { date?: string; opened?: number; count?: number; resolved?: number }) => ({
            date: item.date?.substring(5) || item.date, // Format as MM/DD if full date
            created: item.opened || item.count || 0,
            resolved: item.resolved || 0,
            open: item.opened || 0
        }))

        return NextResponse.json({
            success: true,
            data: transformedData
        })

    } catch (error: unknown) {
        console.error('Error fetching trends:', error)
        return NextResponse.json(
            { error: 'Failed to fetch trends' },
            { status: 500 }
        )
    }
})
