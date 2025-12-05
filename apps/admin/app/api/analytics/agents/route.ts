import { NextRequest, NextResponse } from 'next/server'
import { createRouteHandlerClient } from '@supabase/auth-helpers-nextjs'
import { cookies } from 'next/headers'

/**
 * GET /api/analytics/agents
 * Returns agent performance metrics
 * 
 * Query Parameters:
 * - start_date (optional): ISO date string, defaults to 30 days ago
 * - end_date (optional): ISO date string, defaults to now
 * - tenant_id (optional): Tenant UUID, uses current user's tenant if not provided
 */
export async function GET(request: NextRequest) {
    try {
        // Create Supabase client
        const supabase = createRouteHandlerClient({ cookies })

        // Check authentication
        const { data: { session }, error: authError } = await supabase.auth.getSession()

        if (authError || !session) {
            return NextResponse.json(
                { error: 'Unauthorized' },
                { status: 401 }
            )
        }

        // Get user info
        const user = session.user
        const userRole = user.app_metadata?.tenant_role || user.user_metadata?.role
        const userTenantId = user.app_metadata?.tenant_id || user.user_metadata?.tenant_id

        // Only system_admin and support_manager can access analytics
        if (!['system_admin', 'support_manager'].includes(userRole)) {
            return NextResponse.json(
                { error: 'Forbidden: Insufficient permissions' },
                { status: 403 }
            )
        }

        // Get query parameters
        const searchParams = request.nextUrl.searchParams
        const startDate = searchParams.get('start_date') || new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString()
        const endDate = searchParams.get('end_date') || new Date().toISOString()
        const tenantId = searchParams.get('tenant_id') || userTenantId

        if (!tenantId) {
            return NextResponse.json(
                { error: 'Tenant ID is required' },
                { status: 400 }
            )
        }

        // Validate date format
        if (isNaN(Date.parse(startDate)) || isNaN(Date.parse(endDate))) {
            return NextResponse.json(
                { error: 'Invalid date format. Use ISO 8601 format.' },
                { status: 400 }
            )
        }

        // Call the database function
        const { data, error } = await supabase.rpc('get_agent_performance_report', {
            p_tenant_id: tenantId,
            p_start_date: startDate,
            p_end_date: endDate
        })

        if (error) {
            console.error('Database error:', error)
            return NextResponse.json(
                { error: 'Failed to fetch agent performance data', details: error.message },
                { status: 500 }
            )
        }

        // Check if function returned an error
        if (data?.error) {
            return NextResponse.json(
                { error: data.error },
                { status: 400 }
            )
        }

        return NextResponse.json({
            success: true,
            data,
            meta: {
                start_date: startDate,
                end_date: endDate,
                tenant_id: tenantId,
                total_agents: Array.isArray(data) ? data.length : 0
            }
        })

    } catch (error) {
        console.error('Unexpected error in /api/analytics/agents:', error)
        return NextResponse.json(
            { error: 'Internal server error' },
            { status: 500 }
        )
    }
}
