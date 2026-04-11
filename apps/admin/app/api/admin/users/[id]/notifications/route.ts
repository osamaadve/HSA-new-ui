// =====================================================
// USER NOTIFICATION PREFERENCES API
// =====================================================
// Manages user notification settings
// Users can update their own preferences
// Admins/Managers can update any user's preferences
// =====================================================

import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase'
import { z } from 'zod'

// =====================================================
// VALIDATION SCHEMAS
// =====================================================

// Channel preferences schema
const channelPreferencesSchema = z.object({
    sms: z.boolean(),
    push: z.boolean(),
    email: z.boolean(),
    in_app: z.boolean()
})

// Event-specific notification preferences
const eventPreferencesSchema = z.object({
    sla_breach: channelPreferencesSchema.optional(),
    sla_warning: channelPreferencesSchema.optional(),
    ticket_created: channelPreferencesSchema.optional(),
    ticket_updated: channelPreferencesSchema.optional(),
    ticket_assigned: channelPreferencesSchema.optional(),
    message_received: channelPreferencesSchema.optional()
})

// Complete notification preferences schema
const notificationPreferencesSchema = z.object({
    sms: z.boolean(),
    push: z.boolean(),
    email: z.boolean(),
    in_app: z.boolean(),
    events: eventPreferencesSchema.optional()
})

/**
 * PUT /api/admin/users/[id]/notifications
 * Update notification preferences for a specific user
 */
export async function PUT(
    request: NextRequest,
    { params }: { params: { id: string } }
) {
    try {
        const userId = params.id

        // Validate UUID format
        const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
        if (!uuidRegex.test(userId)) {
            return NextResponse.json(
                { error: 'Invalid user ID format' },
                { status: 400 }
            )
        }

        const supabase = await createSupabaseServerClient()

        // Verify authentication
        const { data: { user }, error: authError } = await supabase.auth.getUser()

        if (authError || !user) {
            return NextResponse.json(
                { error: 'Unauthorized' },
                { status: 401 }
            )
        }

        // Parse and validate request body
        const body = await request.json()
        const validation = notificationPreferencesSchema.safeParse(body)

        if (!validation.success) {
            return NextResponse.json(
                {
                    error: 'Invalid notification preferences format',
                    details: validation.error.errors
                },
                { status: 400 }
            )
        }

        const preferences = validation.data

        // Call RPC function to update preferences
        const { data, error } = await supabase
            .rpc('update_user_notification_preferences', {
                p_user_id: userId,
                p_preferences: preferences
            })

        if (error) {
            console.error('Failed to update notification preferences:', error)
            return NextResponse.json(
                { error: 'Failed to update preferences', details: error.message },
                { status: 500 }
            )
        }

        // Check if the RPC returned an error (embedded in result)
        if (data && !data.success) {
            return NextResponse.json(
                { error: data.error },
                { status: 403 }
            )
        }

        return NextResponse.json({
            success: true,
            message: 'Notification preferences updated successfully',
            preferences: data?.preferences || preferences
        })

    } catch (error) {
        console.error('Notification preferences API error:', error)
        return NextResponse.json(
            { error: 'Internal server error' },
            { status: 500 }
        )
    }
}

/**
 * GET /api/admin/users/[id]/notifications
 * Get notification preferences for a specific user
 */
export async function GET(
    request: NextRequest,
    { params }: { params: { id: string } }
) {
    try {
        const userId = params.id

        // Validate UUID format
        const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
        if (!uuidRegex.test(userId)) {
            return NextResponse.json(
                { error: 'Invalid user ID format' },
                { status: 400 }
            )
        }

        const supabase = await createSupabaseServerClient()

        // Verify authentication
        const { data: { user }, error: authError } = await supabase.auth.getUser()

        if (authError || !user) {
            return NextResponse.json(
                { error: 'Unauthorized' },
                { status: 401 }
            )
        }

        // Get user details to retrieve notification preferences
        const { data, error } = await supabase
            .rpc('get_user_details_by_id', {
                p_user_id: userId
            })

        if (error) {
            console.error('Failed to fetch user details:', error)

            if (error.message.includes('Permission denied')) {
                return NextResponse.json(
                    { error: 'Insufficient permissions' },
                    { status: 403 }
                )
            }

            return NextResponse.json(
                { error: 'Failed to retrieve notification preferences', details: error.message },
                { status: 500 }
            )
        }

        if (!data || data.length === 0) {
            return NextResponse.json(
                { error: 'User not found' },
                { status: 404 }
            )
        }

        const userDetails = data[0]

        return NextResponse.json({
            userId: userDetails.id,
            preferences: userDetails.notification_preferences || {}
        })

    } catch (error) {
        console.error('Get notification preferences API error:', error)
        return NextResponse.json(
            { error: 'Internal server error' },
            { status: 500 }
        )
    }
}
