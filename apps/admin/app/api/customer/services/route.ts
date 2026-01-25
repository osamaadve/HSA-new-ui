/**
 * Customer Services API
 * 
 * Returns active services from the service catalog for the customer's tenant.
 * Used for service selection in ticket creation.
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

        const tenantId = tenantUser.tenant_id

        // Get optional category filter from query params
        const { searchParams } = new URL(request.url)
        const categoryId = searchParams.get('category_id')

        // Get active services for the tenant
        const { data: services, error: servicesError } = await supabase
            .rpc('admin_get_tenant_services', {
                p_tenant_id: tenantId,
                p_active_only: true,
                p_category_id: categoryId || null
            })

        if (servicesError) {
            console.error('Error fetching services:', servicesError)
            return NextResponse.json(
                { error: 'Failed to fetch services' },
                { status: 500 }
            )
        }

        return NextResponse.json({
            success: true,
            data: services || []
        })

    } catch (error) {
        console.error('Customer services API error:', error)
        return NextResponse.json(
            { error: 'Internal server error' },
            { status: 500 }
        )
    }
}
