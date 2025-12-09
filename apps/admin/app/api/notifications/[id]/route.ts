import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase'

export const dynamic = 'force-dynamic'

/**
 * PATCH /api/notifications/[id]
 * Marks a notification as read
 */
export async function PATCH(
    request: NextRequest,
    { params }: { params: { id: string } }
) {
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

        const notificationId = params.id

        // Mark as read using RPC function
        const { data: success, error: updateError } = await supabase
            .schema('template')
            .rpc('mark_notification_as_read', {
                p_notification_id: notificationId
            })

        if (updateError) {
            console.error('Error marking notification as read:', updateError)
            return NextResponse.json(
                { error: 'Failed to mark notification as read' },
                { status: 500 }
            )
        }

        if (!success) {
            return NextResponse.json(
                { error: 'Notification not found or already read' },
                { status: 404 }
            )
        }

        return NextResponse.json({
            success: true,
            message: 'Notification marked as read'
        })

    } catch (error) {
        console.error('Unexpected error in PATCH /api/notifications/[id]:', error)
        return NextResponse.json(
            { error: 'Internal server error' },
            { status: 500 }
        )
    }
}

/**
 * DELETE /api/notifications/[id]
 * Deletes a notification
 */
export async function DELETE(
    request: NextRequest,
    { params }: { params: { id: string } }
) {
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

        const notificationId = params.id

        // Delete notification (only if owned by user)
        const { error: deleteError } = await supabase
            .schema('template')
            .from('notifications')
            .delete()
            .eq('id', notificationId)
            .eq('user_id', schemaUser.id)

        if (deleteError) {
            console.error('Error deleting notification:', deleteError)
            return NextResponse.json(
                { error: 'Failed to delete notification' },
                { status: 500 }
            )
        }

        return NextResponse.json({
            success: true,
            message: 'Notification deleted'
        })

    } catch (error) {
        console.error('Unexpected error in DELETE /api/notifications/[id]:', error)
        return NextResponse.json(
            { error: 'Internal server error' },
            { status: 500 }
        )
    }
}
