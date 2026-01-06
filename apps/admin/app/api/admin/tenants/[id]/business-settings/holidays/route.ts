import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseAdminClient } from '@/lib/supabase'
import { withSystemAdminContext } from '@/lib/api/with-schema-context'
import { z } from 'zod'

const addHolidaySchema = z.object({
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Format must be YYYY-MM-DD'),
    name: z.string().min(1, 'Name is required')
})

export const POST = withSystemAdminContext(async (request: NextRequest, context, { params }) => {
    try {
        const tenantId = params.id
        const body = await request.json()
        const { date, name } = addHolidaySchema.parse(body)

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

        // 2. Check duplicates
        if (current.holiday_dates && current.holiday_dates.includes(date)) {
            return NextResponse.json({ error: 'Holiday already exists for this date' }, { status: 400 })
        }

        // 3. Append
        const newDates = [...(current.holiday_dates || []), date]
        const newNames = [...(current.holiday_names || []), name]

        // 4. Update
        const { error: updateError } = await supabase
            .from(table)
            .update({
                holiday_dates: newDates,
                holiday_names: newNames
            })
            .eq('id', current.id)

        if (updateError) {
            return NextResponse.json({ error: 'Failed to add holiday' }, { status: 500 })
        }

        return NextResponse.json({ success: true, date, name })

    } catch (error) {
        console.error('API Error:', error)
        if (error instanceof z.ZodError) {
            return NextResponse.json({ error: 'Validation failed', details: error.errors }, { status: 400 })
        }
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
    }
})
