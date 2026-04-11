import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseAdminClient } from '@/lib/supabase'
import { withSystemAdminContext, RouteParams } from '@/lib/api/with-schema-context'

// Enhanced holiday interface
interface Holiday {
    date: string
    name: string
}

export const DELETE = withSystemAdminContext(async (request: NextRequest, context, routeParams) => {
    try {
        const params = (routeParams as RouteParams)?.params as { id?: string; date?: string } | undefined
        const tenantId = params?.id
        const dateToDelete = params?.date // From route params

        if (!dateToDelete) {
            return NextResponse.json({ error: 'Date is required' }, { status: 400 })
        }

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

        // Find holiday to delete
        const holidayIndex = currentHolidays.findIndex((h: Holiday) => h.date === dateToDelete)

        if (holidayIndex === -1) {
            return NextResponse.json({ error: 'Holiday not found' }, { status: 404 })
        }

        // Remove holiday
        const newHolidays = currentHolidays.filter((h: Holiday) => h.date !== dateToDelete)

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
            console.error('Failed to remove holiday:', updateError)
            return NextResponse.json({ error: 'Failed to remove holiday' }, { status: 500 })
        }

        return NextResponse.json({ 
            success: true,
            deletedDate: dateToDelete,
            remainingHolidays: newHolidays.length
        })

    } catch (error) {
        console.error('API Error:', error)
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
    }
})
