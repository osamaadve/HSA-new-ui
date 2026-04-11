import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase'
import { withAuthenticatedContext } from '@/lib/api/with-schema-context'

export const dynamic = 'force-dynamic'

/**
 * POST /api/notifications/mark-all-read
 * Marks all notifications as read for the current user
 */
export const POST = withAuthenticatedContext(async (request, context) => {
    try {
        const supabase = await createSupabaseServerClient()

        if (!context.tenantId || !context.userId) {
            return NextResponse.json(
                { error: 'Tenant and user context required' },
                { status: 400 }
            )
        }

        // Mark all as read using RPC function
        const { data: updatedCount, error: updateError } = await supabase.rpc(
            'mark_all_notifications_read_for_user',
            {
                p_tenant_id: context.tenantId,
                p_user_id: context.userId
            }
        )

        if (updateError) {
            console.error('Error marking all as read:', updateError)
            return NextResponse.json(
                { error: 'Failed to mark all as read' },
                { status: 500 }
            )
        }

        return NextResponse.json({
            success: true,
            updated: updatedCount || 0
        })

    } catch (error) {
        console.error('Unexpected error in POST /api/notifications/mark-all-read:', error)
        return NextResponse.json(
            { error: 'Internal server error' },
            { status: 500 }
        )
    }
})
