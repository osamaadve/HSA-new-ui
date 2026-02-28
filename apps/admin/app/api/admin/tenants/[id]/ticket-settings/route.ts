import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseAdminClient } from '@/lib/supabase'
import { withSystemAdminContext, getRouteId } from '@/lib/api/with-schema-context'
import { withPermissionCheck } from '@/lib/auth/api-permission-guard'
import { z } from 'zod'

const ticketSettingsSchema = z.object({
    priority_mode: z.enum(['auto', 'semi_auto', 'manual']).optional(),
    allow_priority_override_roles: z.array(z.string()).optional(),
    require_category_selection: z.boolean().optional(),
    show_sla_preview: z.boolean().optional(),
    show_priority_to_customer: z.boolean().optional(),
    default_source: z.string().optional(),
    auto_assign_on_create: z.boolean().optional(),
    require_description: z.boolean().optional(),
    min_description_length: z.number().optional(),
    allow_customer_priority_selection: z.boolean().optional(),
    allow_customer_team_selection: z.boolean().optional(),
})

/**
 * GET /api/admin/tenants/[id]/ticket-settings
 * Requires: tenant_settings.tickets permission
 */
export const GET = withPermissionCheck(
  'tenant_settings.tickets',
  withSystemAdminContext(async (request: NextRequest, context, routeParams) => {
    try {
        const tenantId = getRouteId(routeParams)
        const supabase = createSupabaseAdminClient()

        const { data, error } = await supabase.rpc('admin_get_tenant_ticket_settings', {
            p_tenant_id: tenantId
        })

        if (error) {
            console.error('Error fetching ticket settings:', error)
            // Return defaults if function doesn't exist or fails
            if (error.code === '42883') {
                return NextResponse.json({
                    priority_mode: 'auto',
                    require_category_selection: true,
                    show_sla_preview: true,
                    auto_assign_on_create: true
                })
            }
            return NextResponse.json({ error: 'Failed to fetch settings' }, { status: 500 })
        }

        if (!data?.success) {
            return NextResponse.json({ error: data?.error || 'Failed to fetch settings' }, { status: 404 })
        }

        return NextResponse.json(data.data || {
            priority_mode: 'auto',
            require_category_selection: true
        })

    } catch (error) {
        console.error('API Error:', error)
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
    }
}),
{ logAccess: true }
)

/**
 * PUT /api/admin/tenants/[id]/ticket-settings
 * Requires: tenant_settings.tickets permission
 */
export const PUT = withPermissionCheck(
  'tenant_settings.tickets',
  withSystemAdminContext(async (request: NextRequest, context, routeParams) => {
    try {
        const tenantId = getRouteId(routeParams)
        const body = await request.json()
        const validated = ticketSettingsSchema.parse(body)

        const supabase = createSupabaseAdminClient()

        const { data, error } = await supabase.rpc('admin_update_tenant_ticket_settings', {
            p_tenant_id: tenantId,
            p_settings: validated
        })

        if (error) {
            console.error('Error updating ticket settings:', error)
            return NextResponse.json({ error: 'Failed to update settings' }, { status: 500 })
        }

        if (!data?.success) {
            return NextResponse.json({ error: data?.error || 'Failed to update settings' }, { status: 400 })
        }

        return NextResponse.json({ success: true, data: data.data })

    } catch (error) {
        console.error('API Error:', error)
        if (error instanceof z.ZodError) {
            return NextResponse.json({ error: 'Validation failed', details: error.errors }, { status: 400 })
        }
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
    }
}),
{ logAccess: true }
)
