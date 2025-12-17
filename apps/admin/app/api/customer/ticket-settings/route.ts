import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase/server'

/**
 * GET /api/customer/ticket-settings
 * Returns ticket settings relevant to the customer ticket creation form.
 * This is a customer-facing, read-only endpoint.
 */
export async function GET(request: NextRequest) {
    try {
        const supabase = await createSupabaseServerClient()

        // Get the current user's session to determine their tenant
        const { data: { user }, error: userError } = await supabase.auth.getUser()

        if (userError || !user) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
        }

        // Get user's tenant_id from their profile
        const { data: profile, error: profileError } = await supabase
            .from('users')
            .select('tenant_id')
            .eq('id', user.id)
            .single()

        if (profileError || !profile?.tenant_id) {
            return NextResponse.json({ error: 'User not associated with a tenant' }, { status: 403 })
        }

        // Get tenant's schema name
        const { data: tenant, error: tenantError } = await supabase
            .from('tenants')
            .select('schema_name')
            .eq('id', profile.tenant_id)
            .single()

        if (tenantError || !tenant?.schema_name) {
            return NextResponse.json({ error: 'Tenant not found' }, { status: 404 })
        }

        // Fetch ticket_settings from tenant's schema
        const { data: settings, error: settingsError } = await supabase
            .from(`${tenant.schema_name}.ticket_settings`)
            .select('priority_mode, allow_customer_priority_selection, show_sla_preview')
            .single()

        if (settingsError) {
            // Return defaults if settings not found
            if (settingsError.code === 'PGRST116') {
                return NextResponse.json({
                    priority_mode: 'auto',
                    allow_customer_priority_selection: false,
                    show_sla_preview: true,
                })
            }
            console.error('Error fetching ticket settings:', settingsError)
            return NextResponse.json({ error: 'Failed to fetch settings' }, { status: 500 })
        }

        return NextResponse.json({
            priority_mode: settings.priority_mode || 'auto',
            allow_customer_priority_selection: settings.allow_customer_priority_selection ?? false,
            show_sla_preview: settings.show_sla_preview ?? true,
        })

    } catch (error) {
        console.error('Customer ticket-settings API error:', error)
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
    }
}
