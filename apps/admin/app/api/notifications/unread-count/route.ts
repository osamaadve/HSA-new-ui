import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase'
import { withAuthenticatedContext } from '@/lib/api/with-schema-context'

export const dynamic = 'force-dynamic'

/**
 * GET /api/notifications/unread-count
 * Returns the count of unread notifications for the current user
 */
export const GET = withAuthenticatedContext(async (request, context) => {
    try {
        const supabase = await createSupabaseServerClient()

        if (!context.tenantId || !context.userId) {
            return NextResponse.json(
                { error: 'Tenant and user context required' },
                { status: 400 }
            )
        }

        // Get unread count using RPC function
        const { data: count, error: countError } = await supabase.rpc(
            'get_unread_notification_count_for_user',
            {
                p_tenant_id: context.tenantId,
                p_user_id: context.userId
            }
        )

        if (countError) {
            console.error('Error getting unread count:', countError)
            return NextResponse.json(
                { error: 'Failed to get unread count' },
                { status: 500 }
            )
        }

        return NextResponse.json({
            count: count || 0
        })

    } catch (error) {
        console.error('Unexpected error in GET /api/notifications/unread-count:', error)
        return NextResponse.json(
            { error: 'Internal server error' },
            { status: 500 }
        )
    }
})
