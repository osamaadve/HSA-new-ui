import { NextResponse } from 'next/server'
import { createSupabaseAdminClient } from '@/lib/supabase'
import { withAuthenticatedContext } from '@/lib/api/with-schema-context'

/**
 * GET /api/customer/ticket-settings
 * Returns ticket settings relevant to the customer ticket creation form.
 * This is a customer-facing, read-only endpoint.
 */
export const GET = withAuthenticatedContext(async (request, context) => {
    try {
        if (!context.tenantId || !context.schemaName) {
            return NextResponse.json({ error: 'Tenant context required' }, { status: 400 })
        }

        const supabase = createSupabaseAdminClient()

        // Use raw SQL query to fetch from tenant schema (Supabase client doesn't support schema-qualified names)
        const { data: settings, error: settingsError } = await supabase.rpc('get_ticket_settings', {
            p_tenant_id: context.tenantId
        })

        if (settingsError) {
            // Return defaults if settings not found or function doesn't exist
            if (settingsError.code === 'PGRST116' || settingsError.code === '42883' || settingsError.code === '42P01') {
                console.log('Ticket settings not found, returning defaults')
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
            priority_mode: settings?.priority_mode || 'auto',
            allow_customer_priority_selection: settings?.allow_customer_priority_selection ?? false,
            show_sla_preview: settings?.show_sla_preview ?? true,
        })

    } catch (error) {
        console.error('Customer ticket-settings API error:', error)
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
    }
})
