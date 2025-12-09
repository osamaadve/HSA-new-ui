/**
 * Notification Helper Utilities
 * 
 * This file provides helper functions for creating and managing notifications
 * throughout the application. Use these when ticket events occur.
 */

import { createSupabaseAdminClient } from '@/lib/supabase'

export type NotificationType =
    | 'ticket_created'
    | 'ticket_assigned'
    | 'ticket_updated'
    | 'ticket_status_changed'
    | 'message_received'
    | 'sla_breach'
    | 'sla_warning'
    | 'team_assignment'
    | 'priority_changed'
    | 'system'

export type NotificationPriority = 'low' | 'medium' | 'high' | 'urgent'

export interface CreateNotificationParams {
    userId: string
    type: NotificationType
    title: string
    content: string
    priority?: NotificationPriority
    data?: Record<string, any>
}

/**
 * Creates a notification for a specific user
 * 
 * @example
 * await createNotification({
 *   userId: 'user-uuid',
 *   type: 'ticket_assigned',
 *   title: 'New Ticket Assigned',
 *   content: 'Ticket #123 has been assigned to you',
 *   priority: 'high',
 *   data: { ticket_id: 'ticket-uuid', ticket_number: '123' }
 * })
 */
export async function createNotification(params: CreateNotificationParams): Promise<string | null> {
    try {
        const supabase = createSupabaseAdminClient()

        const { data: notificationId, error } = await supabase
            .schema('template')
            .rpc('create_notification', {
                p_user_id: params.userId,
                p_type: params.type,
                p_title: params.title,
                p_content: params.content,
                p_priority: params.priority || 'medium',
                p_data: params.data || {}
            })

        if (error) {
            console.error('Error creating notification:', error)
            return null
        }

        return notificationId
    } catch (error) {
        console.error('Unexpected error creating notification:', error)
        return null
    }
}

/**
 * Creates notifications for multiple users (batch operation)
 * 
 * @example
 * await createBatchNotifications({
 *   userIds: ['user1-uuid', 'user2-uuid'],
 *   type: 'ticket_created',
 *   title: 'New Ticket',
 *   content: 'A new ticket has been created',
 *   data: { ticket_id: 'ticket-uuid' }
 * })
 */
export async function createBatchNotifications(
    params: Omit<CreateNotificationParams, 'userId'> & { userIds: string[] }
): Promise<number> {
    try {
        const promises = params.userIds.map(userId =>
            createNotification({
                ...params,
                userId
            })
        )

        const results = await Promise.allSettled(promises)
        const successCount = results.filter(r => r.status === 'fulfilled' && r.value !== null).length

        return successCount
    } catch (error) {
        console.error('Unexpected error creating batch notifications:', error)
        return 0
    }
}

/**
 * Get team members for a ticket (for sending notifications)
 */
export async function getTeamMemberIds(teamId: string): Promise<string[]> {
    try {
        const supabase = createSupabaseAdminClient()

        const { data: members, error } = await supabase
            .schema('template')
            .from('users')
            .select('id')
            .eq('team_id', teamId)
            .eq('is_active', true)
            .in('role', ['support_agent', 'support_manager'])

        if (error) {
            console.error('Error fetching team members:', error)
            return []
        }

        return members?.map(m => m.id) || []
    } catch (error) {
        console.error('Unexpected error fetching team members:', error)
        return []
    }
}

/**
 * Notification templates for different event types
 */
export const NotificationTemplates = {
    ticketCreated: (ticketNumber: string, ticketTitle: string) => ({
        type: 'ticket_created' as NotificationType,
        title: `New Ticket: ${ticketNumber}`,
        content: `A new ticket "${ticketTitle}" has been created and needs attention`,
        priority: 'medium' as NotificationPriority
    }),

    ticketAssigned: (ticketNumber: string, ticketTitle: string) => ({
        type: 'ticket_assigned' as NotificationType,
        title: `Ticket Assigned: ${ticketNumber}`,
        content: `You have been assigned to ticket "${ticketTitle}"`,
        priority: 'high' as NotificationPriority
    }),

    ticketStatusChanged: (ticketNumber: string, oldStatus: string, newStatus: string) => ({
        type: 'ticket_status_changed' as NotificationType,
        title: `Ticket Status Updated: ${ticketNumber}`,
        content: `Ticket status changed from "${oldStatus}" to "${newStatus}"`,
        priority: 'medium' as NotificationPriority
    }),

    messageReceived: (ticketNumber: string, senderName: string) => ({
        type: 'message_received' as NotificationType,
        title: `New Message on Ticket ${ticketNumber}`,
        content: `${senderName} sent a new message`,
        priority: 'medium' as NotificationPriority
    }),

    priorityChanged: (ticketNumber: string, newPriority: string) => ({
        type: 'priority_changed' as NotificationType,
        title: `Priority Changed: ${ticketNumber}`,
        content: `Ticket priority has been changed to ${newPriority}`,
        priority: newPriority.toLowerCase() as NotificationPriority
    }),

    slaBreach: (ticketNumber: string, hoursOverdue: number) => ({
        type: 'sla_breach' as NotificationType,
        title: `SLA Breach Alert: ${ticketNumber}`,
        content: `Ticket is ${hoursOverdue} hours overdue`,
        priority: 'urgent' as NotificationPriority
    }),

    slaWarning: (ticketNumber: string, minutesRemaining: number) => ({
        type: 'sla_warning' as NotificationType,
        title: `SLA Warning: ${ticketNumber}`,
        content: `Ticket SLA deadline in ${minutesRemaining} minutes`,
        priority: 'high' as NotificationPriority
    })
}

/**
 * Example Usage in API Routes:
 * 
 * // Ticket Creation
 * import { createBatchNotifications, getTeamMemberIds, NotificationTemplates } from '@/lib/notifications'
 * 
 * const teamMemberIds = await getTeamMemberIds(ticket.team_id)
 * await createBatchNotifications({
 *   userIds: teamMemberIds,
 *   ...NotificationTemplates.ticketCreated(ticket.ticket_number, ticket.subject),
 *   data: { ticket_id: ticket.id }
 * })
 * 
 * // Ticket Assignment
 * await createNotification({
 *   userId: assigneeId,
 *   ...NotificationTemplates.ticketAssigned(ticket.ticket_number, ticket.subject),
 *   data: { ticket_id: ticket.id }
 * })
 */
