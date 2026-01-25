/**
 * Support Portal Districts API
 * 
 * Returns active districts for the support agent/manager's tenant.
 * Used for district filtering in ticket lists.
 */

import { NextRequest, NextResponse } from 'next/server'
import { createRouteHandlerClient } from '@supabase/auth-helpers-nextjs'
import { cookies } from 'next/headers'

export async function GET(request: NextRequest) {
    try {
        const supabase = createRouteHandlerClient({ cookies })

        // Get current user
        const { data: { user }, error: authError } = await supabase.auth.getUser()
        if (authError || !user) {
            return NextResponse.json(
                { error: 'Unauthorized' },
                { status: 401 }
            )
        }

        // Get user's tenant
        const { data: tenantUser, error: tenantError } = await supabase
            .rpc('get_user_tenant', { p_user_id: user.id })

        if (tenantError || !tenantUser) {
            return NextResponse.json(
                { error: 'Tenant not found' },
                { status: 404 }
            )
        }

        // Verify user is support agent or manager
        if (!['support_agent', 'support_manager', 'admin'].includes(tenantUser.role)) {
            return NextResponse.json(
                { error: 'Access denied. Support role required.' },
                { status: 403 }
            )
        }

        const tenantId = tenantUser.tenant_id

        // Get active districts for the tenant
        const { data: districts, error: districtsError } = await supabase
            .rpc('admin_get_tenant_districts', {
                p_tenant_id: tenantId,
                p_active_only: true
            })

        if (districtsError) {
            console.error('Error fetching districts:', districtsError)
            return NextResponse.json(
                { error: 'Failed to fetch districts' },
                { status: 500 }
            )
        }

        return NextResponse.json({
            success: true,
            data: districts || []
        })

    } catch (error) {
        console.error('Support districts API error:', error)
        return NextResponse.json(
            { error: 'Internal server error' },
            { status: 500 }
        )
    }
}
