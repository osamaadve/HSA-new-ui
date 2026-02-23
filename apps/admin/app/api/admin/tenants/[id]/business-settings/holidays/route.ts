import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseAdminClient } from '@/lib/supabase'
import { withSystemAdminContext, getRouteId } from '@/lib/api/with-schema-context'
import { z } from 'zod'

// Enhanced holiday interface
interface Holiday {
    date: string
    name: string
}

const addHolidaySchema = z.object({
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Format must be YYYY-MM-DD'),
    name: z.string().min(1, 'Name is required')
})

export const POST = withSystemAdminContext(async (request: NextRequest, context, routeParams) => {
    try {
        const tenantId = getRouteId(routeParams)
        const body = await request.json()
        const { date, name } = addHolidaySchema.parse(body)

        const supabase = createSupabaseAdminClient()

        // Use the admin RPC to get current settings (includes enhanced holidays)
        const { data: settingsData, error: fetchError } = await supabase.rpc(
            'admin_get_tenant_business_settings',
            { p_tenant_id: tenantId }
        )

        if (fetchError || !settingsData?.success) {
            return NextResponse.json({ error: 'Settings not found' }, { status: 404 })
        }

        const currentSettings = settingsData.data
        const currentHolidays: Holiday[] = currentSettings?.holidays || []

        // Check for duplicates
        if (currentHolidays.some((h: Holiday) => h.date === date)) {
            return NextResponse.json({ error: 'Holiday already exists for this date' }, { status: 400 })
        }

        // Add new holiday
        const newHolidays = [...currentHolidays, { date, name }]

        // Update using the admin RPC
        const { error: updateError } = await supabase.rpc(
            'admin_update_tenant_business_settings',
            {
                p_tenant_id: tenantId,
                p_settings: {
                    holidays: newHolidays
                }
            }
        )

        if (updateError) {
            console.error('Failed to add holiday:', updateError)
            return NextResponse.json({ error: 'Failed to add holiday' }, { status: 500 })
        }

        return NextResponse.json({ 
            success: true, 
            holiday: { date, name },
            holidays: newHolidays
        })

    } catch (error) {
        console.error('API Error:', error)
        if (error instanceof z.ZodError) {
            return NextResponse.json({ error: 'Validation failed', details: error.errors }, { status: 400 })
        }
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
    }
})
