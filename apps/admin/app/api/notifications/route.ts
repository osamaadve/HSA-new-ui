import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase'

export const dynamic = 'force-dynamic'

/**
 * GET /api/notifications
 * Lists notifications for the current user
 * Query params: limit, offset, unread_only
 */
export async function GET(request: NextRequest) {
    try {
        const supabase = await createSupabaseServerClient()

        // Get current user
        const { data: { user }, error: authError } = await supabase.auth.getUser()
        if (authError || !user) {
            return NextResponse.json(
                { error: 'Unauthorized' },
                { status: 401 }
            )
        }

        // Get query params
        const { searchParams } = new URL(request.url)
        const limit = parseInt(searchParams.get('limit') || '50')
        const offset = parseInt(searchParams.get('offset') || '0')
        const unreadOnly = searchParams.get('unread_only') === 'true'

        // Get user from template schema
        const { data: schemaUser, error: userError } = await supabase
            .schema('template')
            .from('users')
            .select('id')
            .eq('auth_user_id', user.id)
            .single()

        if (userError || !schemaUser) {
            return NextResponse.json(
                { error: 'User not found in tenant schema' },
                { status: 404 }
            )
        }

        // Build query
        let query = supabase
            .schema('template')
            .from('notifications')
            .select('*', { count: 'exact' })
            .eq('user_id', schemaUser.id)
            .order('created_at', { ascending: false })
            .range(offset, offset + limit - 1)

        if (unreadOnly) {
            query = query.eq('is_read', false)
        }

        const { data: notifications, error: notificationsError, count } = await query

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
                total: count || 0,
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
}

/**
 * POST /api/notifications
 * Creates a test notification (for development/testing)
 */
export async function POST(request: NextRequest) {
    try {
        const supabase = await createSupabaseServerClient()

        // Get current user
        const { data: { user }, error: authError } = await supabase.auth.getUser()
        if (authError || !user) {
            return NextResponse.json(
                { error: 'Unauthorized' },
                { status: 401 }
            )
        }

        // Get user from template schema
        const { data: schemaUser, error: userError } = await supabase
            .schema('template')
            .from('users')
            .select('id')
            .eq('auth_user_id', user.id)
            .single()

        if (userError || !schemaUser) {
            return NextResponse.json(
                { error: 'User not found in tenant schema' },
                { status: 404 }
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
        const { data: notificationId, error: createError } = await supabase
            .schema('template')
            .rpc('create_notification', {
                p_user_id: schemaUser.id,
                p_type: type,
                p_title: title,
                p_content: content,
                p_priority: priority,
                p_data: data
            })

        if (createError) {
            console.error('Error creating notification:', createError)
            return NextResponse.json(
                { error: 'Failed to create notification' },
                { status: 500 }
            )
        }

        // Fetch the created notification
        const { data: notification, error: fetchError } = await supabase
            .schema('template')
            .from('notifications')
            .select('*')
            .eq('id', notificationId)
            .single()

        if (fetchError) {
            console.error('Error fetching created notification:', fetchError)
            return NextResponse.json(
                { error: 'Notification created but failed to fetch' },
                { status: 500 }
            )
        }

        return NextResponse.json({
            success: true,
            data: notification
        }, { status: 201 })

    } catch (error) {
        console.error('Unexpected error in POST /api/notifications:', error)
        return NextResponse.json(
            { error: 'Internal server error' },
            { status: 500 }
        )
    }
}
