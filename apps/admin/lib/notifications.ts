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
    tenantId: string
    userId: string  // Schema user ID (from tenant's users table)
    type: NotificationType
    title: string
    content: string
    priority?: NotificationPriority
    data?: Record<string, unknown>
}

/**
 * Creates a notification for a specific user using tenant-aware RPC
 * 
 * IMPORTANT: Since tenant schemas aren't exposed to PostgREST, we use RPC for insert.
 * Then we broadcast the event via Supabase Realtime Broadcast for instant client updates.
 * 
 * @example
 * await createNotification({
 *   tenantId: context.tenantId,
 *   userId: schemaUserId,  // The user's ID from the tenant's users table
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

        // Create notification via RPC (works with tenant schemas)
        const { data: notificationId, error } = await supabase.rpc(
            'create_notification_by_schema_user',
            {
                p_tenant_id: params.tenantId,
                p_schema_user_id: params.userId,
                p_type: params.type,
                p_title: params.title,
                p_content: params.content,
                p_priority: params.priority || 'medium',
                p_data: params.data || {}
            }
        )

        if (error) {
            console.error('Error creating notification:', error)
            return null
        }

        // Broadcast the notification event for realtime clients
        // This ensures clients receive instant updates even though RPC bypasses postgres_changes
        if (notificationId) {
            try {
                const notification = {
                    id: notificationId,
                    user_id: params.userId,
                    type: params.type,
                    title: params.title,
                    content: params.content,
                    priority: params.priority || 'medium',
                    data: params.data || {},
                    is_read: false,
                    created_at: new Date().toISOString()
                }

                // Broadcast to the user's personal notification channel
                const channelName = `notifications:${params.userId}`
                const channel = supabase.channel(channelName)
                
                await channel.send({
                    type: 'broadcast',
                    event: 'INSERT',
                    payload: notification
                })
                
                // Clean up the channel after sending
                await supabase.removeChannel(channel)
            } catch (broadcastError) {
                // Don't fail the whole operation if broadcast fails
                console.error('Error broadcasting notification:', broadcastError)
            }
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
 *   tenantId: context.tenantId,
 *   userIds: [schemaUserId1, schemaUserId2],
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
 * Returns schema user IDs from the tenant's users table
 */
export async function getTeamMemberIds(tenantId: string, teamId: string): Promise<string[]> {
    try {
        const supabase = createSupabaseAdminClient()

        const { data: members, error } = await supabase.rpc(
            'get_team_members_for_notification',
            {
                p_tenant_id: tenantId,
                p_team_id: teamId
            }
        )

        if (error) {
            console.error('Error fetching team members:', error)
            return []
        }

        return members?.map((m: { id: string }) => m.id) || []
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
        title: `تذكرة جديدة: ${ticketNumber}`,
        content: `تم إنشاء تذكرة جديدة "${ticketTitle}" وتحتاج إلى متابعة`,
        priority: 'medium' as NotificationPriority
    }),

    ticketAssigned: (ticketNumber: string, ticketTitle: string) => ({
        type: 'ticket_assigned' as NotificationType,
        title: `تم إسناد تذكرة: ${ticketNumber}`,
        content: `تم إسناد تذكرة "${ticketTitle}" إليك`,
        priority: 'high' as NotificationPriority
    }),

    ticketStatusChanged: (ticketNumber: string, oldStatus: string, newStatus: string) => ({
        type: 'ticket_status_changed' as NotificationType,
        title: `تحديث حالة التذكرة: ${ticketNumber}`,
        content: `تم تغيير حالة التذكرة من "${oldStatus}" إلى "${newStatus}"`,
        priority: 'medium' as NotificationPriority
    }),

    messageReceived: (ticketNumber: string, senderName: string) => ({
        type: 'message_received' as NotificationType,
        title: `رسالة جديدة على التذكرة ${ticketNumber}`,
        content: `أرسل ${senderName} رسالة جديدة`,
        priority: 'medium' as NotificationPriority
    }),

    priorityChanged: (ticketNumber: string, newPriority: string) => ({
        type: 'priority_changed' as NotificationType,
        title: `تغيير الأولوية: ${ticketNumber}`,
        content: `تم تغيير أولوية التذكرة إلى ${newPriority}`,
        priority: newPriority.toLowerCase() as NotificationPriority
    }),

    slaBreach: (ticketNumber: string, hoursOverdue: number) => ({
        type: 'sla_breach' as NotificationType,
        title: `تجاوز SLA: ${ticketNumber}`,
        content: `التذكرة متأخرة ${hoursOverdue} ساعة`,
        priority: 'urgent' as NotificationPriority
    }),

    slaWarning: (ticketNumber: string, minutesRemaining: number) => ({
        type: 'sla_warning' as NotificationType,
        title: `تحذير SLA: ${ticketNumber}`,
        content: `موعد SLA ينتهي خلال ${minutesRemaining} دقيقة`,
        priority: 'high' as NotificationPriority
    }),

    // New templates for additional notification scenarios

    teamChanged: (ticketNumber: string, ticketTitle: string) => ({
        type: 'team_assignment' as NotificationType,
        title: `تذكرة جديدة للفريق: ${ticketNumber}`,
        content: `تم إسناد تذكرة "${ticketTitle}" إلى فريقك`,
        priority: 'medium' as NotificationPriority
    }),

    categoryChanged: (ticketNumber: string, newCategory: string) => ({
        type: 'ticket_updated' as NotificationType,
        title: `تغيير التصنيف: ${ticketNumber}`,
        content: `تم تغيير تصنيف التذكرة إلى "${newCategory}"`,
        priority: 'low' as NotificationPriority
    }),

    ticketUnassigned: (ticketNumber: string, ticketTitle: string) => ({
        type: 'ticket_updated' as NotificationType,
        title: `تم إلغاء إسناد التذكرة: ${ticketNumber}`,
        content: `لم تعد مسؤولاً عن تذكرة "${ticketTitle}"`,
        priority: 'medium' as NotificationPriority
    }),

    escalationNotice: (ticketNumber: string) => ({
        type: 'ticket_updated' as NotificationType,
        title: `تصعيد التذكرة: ${ticketNumber}`,
        content: `تم تصعيد تذكرتك للحصول على معالجة أسرع`,
        priority: 'medium' as NotificationPriority
    })
}

/**
 * Example Usage in API Routes:
 * 
 * // Ticket Creation
 * import { createBatchNotifications, getTeamMemberIds, NotificationTemplates } from '@/lib/notifications'
 * 
 * const teamMemberIds = await getTeamMemberIds(context.tenantId, ticket.team_id)
 * await createBatchNotifications({
 *   tenantId: context.tenantId,
 *   userIds: teamMemberIds,
 *   ...NotificationTemplates.ticketCreated(ticket.ticket_number, ticket.subject),
 *   data: { ticket_id: ticket.id }
 * })
 * 
 * // Ticket Assignment
 * await createNotification({
 *   tenantId: context.tenantId,
 *   userId: assigneeSchemaUserId,
 *   ...NotificationTemplates.ticketAssigned(ticket.ticket_number, ticket.subject),
 *   data: { ticket_id: ticket.id }
 * })
 */
