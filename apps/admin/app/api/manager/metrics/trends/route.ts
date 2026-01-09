
import { NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase'
import { subDays, format, startOfDay, endOfDay } from 'date-fns'

export async function GET() {
    try {
        const supabase = await createSupabaseServerClient()

        // Get last 7 days range
        const endDate = new Date()
        const startDate = subDays(endDate, 7)

        // Fetch tickets created in last 7 days
        const { data: tickets, error } = await supabase
            .from('tickets')
            .select('created_at, status, resolved_at')
            .gte('created_at', startDate.toISOString())

        if (error) throw error

        // Process data into daily buckets
        const dailyData = []
        for (let i = 6; i >= 0; i--) {
            const date = subDays(new Date(), i)
            const dateKey = format(date, 'yyyy-MM-dd')
            const displayDate = format(date, 'MM/dd') // Short format for chart

            const dayStart = startOfDay(date).getTime()
            const dayEnd = endOfDay(date).getTime()

            const dayTickets = tickets?.filter(t => {
                const tDate = new Date(t.created_at).getTime()
                return tDate >= dayStart && tDate <= dayEnd
            }) || []

            const created = dayTickets.length
            const resolved = tickets?.filter(t => {
                if (!t.resolved_at) return false
                const rDate = new Date(t.resolved_at).getTime()
                return rDate >= dayStart && rDate <= dayEnd
            }).length || 0

            // Open count is cumulative (mocked slightly for trend relative to day)
            // In real app, we'd query historical snapshots or calculate running total
            const open = dayTickets.filter(t => t.status === 'open' || t.status === 'in_progress').length

            dailyData.push({
                date: displayDate,
                created,
                resolved,
                open
            })
        }

        return NextResponse.json({
            success: true,
            data: dailyData
        })

    } catch (error: any) {
        console.error('Error fetching trends:', error)
        return NextResponse.json(
            { error: 'Failed to fetch trends' },
            { status: 500 }
        )
    }
}
