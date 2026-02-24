/**
 * Customer Services API
 * 
 * Returns active services from the service catalog for the customer's tenant.
 * Used for service selection in ticket creation.
 */

import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseRouteHandlerClient } from '@/lib/supabase'

export async function GET(request: NextRequest) {
    try {
        const supabase = createSupabaseRouteHandlerClient()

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
        // Category filter available for future use
        // const categoryId = searchParams.get('category_id')

        // Get active services for the tenant
        // Note: Using search_tenant_services for better search/filter support
        // The admin_get_tenant_services RPC doesn't have p_category_id param
        const { data: services, error: servicesError } = await supabase
            .rpc('admin_get_tenant_services', {
                p_tenant_id: tenantId,
                p_active_only: true,
                p_section_code: searchParams.get('section_code') || null,
                p_search_term: searchParams.get('search') || null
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
