// =====================================================
// SINGLE USER DETAILS API
// =====================================================
// Get enhanced details for a specific user
// =====================================================

import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase'

/**
 * GET /api/admin/users/[id]/details
 * Fetch enhanced details for a specific user including:
 * - User basic information
 * - Team relationships
 * - Activity metrics
 * - Notification preferences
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

        // Call RPC function to get user details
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
                { error: 'Failed to retrieve user details', details: error.message },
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
            data: userDetails
        })

    } catch (error) {
        console.error('User details API error:', error)
        return NextResponse.json(
            { error: 'Internal server error' },
            { status: 500 }
        )
    }
}
