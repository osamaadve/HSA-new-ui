import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase'
import { withAuthenticatedContext, getRouteId } from '@/lib/api/with-schema-context'

export const dynamic = 'force-dynamic'

/**
 * PATCH /api/notifications/[id]
 * Marks a notification as read
 */
export const PATCH = withAuthenticatedContext(async (request, context, routeParams) => {
    try {
        const supabase = await createSupabaseServerClient()

        if (!context.tenantId || !context.userId) {
            return NextResponse.json(
                { error: 'Tenant and user context required' },
                { status: 400 }
            )
        }

        const notificationId = getRouteId(routeParams)
        if (!notificationId) {
            return NextResponse.json(
                { error: 'Notification ID is required' },
                { status: 400 }
            )
        }

        // Mark as read using RPC function
        const { data: success, error: updateError } = await supabase.rpc(
            'mark_notification_read_for_user',
            {
                p_tenant_id: context.tenantId,
                p_user_id: context.userId,
                p_notification_id: notificationId
            }
        )

        if (updateError) {
            console.error('Error marking as read:', updateError)
            return NextResponse.json(
                { error: 'Failed to mark as read' },
                { status: 500 }
            )
        }

        if (!success) {
            return NextResponse.json(
                { error: 'Notification not found or access denied' },
                { status: 404 }
            )
        }

        return NextResponse.json({
            success: true
        })

    } catch (error) {
        console.error('Unexpected error in PATCH /api/notifications/[id]:', error)
        return NextResponse.json(
            { error: 'Internal server error' },
            { status: 500 }
        )
    }
})

/**
 * DELETE /api/notifications/[id]
 * Deletes a notification
 */
export const DELETE = withAuthenticatedContext(async (request, context, routeParams) => {
    try {
        const supabase = await createSupabaseServerClient()

        if (!context.tenantId || !context.userId) {
            return NextResponse.json(
                { error: 'Tenant and user context required' },
                { status: 400 }
            )
        }

        const notificationId = getRouteId(routeParams)
        if (!notificationId) {
            return NextResponse.json(
                { error: 'Notification ID is required' },
                { status: 400 }
            )
        }

        // Delete using RPC function
        const { data: success, error: deleteError } = await supabase.rpc(
            'delete_notification_for_user',
            {
                p_tenant_id: context.tenantId,
                p_user_id: context.userId,
                p_notification_id: notificationId
            }
        )

        if (deleteError) {
            console.error('Error deleting notification:', deleteError)
            return NextResponse.json(
                { error: 'Failed to delete notification' },
                { status: 500 }
            )
        }

        if (!success) {
            return NextResponse.json(
                { error: 'Notification not found or access denied' },
                { status: 404 }
            )
        }

        return NextResponse.json({
            success: true
        })

    } catch (error) {
        console.error('Unexpected error in DELETE /api/notifications/[id]:', error)
        return NextResponse.json(
            { error: 'Internal server error' },
            { status: 500 }
        )
    }
})
