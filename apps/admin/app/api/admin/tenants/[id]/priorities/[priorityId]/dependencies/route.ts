import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseAdminClient } from '@/lib/supabase'
import { withSystemAdminContext, getRouteId, RouteParams } from '@/lib/api/with-schema-context'

/**
 * GET /api/admin/tenants/[id]/priorities/[priorityId]/dependencies
 * Get categories and tickets using this priority
 */
export const GET = withSystemAdminContext(async (request: NextRequest, context, routeParams) => {
    try {
        const tenantId = getRouteId(routeParams)
        const priorityId = (routeParams as RouteParams)?.params?.priorityId
        const supabase = createSupabaseAdminClient()

        const { data, error } = await supabase.rpc('admin_get_priority_dependencies', {
            p_tenant_id: tenantId,
            p_priority_id: priorityId
        })

        if (error) {
            console.error('Error fetching priority dependencies:', error)
            // Return empty if function doesn't exist
            if (error.code === '42883') {
                return NextResponse.json({
                    priority_id: priorityId,
                    priority_name: 'Unknown',
                    category_count: 0,
                    categories: [],
                    active_ticket_count: 0
                })
            }
            return NextResponse.json({ error: 'Failed to fetch dependencies' }, { status: 500 })
        }

        if (!data?.success) {
            return NextResponse.json({ error: data?.error || 'Priority not found' }, { status: 404 })
        }

        return NextResponse.json({
            priority_id: data.priority_id,
            priority_name: data.priority_name,
            category_count: data.category_count,
            categories: data.categories,
            active_ticket_count: data.active_ticket_count
        })

    } catch (error) {
        console.error('API Error:', error)
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
    }
})
