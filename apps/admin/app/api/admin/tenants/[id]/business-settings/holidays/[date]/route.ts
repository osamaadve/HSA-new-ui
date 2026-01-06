import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseAdminClient } from '@/lib/supabase'
import { withSystemAdminContext } from '@/lib/api/with-schema-context'

export const DELETE = withSystemAdminContext(async (request: NextRequest, context, { params }) => {
    try {
        const tenantId = params.id
        const dateToDelete = params.date // From route params

        if (!dateToDelete) {
            return NextResponse.json({ error: 'Date is required' }, { status: 400 })
        }

        const supabase = createSupabaseAdminClient()
        const table = `tenant_${tenantId}.business_settings`

        // 1. Fetch current arrays
        const { data: current, error: fetchError } = await supabase
            .from(table)
            .select('id, holiday_dates, holiday_names')
            .single()

        if (fetchError || !current) {
            return NextResponse.json({ error: 'Settings not found' }, { status: 404 })
        }

        // 2. Find index
        const index = current.holiday_dates ? current.holiday_dates.indexOf(dateToDelete) : -1

        if (index === -1) {
            return NextResponse.json({ error: 'Holiday not found' }, { status: 404 })
        }

        // 3. Remove
        const newDates = [...current.holiday_dates]
        const newNames = [...current.holiday_names]

        newDates.splice(index, 1)
        newNames.splice(index, 1)

        // 4. Update
        const { error: updateError } = await supabase
            .from(table)
            .update({
                holiday_dates: newDates,
                holiday_names: newNames
            })
            .eq('id', current.id)

        if (updateError) {
            return NextResponse.json({ error: 'Failed to remove holiday' }, { status: 500 })
        }

        return NextResponse.json({ success: true })

    } catch (error) {
        console.error('API Error:', error)
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
    }
})
