import { NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase'
import { withManagerContext } from '@/lib/api/with-schema-context'

interface RouteParams {
    params: { id: string }
}

/**
 * POST /api/manager/pending-status-notifications/[id]/review
 * Manager action to reject or reassign a pending ticket
 * Body: { action: 'reject' | 'reassign', notes?: string, new_assignee_id?: string }
 */
export const POST = withManagerContext(async (request, context, { params }: RouteParams) => {
    try {
        const supabase = await createSupabaseServerClient()
        const notificationId = params.id

        if (!context.tenantId) {
            return NextResponse.json(
                { error: 'Tenant context required' },
                { status: 400 }
            )
        }

        const body = await request.json()
        const { action, notes, new_assignee_id } = body

        // Validate action
        if (!action || !['reject', 'reassign'].includes(action)) {
            return NextResponse.json(
                { error: 'Invalid action. Use "reject" or "reassign"' },
                { status: 400 }
            )
        }

        // For reassign, new_assignee_id is required
        if (action === 'reassign' && !new_assignee_id) {
            return NextResponse.json(
                { error: 'New assignee ID required for reassignment' },
                { status: 400 }
            )
        }

        // Call RPC to review the pending status
        const { data, error } = await supabase.rpc('review_pending_status', {
            p_tenant_id: context.tenantId,
            p_notification_id: notificationId,
            p_action: action,
            p_notes: notes || null,
            p_new_assignee_id: new_assignee_id || null
        })

        if (error) {
            console.error('Error reviewing pending status:', error)
            return NextResponse.json(
                { error: error.message },
                { status: 500 }
            )
        }

        return NextResponse.json({
            success: true,
            result: data
        })
    } catch (error: any) {
        console.error('Error in review pending status API:', error)
        return NextResponse.json(
            { error: error.message || 'Internal server error' },
            { status: 500 }
        )
    }
})
