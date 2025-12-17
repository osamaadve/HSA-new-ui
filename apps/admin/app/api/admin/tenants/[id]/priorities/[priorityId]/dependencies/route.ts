import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseAdminClient } from '@/lib/supabase'
import { withSystemAdminContext } from '@/lib/api/with-schema-context'

export const GET = withSystemAdminContext(async (request: NextRequest, context, { params }) => {
    try {
        const tenantId = params.id
        const priorityId = params.priorityId
        const supabase = createSupabaseAdminClient()

        console.log('Fetching dependencies for priority:', { tenantId, priorityId })

        // 1. Get Priority Details
        const { data: priority, error: pError } = await supabase
            .from(`tenant_${tenantId}.ticket_priorities`)
            .select('name')
            .eq('id', priorityId)
            .single()

        if (pError || !priority) {
            return NextResponse.json({ error: 'Priority not found' }, { status: 404 })
        }

        // 2. Count Categories using this priority
        const { data: categories, error: cError } = await supabase
            .from(`tenant_${tenantId}.ticket_categories`)
            .select('id, name, parent_id')
            .eq('default_priority_id', priorityId)

        if (cError) {
            return NextResponse.json({ error: 'Failed to fetch category dependencies' }, { status: 500 })
        }

        // 3. Count Active Tickets using this priority
        // Using count header
        const { count: ticketCount, error: tError } = await supabase
            .from(`tenant_${tenantId}.tickets`)
            .select('*', { count: 'exact', head: true })
            .eq('priority_id', priorityId)
            .in('status', ['open', 'in_progress', 'pending', 'new']) // Assuming standard statuses

        if (tError) {
            console.error('Failed to count tickets:', tError)
            // Non-blocking, return 0 if fails or table missing
        }

        const response = {
            priority_id: priorityId,
            priority_name: priority.name,
            category_count: categories.length,
            categories: categories.map(c => ({
                id: c.id,
                name: c.name,
                parent_id: c.parent_id
            })),
            active_ticket_count: ticketCount || 0
        }

        return NextResponse.json(response)

    } catch (error) {
        console.error('API Error:', error)
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
    }
})
