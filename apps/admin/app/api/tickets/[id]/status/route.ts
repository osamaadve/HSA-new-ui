import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase'
import { withAuthenticatedContext, getRouteId } from '@/lib/api/with-schema-context'
import { createNotification, NotificationTemplates } from '@/lib/notifications'

// =====================================================
// POST /api/tickets/[id]/status
// =====================================================
// Transition ticket status with validation

export const POST = withAuthenticatedContext(async (request, context, params) => {
    try {
        const supabase = await createSupabaseServerClient()
        const ticketId = getRouteId(params)
        const body = await request.json()

        const {
            new_status,
            reason,
            solution_summary,
            client_evaluation,
            client_evaluation_notes,
            client_evaluation_rating
        } = body

        // Validate required fields
        if (!new_status) {
            return NextResponse.json(
                { error: 'new_status is required' },
                { status: 400 }
            )
        }

        // Validate status value
        const validStatuses = ['open', 'in_progress', 'pending', 'solved', 'resolved', 'closed']
        if (!validStatuses.includes(new_status)) {
            return NextResponse.json(
                { error: `Invalid status. Must be one of: ${validStatuses.join(', ')}` },
                { status: 400 }
            )
        }

        // Get current ticket for notification context
        const { data: currentTicket, error: fetchError } = await supabase.rpc('get_ticket', {
            p_tenant_id: context.tenantId,
            p_ticket_id: ticketId,
            p_user_id: context.userId,
            p_user_role: context.userRole
        })

        if (fetchError || !currentTicket) {
            return NextResponse.json(
                { error: 'Ticket not found or access denied' },
                { status: 404 }
            )
        }

        // Call RPC function to transition status
        const { data, error } = await supabase.rpc('transition_ticket_status', {
            p_tenant_id: context.tenantId,
            p_ticket_id: ticketId,
            p_new_status: new_status,
            p_reason: reason || null,
            p_solution_summary: solution_summary || null,
            p_client_evaluation: client_evaluation || null,
            p_client_evaluation_notes: client_evaluation_notes || null,
            p_client_evaluation_rating: client_evaluation_rating || null
        })

        if (error) {
            console.error('Status transition error:', error)
            return NextResponse.json(
                { error: error.message || 'Failed to update ticket status' },
                { status: 400 }
            )
        }

        // ===================================
        // NOTIFICATIONS: Send based on transition type
        // ===================================

        try {
            const oldStatus = data.old_status
            const ticketNumber = currentTicket.ticket_number || 'N/A'

            // Agent marks as solved → Notify client
            if (new_status === 'solved' || new_status === 'resolved') {
                if (currentTicket.requester?.id) {
                    await createNotification({
                        tenantId: context.tenantId,
                        userId: currentTicket.requester.id,
                        type: 'ticket_status_changed',
                        title: `تم حل تذكرتك #${ticketNumber}`,
                        content: `تم حل تذكرتك بعنوان "${currentTicket.subject}". يرجى تقييم الحل للتأكد من حل المشكلة بشكل كامل.`,
                        priority: 'medium',
                        data: {
                            ticket_id: ticketId,
                            ticket_number: ticketNumber,
                            old_status: oldStatus,
                            new_status: new_status,
                            solution_summary: solution_summary,
                            requires_evaluation: true
                        }
                    })
                }
            }

            // Client accepts solution → Notify agent and team
            if (client_evaluation === 'accepted') {
                // Notify assignee
                if (currentTicket.assignee?.id && currentTicket.assignee.id !== context.userId) {
                    await createNotification({
                        tenantId: context.tenantId,
                        userId: currentTicket.assignee.id,
                        type: 'ticket_status_changed',
                        title: `قَيَّم العميل حلك بإيجابية ✓`,
                        content: `العميل ${currentTicket.requester?.full_name || 'العميل'} قَيَّم حل التذكرة #${ticketNumber} بإيجابية وتم إغلاق التذكرة.`,
                        priority: 'low',
                        data: {
                            ticket_id: ticketId,
                            ticket_number: ticketNumber,
                            rating: client_evaluation_rating
                        }
                    })
                }
            }

            // Client rejects solution → Notify agent with high priority
            if (client_evaluation === 'rejected') {
                if (currentTicket.assignee?.id) {
                    await createNotification({
                        tenantId: context.tenantId,
                        userId: currentTicket.assignee.id,
                        type: 'ticket_status_changed',
                        title: `⚠️ رفض العميل حل التذكرة #${ticketNumber}`,
                        content: `العميل ${currentTicket.requester?.full_name || 'العميل'} رفض الحل المقدم. السبب: ${client_evaluation_notes || 'لم يذكر'}`,
                        priority: 'high',
                        data: {
                            ticket_id: ticketId,
                            ticket_number: ticketNumber,
                            rejection_reason: client_evaluation_notes
                        }
                    })
                }
            }

            // Ticket reopened → Notify assignee or team
            if (oldStatus === 'closed' && new_status === 'open') {
                if (currentTicket.assignee?.id) {
                    await createNotification({
                        tenantId: context.tenantId,
                        userId: currentTicket.assignee.id,
                        type: 'ticket_status_changed',
                        title: `تم إعادة فتح التذكرة #${ticketNumber}`,
                        content: `تم إعادة فتح التذكرة "${currentTicket.subject}". السبب: ${reason || 'لم يذكر'}`,
                        priority: 'medium',
                        data: {
                            ticket_id: ticketId,
                            ticket_number: ticketNumber,
                            reopen_reason: reason
                        }
                    })
                }
            }

        } catch (notificationError) {
            console.warn('Failed to send status change notifications:', notificationError)
            // Don't fail the request if notifications fail
        }

        return NextResponse.json({ data })

    } catch (error) {
        console.error('API Error:', error)
        return NextResponse.json(
            { error: 'Internal server error' },
            { status: 500 }
        )
    }
})
