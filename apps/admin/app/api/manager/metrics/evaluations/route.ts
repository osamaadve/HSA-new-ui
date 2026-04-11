import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase'
import { withManagerContext } from '@/lib/api/with-schema-context'

// =====================================================
// Manager Evaluation Metrics API
// =====================================================
// GET /api/manager/metrics/evaluations - Get evaluation metrics for dashboard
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

        // Use existing RPC function
        const { data, error } = await supabase.rpc('get_evaluation_metrics', {
            p_tenant_id: context.tenantId
        })

        if (error) {
            console.error('Error fetching evaluation metrics:', error)
            // Return empty metrics on error
            return NextResponse.json({
                success: true,
                data: {
                    total_evaluations: 0,
                    accepted_count: 0,
                    rejected_count: 0,
                    acceptance_rate: 0,
                    average_rating: 0,
                    pending_evaluations: 0
                }
            })
        }

        // Handle both object and direct value responses
        const metrics = typeof data === 'object' && data !== null ? data : {
            total_evaluations: 0,
            accepted_count: 0,
            rejected_count: 0,
            acceptance_rate: 0,
            average_rating: 0,
            pending_evaluations: 0
        }

        return NextResponse.json({
            success: true,
            data: metrics
        })

    } catch (error: unknown) {
        console.error('Error fetching evaluation metrics:', error)
        return NextResponse.json(
            { error: 'Failed to fetch metrics' },
            { status: 500 }
        )
    }
})
