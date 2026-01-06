import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseAdminClient } from '@/lib/supabase'
import { withSystemAdminContext } from '@/lib/api/with-schema-context'
import { z } from 'zod'

// Schema for working hours per day
const workingDaySchema = z.object({
    enabled: z.boolean(),
    start: z.string().regex(/^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/, 'Format must be HH:MM'),
    end: z.string().regex(/^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/, 'Format must be HH:MM'),
})

// Schema for updating business settings (NO escalation fields - those are in escalation-settings)
const businessSettingsSchema = z.object({
    // Working hours configuration
    working_days: z.array(z.number().min(0).max(6)).optional(),
    working_hours_start: z.string().regex(/^\d{2}:\d{2}$/, 'Format must be HH:MM').optional(),
    working_hours_end: z.string().regex(/^\d{2}:\d{2}$/, 'Format must be HH:MM').optional(),
    working_hours: z.record(workingDaySchema).optional(),
    // Timezone
    timezone: z.string().optional(),
    // Holidays
    holidays: z.array(z.object({
        date: z.string(),
        name: z.string()
    })).optional(),
    holiday_dates: z.array(z.string()).optional(),
})

/**
 * GET /api/admin/tenants/[id]/business-settings
 * Get business settings for a tenant
 */
export const GET = withSystemAdminContext(async (request: NextRequest, context, { params }) => {
    try {
        const tenantId = params.id
        const supabase = createSupabaseAdminClient()

        const { data, error } = await supabase.rpc('admin_get_tenant_business_settings', {
            p_tenant_id: tenantId
        })

        if (error) {
            console.error('Error fetching business settings:', error)
            // Return defaults if function doesn't exist
            if (error.code === '42883') {
                return NextResponse.json({
                    working_days: [0, 1, 2, 3, 4],
                    working_hours_start: '08:00',
                    working_hours_end: '17:00',
                    timezone: 'Asia/Riyadh'
                })
            }
            return NextResponse.json({ error: 'Failed to fetch settings' }, { status: 500 })
        }

        if (!data?.success) {
            return NextResponse.json({ error: data?.error || 'Failed to fetch settings' }, { status: 404 })
        }

        return NextResponse.json(data.data || {
            working_days: [0, 1, 2, 3, 4],
            working_hours_start: '08:00',
            working_hours_end: '17:00',
            timezone: 'Asia/Riyadh'
        })

    } catch (error) {
        console.error('API Error:', error)
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
    }
})

/**
 * PUT /api/admin/tenants/[id]/business-settings
 * Update business settings
 */
export const PUT = withSystemAdminContext(async (request: NextRequest, context, { params }) => {
    try {
        const tenantId = params.id
        const body = await request.json()
        const validated = businessSettingsSchema.parse(body)

        const supabase = createSupabaseAdminClient()

        const { data, error } = await supabase.rpc('admin_update_tenant_business_settings', {
            p_tenant_id: tenantId,
            p_settings: validated
        })

        if (error) {
            console.error('Error updating business settings:', error)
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
})
