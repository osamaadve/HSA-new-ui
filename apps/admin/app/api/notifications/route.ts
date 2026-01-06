import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase'
import { withAuthenticatedContext } from '@/lib/api/with-schema-context'

export const dynamic = 'force-dynamic'

/**
 * GET /api/notifications
 * Lists notifications for the current user
 * Query params: limit, offset, unread_only
 */
export const GET = withAuthenticatedContext(async (request, context) => {
    try {
        const supabase = await createSupabaseServerClient()

        // System admins operate at platform level without tenant context
        // They don't have tenant-specific notifications
        if (!context.tenantId) {
            console.log(`📬 [Notifications] User ${context.userId} (${context.userRole}) has no tenant context - returning empty notifications`)
            return NextResponse.json({
                data: [],
                meta: {
                    limit: 50,
                    offset: 0,
                    message: 'System administrators do not receive tenant-specific notifications'
                }
            })
        }

        if (!context.userId) {
            console.warn('⚠️ [Notifications] Request missing userId in context')
            return NextResponse.json(
                { error: 'User context required' },
                { status: 401 }
            )
        }

        // Get query params
        const { searchParams } = new URL(request.url)
        const limit = parseInt(searchParams.get('limit') || '50')
        const offset = parseInt(searchParams.get('offset') || '0')
        const unreadOnly = searchParams.get('unread_only') === 'true'

        // Get notifications using RPC function
        const { data: notifications, error: notificationsError } = await supabase.rpc(
            'get_user_notifications',
            {
                p_tenant_id: context.tenantId,
                p_user_id: context.userId,
                p_limit: limit,
                p_offset: offset,
                p_unread_only: unreadOnly
            }
        )

        if (notificationsError) {
            console.error('Error fetching notifications:', notificationsError)
            return NextResponse.json(
                { error: 'Failed to fetch notifications' },
                { status: 500 }
            )
        }

        return NextResponse.json({
            data: notifications || [],
            meta: {
                limit,
                offset
            }
        })

    } catch (error) {
        console.error('Unexpected error in GET /api/notifications:', error)
        return NextResponse.json(
            { error: 'Internal server error' },
            { status: 500 }
        )
    }
})

/**
 * POST /api/notifications
 * Creates a test notification (for development/testing)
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

        // Parse request body
        const body = await request.json()
        const {
            type = 'system',
            title = 'Test Notification',
            content = 'This is a test notification',
            priority = 'medium',
            data = {}
        } = body

        // Create notification using RPC function
        const { data: notificationId, error: createError } = await supabase.rpc(
            'create_notification_for_user',
            {
                p_tenant_id: context.tenantId,
                p_user_id: context.userId,
                p_type: type,
                p_title: title,
                p_content: content,
                p_priority: priority,
                p_data: data
            }
        )

        if (createError) {
            console.error('Error creating notification:', createError)
            return NextResponse.json(
                { error: 'Failed to create notification' },
                { status: 500 }
            )
        }

        return NextResponse.json({
            success: true,
            data: { id: notificationId }
        }, { status: 201 })

    } catch (error) {
        console.error('Unexpected error in POST /api/notifications:', error)
        return NextResponse.json(
            { error: 'Internal server error' },
            { status: 500 }
        )
    }
})
