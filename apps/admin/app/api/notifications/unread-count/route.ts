import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase'

export const dynamic = 'force-dynamic'

/**
 * GET /api/notifications/unread-count
 * Returns the count of unread notifications for the current user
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

        // Get unread count using RPC function
        const { data: count, error: countError } = await supabase
            .schema('template')
            .rpc('get_unread_notification_count', {
                p_user_id: schemaUser.id
            })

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
}
