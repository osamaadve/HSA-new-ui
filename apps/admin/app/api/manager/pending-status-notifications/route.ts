import { NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase'
import { withManagerContext } from '@/lib/api/with-schema-context'

/**
 * GET /api/manager/pending-status-notifications
 * Returns pending status notifications for tickets in manager's teams
 */
export const GET = withManagerContext(async (request, context) => {
    try {
        const supabase = await createSupabaseServerClient()

        if (!context.tenantId) {
            return NextResponse.json(
                { error: 'Tenant context required' },
                { status: 400 }
            )
        }

        // Call RPC to get pending notifications
        const { data, error } = await supabase.rpc('get_pending_status_notifications', {
            p_tenant_id: context.tenantId,
            p_manager_id: null // Will use authenticated user
        })

        if (error) {
            console.error('Error fetching pending notifications:', error)
            return NextResponse.json(
                { error: error instanceof Error ? error.message : 'Unknown error' },
                { status: 500 }
            )
        }

        return NextResponse.json({
            success: true,
            notifications: data || []
        })
    } catch (error: unknown) {
        console.error('Error in pending notifications API:', error)
        return NextResponse.json(
            { error: error instanceof Error ? error.message : 'Internal server error' },
            { status: 500 }
        )
    }
})
