import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase'

export const dynamic = 'force-dynamic'

/**
 * GET /api/notifications/preferences
 * Returns notification preferences for the current user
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

        // Get user preferences from template schema
        const { data: schemaUser, error: userError } = await supabase
            .schema('template')
            .from('users')
            .select('notification_preferences')
            .eq('auth_user_id', user.id)
            .single()

        if (userError || !schemaUser) {
            return NextResponse.json(
                { error: 'User not found in tenant schema' },
                { status: 404 }
            )
        }

        return NextResponse.json({
            preferences: schemaUser.notification_preferences || {}
        })

    } catch (error) {
        console.error('Unexpected error in GET /api/notifications/preferences:', error)
        return NextResponse.json(
            { error: 'Internal server error' },
            { status: 500 }
        )
    }
}

/**
 * PATCH /api/notifications/preferences
 * Updates notification preferences for the current user
 */
export async function PATCH(request: NextRequest) {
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
            .select('id, notification_preferences')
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
        const newPreferences = body.preferences || body

        // Merge with existing preferences
        const updatedPreferences = {
            ...schemaUser.notification_preferences,
            ...newPreferences
        }

        // Update preferences
        const { error: updateError } = await supabase
            .schema('template')
            .from('users')
            .update({ notification_preferences: updatedPreferences })
            .eq('id', schemaUser.id)

        if (updateError) {
            console.error('Error updating notification preferences:', updateError)
            return NextResponse.json(
                { error: 'Failed to update preferences' },
                { status: 500 }
            )
        }

        return NextResponse.json({
            success: true,
            preferences: updatedPreferences,
            message: 'Notification preferences updated'
        })

    } catch (error) {
        console.error('Unexpected error in PATCH /api/notifications/preferences:', error)
        return NextResponse.json(
            { error: 'Internal server error' },
            { status: 500 }
        )
    }
}
