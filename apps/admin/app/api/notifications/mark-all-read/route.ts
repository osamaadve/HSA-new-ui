import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase'

export const dynamic = 'force-dynamic'

/**
 * POST /api/notifications/mark-all-read
 * Marks all unread notifications as read for the current user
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

        // Mark all as read using RPC function
        const { data: updatedCount, error: updateError } = await supabase
            .schema('template')
            .rpc('mark_all_notifications_read', {
                p_user_id: schemaUser.id
            })

        if (updateError) {
            console.error('Error marking all notifications as read:', updateError)
            return NextResponse.json(
                { error: 'Failed to mark all notifications as read' },
                { status: 500 }
            )
        }

        return NextResponse.json({
            success: true,
            updated_count: updatedCount || 0,
            message: `Marked ${updatedCount || 0} notifications as read`
        })

    } catch (error) {
        console.error('Unexpected error in POST /api/notifications/mark-all-read:', error)
        return NextResponse.json(
            { error: 'Internal server error' },
            { status: 500 }
        )
    }
}
