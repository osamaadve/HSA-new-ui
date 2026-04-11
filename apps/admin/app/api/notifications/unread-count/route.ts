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

        // System admins operate at platform level without tenant context
        if (!context.tenantId) {
            console.log(`📬 [Notifications/Unread] User ${context.userId} (${context.userRole}) has no tenant context - returning count: 0`)
            return NextResponse.json({ 
                count: 0,
                message: 'System administrators do not receive tenant-specific notifications'
            })
        }

        if (!context.userId) {
            console.warn('⚠️ [Notifications/Unread] Request missing userId in context')
            return NextResponse.json(
                { error: 'User context required' },
                { status: 401 }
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
