import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

interface NotificationRequest {
  type: 'ticket_created' | 'ticket_assigned' | 'ticket_updated' | 'sla_breach' | 'sla_warning' | 'message_received' | 
        'ticket_escalated' | 'escalation_received' | 'manager_review_requested' | 'escalation_cancelled' | 'custom'
  recipients?: string[] // User IDs
  ticket_id?: string
  message_id?: string
  subject?: string
  content?: string
  channels?: ('email' | 'push' | 'sms' | 'in_app')[]
  priority?: 'low' | 'medium' | 'high' | 'urgent'
  data?: Record<string, any>
  tickets?: any[] // For batch notifications like SLA breaches
  // Escalation-specific fields
  source_team_id?: string
  target_team_id?: string
  source_manager_id?: string
  target_manager_id?: string
  escalated_by?: string
  reason?: string
}

interface NotificationTemplate {
  subject: string
  email_content: string
  push_content: string
  sms_content?: string
  in_app_content: string
}

serve(async (req) => {
  // Handle CORS preflight requests
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const {
      type,
      recipients = [],
      ticket_id,
      message_id,
      subject,
      content,
      channels = ['email', 'in_app'],
      priority = 'medium',
      data = {},
      tickets = []
    }: NotificationRequest = await req.json()

    if (!type) {
      return new Response(
        JSON.stringify({ error: 'Notification type is required' }),
        { 
          status: 400, 
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        }
      )
    }

    // Create Supabase admin client
    const supabaseAdmin = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
      {
        auth: {
          autoRefreshToken: false,
          persistSession: false
        }
      }
    )

    let notificationData: any = {}
    let targetRecipients = recipients

    // Get context data based on notification type
    switch (type) {
      case 'ticket_created':
      case 'ticket_assigned':
      case 'ticket_updated':
        if (ticket_id) {
          const { data: ticket, error: ticketError } = await supabaseAdmin
            .from('tickets')
            .select(`
              id, title, description, status, ticket_number,
              priority:ticket_priorities(name, level),
              category:ticket_categories(name),
              assignee:users!tickets_assignee_id_fkey(id, name, email, settings),
              customer:users!tickets_customer_id_fkey(id, name, email, settings),
              team:teams(id, name)
            `)
            .eq('id', ticket_id)
            .single()

          if (!ticketError && ticket) {
            notificationData = { ticket }
            
            // Determine recipients based on notification type
            if (type === 'ticket_created' && !recipients.length) {
              // Notify team members and managers
              const { data: teamMembers } = await supabaseAdmin
                .from('users')
                .select('id, email, settings')
                .eq('team_id', ticket.team?.id)
                .eq('status', 'active')
                .in('role', ['support_agent', 'support_manager'])

              targetRecipients = teamMembers?.map(member => member.id) || []
            } else if (type === 'ticket_assigned' && ticket.assignee && !recipients.length) {
              targetRecipients = [ticket.assignee.id]
            } else if (type === 'ticket_updated' && !recipients.length) {
              const recipientIds = new Set<string>()
              if (ticket.assignee) recipientIds.add(ticket.assignee.id)
              if (ticket.customer) recipientIds.add(ticket.customer.id)
              targetRecipients = Array.from(recipientIds)
            }
          }
        }
        break

      case 'message_received':
        if (message_id) {
          const { data: message, error: messageError } = await supabaseAdmin
            .from('ticket_messages')
            .select(`
              id, message, message_type, is_internal, created_at,
              user:users(id, name, email, role),
              ticket:tickets(
                id, title, ticket_number,
                assignee:users!tickets_assignee_id_fkey(id, name, email, settings),
                customer:users!tickets_customer_id_fkey(id, name, email, settings)
              )
            `)
            .eq('id', message_id)
            .single()

          if (!messageError && message) {
            notificationData = { message }
            
            if (!recipients.length) {
              const recipientIds = new Set<string>()
              
              // Don't notify the sender
              if (message.ticket?.assignee && message.ticket.assignee.id !== message.user.id) {
                recipientIds.add(message.ticket.assignee.id)
              }
              if (message.ticket?.customer && message.ticket.customer.id !== message.user.id) {
                recipientIds.add(message.ticket.customer.id)
              }
              
              // Don't send internal messages to customers
              if (message.is_internal && message.ticket?.customer) {
                recipientIds.delete(message.ticket.customer.id)
              }
              
              targetRecipients = Array.from(recipientIds)
            }
          }
        }
        break

      case 'sla_breach':
      case 'sla_warning':
        notificationData = { tickets }
        
        if (!recipients.length) {
          // Notify affected agents and their team managers (not all managers globally)
          const affectedUserIds = new Set<string>()
          const processedTeams = new Set<string>()
          
          for (const ticket of tickets) {
            if (ticket.assignee_email) {
              // Get user ID from email
              const { data: user } = await supabaseAdmin
                .from('users')
                .select('id')
                .eq('email', ticket.assignee_email)
                .single()
              
              if (user) affectedUserIds.add(user.id)
            }
            
            // Get team manager for each ticket's team (scope to team manager only)
            if (ticket.team_id && !processedTeams.has(ticket.team_id)) {
              processedTeams.add(ticket.team_id)
              const { data: team } = await supabaseAdmin
                .from('teams')
                .select('manager_id')
                .eq('id', ticket.team_id)
                .single()
              
              if (team?.manager_id) {
                affectedUserIds.add(team.manager_id)
              }
            }
          }
          
          // Fallback: if no team managers found, notify all managers
          if (processedTeams.size === 0) {
            const { data: managers } = await supabaseAdmin
              .from('users')
              .select('id')
              .eq('role', 'support_manager')
              .eq('status', 'active')
            
            if (managers) {
              managers.forEach(manager => affectedUserIds.add(manager.id))
            }
          }
          
          targetRecipients = Array.from(affectedUserIds)
        }
        break

      // Escalation notification types (Task 4.3)
      case 'ticket_escalated':
        // Notify source team manager that ticket left their team
        notificationData = { ...data }
        if (!recipients.length && data.source_manager_id) {
          targetRecipients = [data.source_manager_id]
        }
        break

      case 'escalation_received':
        // Notify target team manager and optionally all agents
        notificationData = { ...data }
        if (!recipients.length) {
          const recipientSet = new Set<string>()
          
          // Always notify target manager
          if (data.target_manager_id) {
            recipientSet.add(data.target_manager_id)
          }
          
          // Check if team wants to notify all agents on incoming escalation
          if (data.notify_agents && data.target_team_id) {
            const { data: agents } = await supabaseAdmin
              .from('users')
              .select('id')
              .eq('team_id', data.target_team_id)
              .eq('role', 'support_agent')
              .eq('is_active', true)
            
            agents?.forEach(agent => recipientSet.add(agent.id))
          }
          
          targetRecipients = Array.from(recipientSet)
        }
        break

      case 'manager_review_requested':
        // Notify only the team's manager
        notificationData = { ...data }
        if (!recipients.length && data.manager_id) {
          targetRecipients = [data.manager_id]
        }
        break

      case 'escalation_cancelled':
        // Notify the agent who requested the escalation
        notificationData = { ...data }
        if (!recipients.length && data.requested_by) {
          targetRecipients = [data.requested_by]
        }
        break
    }

    // Get recipient details and preferences
    const { data: recipientUsers, error: recipientError } = await supabaseAdmin
      .from('users')
      .select('id, name, email, phone, settings, role')
      .in('id', targetRecipients)
      .eq('status', 'active')

    if (recipientError || !recipientUsers || recipientUsers.length === 0) {
      return new Response(
        JSON.stringify({
          success: false,
          error: 'No valid recipients found',
          details: recipientError?.message
        }),
        { 
          status: 400, 
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        }
      )
    }

    // Generate notification content
    const template = generateNotificationTemplate(type, notificationData, { subject, content })
    
    const results = {
      email: { sent: 0, failed: 0, errors: [] as string[] },
      push: { sent: 0, failed: 0, errors: [] as string[] },
      sms: { sent: 0, failed: 0, errors: [] as string[] },
      in_app: { sent: 0, failed: 0, errors: [] as string[] }
    }

    // Process each recipient
    for (const recipient of recipientUsers) {
      const userChannels = getUserNotificationChannels(recipient, channels, type, priority)
      
      // Email notifications
      if (userChannels.includes('email') && recipient.email) {
        try {
          await sendEmail({
            to: recipient.email,
            subject: template.subject,
            content: template.email_content,
            priority
          })
          results.email.sent++
        } catch (error) {
          results.email.failed++
          results.email.errors.push(`${recipient.email}: ${error.message}`)
        }
      }

      // Push notifications
      if (userChannels.includes('push')) {
        try {
          await sendPushNotification({
            user_id: recipient.id,
            title: template.subject,
            body: template.push_content,
            data: { type, ticket_id, message_id, ...data }
          })
          results.push.sent++
        } catch (error) {
          results.push.failed++
          results.push.errors.push(`${recipient.id}: ${error.message}`)
        }
      }

      // SMS notifications
      if (userChannels.includes('sms') && recipient.phone && template.sms_content) {
        try {
          await sendSMS({
            to: recipient.phone,
            message: template.sms_content
          })
          results.sms.sent++
        } catch (error) {
          results.sms.failed++
          results.sms.errors.push(`${recipient.phone}: ${error.message}`)
        }
      }

      // In-app notifications
      if (userChannels.includes('in_app')) {
        try {
          await createInAppNotification({
            supabase: supabaseAdmin,
            user_id: recipient.id,
            type,
            title: template.subject,
            content: template.in_app_content,
            priority,
            data: { type, ticket_id, message_id, ...data }
          })
          results.in_app.sent++
        } catch (error) {
          results.in_app.failed++
          results.in_app.errors.push(`${recipient.id}: ${error.message}`)
        }
      }
    }

    // Log notification activity
    try {
      await supabaseAdmin
        .from('audit_logs')
        .insert({
          tenant_id: '00000000-0000-0000-0000-000000000000',
          schema_name: 'current_tenant',
          action: 'INSERT',
          table_name: 'notifications',
          changes: {
            type,
            recipients_count: recipientUsers.length,
            channels_used: channels,
            results
          }
        })
    } catch (auditError) {
      console.error('Failed to log notification activity:', auditError)
    }

    return new Response(
      JSON.stringify({
        success: true,
        message: 'Notifications processed',
        recipients_count: recipientUsers.length,
        results,
        summary: {
          total_sent: Object.values(results).reduce((sum, channel) => sum + channel.sent, 0),
          total_failed: Object.values(results).reduce((sum, channel) => sum + channel.failed, 0)
        }
      }),
      { 
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      }
    )

  } catch (error) {
    console.error('Unexpected error in notifications:', error)
    return new Response(
      JSON.stringify({ 
        error: 'Internal server error',
        message: error.message 
      }),
      { 
        status: 500, 
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      }
    )
  }
})

function generateNotificationTemplate(
  type: string, 
  data: any, 
  custom?: { subject?: string; content?: string }
): NotificationTemplate {
  if (custom?.subject && custom?.content) {
    return {
      subject: custom.subject,
      email_content: custom.content,
      push_content: custom.content,
      in_app_content: custom.content
    }
  }

  const templates: Record<string, (data: any) => NotificationTemplate> = {
    ticket_created: (data) => ({
      subject: `New Ticket: ${data.ticket?.title || 'Untitled'}`,
      email_content: `A new support ticket has been created.\n\nTicket: ${data.ticket?.ticket_number}\nTitle: ${data.ticket?.title}\nPriority: ${data.ticket?.priority?.name}\nCustomer: ${data.ticket?.customer?.name}\n\nDescription: ${data.ticket?.description}`,
      push_content: `New ticket: ${data.ticket?.title}`,
      in_app_content: `New ticket ${data.ticket?.ticket_number} has been created by ${data.ticket?.customer?.name}`
    }),

    ticket_assigned: (data) => ({
      subject: `Ticket Assigned: ${data.ticket?.title || 'Untitled'}`,
      email_content: `A support ticket has been assigned to you.\n\nTicket: ${data.ticket?.ticket_number}\nTitle: ${data.ticket?.title}\nPriority: ${data.ticket?.priority?.name}\nCustomer: ${data.ticket?.customer?.name}`,
      push_content: `Ticket ${data.ticket?.ticket_number} assigned to you`,
      in_app_content: `You have been assigned ticket ${data.ticket?.ticket_number}: ${data.ticket?.title}`
    }),

    ticket_updated: (data) => ({
      subject: `Ticket Updated: ${data.ticket?.title || 'Untitled'}`,
      email_content: `Ticket ${data.ticket?.ticket_number} has been updated.\n\nTitle: ${data.ticket?.title}\nStatus: ${data.ticket?.status}\nAssignee: ${data.ticket?.assignee?.name || 'Unassigned'}`,
      push_content: `Ticket ${data.ticket?.ticket_number} updated`,
      in_app_content: `Ticket ${data.ticket?.ticket_number} has been updated`
    }),

    message_received: (data) => ({
      subject: `New Message: ${data.message?.ticket?.title || 'Ticket'}`,
      email_content: `You have received a new message on ticket ${data.message?.ticket?.ticket_number}.\n\nFrom: ${data.message?.user?.name}\nMessage: ${data.message?.message}`,
      push_content: `New message from ${data.message?.user?.name}`,
      in_app_content: `${data.message?.user?.name} sent a message on ticket ${data.message?.ticket?.ticket_number}`
    }),

    sla_breach: (data) => ({
      subject: `SLA Breach Alert: ${data.tickets?.length || 0} tickets`,
      email_content: `${data.tickets?.length || 0} tickets have breached their SLA deadlines.\n\n${data.tickets?.map((t: any) => `- ${t.id}: ${t.title} (${t.hours_overdue}h overdue)`).join('\n')}`,
      push_content: `SLA breach: ${data.tickets?.length || 0} tickets overdue`,
      in_app_content: `${data.tickets?.length || 0} tickets have breached their SLA deadlines`
    }),

    sla_warning: (data) => ({
      subject: `SLA Warning: ${data.tickets?.length || 0} tickets at risk`,
      email_content: `${data.tickets?.length || 0} tickets are approaching their SLA deadlines.\n\n${data.tickets?.map((t: any) => `- ${t.id}: ${t.title} (${t.minutes_remaining} minutes remaining)`).join('\n')}`,
      push_content: `SLA warning: ${data.tickets?.length || 0} tickets at risk`,
      in_app_content: `${data.tickets?.length || 0} tickets are approaching their SLA deadlines`
    }),

    // Escalation notification templates (Task 4.3)
    ticket_escalated: (data) => ({
      subject: `تم تصعيد تذكرة | Ticket Escalated: #${data.ticket_number || 'N/A'}`,
      email_content: `تم تصعيد التذكرة #${data.ticket_number} من فريقك إلى فريق ${data.to_team}.\n\nالسبب: ${data.reason || 'غير محدد'}\n\n---\n\nTicket #${data.ticket_number} has been escalated from your team to ${data.to_team}.\n\nReason: ${data.reason || 'Not specified'}`,
      push_content: `تم تصعيد التذكرة #${data.ticket_number} إلى ${data.to_team}`,
      in_app_content: `تم تصعيد التذكرة #${data.ticket_number} من فريقك إلى ${data.to_team}`
    }),

    escalation_received: (data) => ({
      subject: `تذكرة جديدة من تصعيد | Escalation Received: #${data.ticket_number || 'N/A'}`,
      email_content: `تم استلام التذكرة #${data.ticket_number} من فريق ${data.from_team}.\n\nالسبب: ${data.reason || 'غير محدد'}\n\n---\n\nTicket #${data.ticket_number} has been escalated from ${data.from_team} to your team.\n\nReason: ${data.reason || 'Not specified'}`,
      push_content: `تذكرة جديدة من تصعيد: #${data.ticket_number}`,
      in_app_content: `تم استلام التذكرة #${data.ticket_number} من فريق ${data.from_team}`
    }),

    manager_review_requested: (data) => ({
      subject: `طلب مراجعة مدير | Manager Review: #${data.ticket_number || 'N/A'}`,
      email_content: `طلب ${data.agent_name || 'أحد الموظفين'} مراجعتك للتذكرة #${data.ticket_number}.\n\nالسبب: ${data.reason || 'غير محدد'}\n\n---\n\n${data.agent_name || 'An agent'} has requested your review for ticket #${data.ticket_number}.\n\nReason: ${data.reason || 'Not specified'}`,
      push_content: `طلب مراجعة للتذكرة #${data.ticket_number}`,
      in_app_content: `طلب ${data.agent_name || 'موظف'} مراجعتك للتذكرة #${data.ticket_number}`
    }),

    escalation_cancelled: (data) => ({
      subject: `تم إلغاء التصعيد | Escalation Cancelled: #${data.ticket_number || 'N/A'}`,
      email_content: `تم إلغاء طلب التصعيد للتذكرة #${data.ticket_number}.\n\nالسبب: ${data.cancel_reason || 'غير محدد'}\n\n---\n\nThe escalation request for ticket #${data.ticket_number} has been cancelled.\n\nReason: ${data.cancel_reason || 'Not specified'}`,
      push_content: `تم إلغاء تصعيد التذكرة #${data.ticket_number}`,
      in_app_content: `تم إلغاء طلب التصعيد للتذكرة #${data.ticket_number}`
    })
  }

  const templateFn = templates[type]
  if (templateFn) {
    return templateFn(data)
  }

  // Fallback template
  return {
    subject: custom?.subject || 'Support System Notification',
    email_content: custom?.content || 'You have a new notification from the support system.',
    push_content: custom?.content || 'New notification',
    in_app_content: custom?.content || 'You have a new notification'
  }
}

function getUserNotificationChannels(
  user: any, 
  requestedChannels: string[], 
  notificationType: string, 
  priority: string
): string[] {
  const userPreferences = user.settings?.notifications || {}
  const enabledChannels = []

  for (const channel of requestedChannels) {
    let shouldSend = false

    switch (channel) {
      case 'email':
        shouldSend = userPreferences.email !== false
        break
      case 'push':
        shouldSend = userPreferences.push !== false
        break
      case 'sms':
        shouldSend = userPreferences.sms === true || priority === 'urgent'
        break
      case 'in_app':
        shouldSend = true // Always enabled
        break
    }

    // Override for urgent notifications
    if (priority === 'urgent') {
      shouldSend = true
    }

    // Override for specific notification types based on user role
    if (notificationType === 'sla_breach' && user.role === 'support_manager') {
      shouldSend = true
    }

    if (shouldSend) {
      enabledChannels.push(channel)
    }
  }

  return enabledChannels
}

async function sendEmail(params: {
  to: string
  subject: string
  content: string
  priority: string
}) {
  // Integrate with your email service (SendGrid, AWS SES, etc.)
  // For demo purposes, we'll just log it
  console.log(`Email sent to ${params.to}: ${params.subject}`)
  
  // Example with a hypothetical email service:
  /*
  const response = await fetch('https://api.emailservice.com/send', {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${Deno.env.get('EMAIL_API_KEY')}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      to: params.to,
      subject: params.subject,
      html: params.content.replace(/\n/g, '<br>'),
      priority: params.priority
    })
  })

  if (!response.ok) {
    throw new Error(`Email service error: ${response.status}`)
  }
  */
}

async function sendPushNotification(params: {
  user_id: string
  title: string
  body: string
  data: Record<string, any>
}) {
  // Integrate with push notification service (FCM, APNs, etc.)
  console.log(`Push notification sent to ${params.user_id}: ${params.title}`)
}

async function sendSMS(params: {
  to: string
  message: string
}) {
  // Integrate with SMS service (Twilio, AWS SNS, etc.)
  console.log(`SMS sent to ${params.to}: ${params.message}`)
}

async function createInAppNotification(params: {
  supabase: any
  user_id: string
  type: string
  title: string
  content: string
  priority: string
  data: Record<string, any>
}) {
  // Create in-app notification record
  await params.supabase
    .from('notifications')
    .insert({
      user_id: params.user_id,
      type: params.type,
      title: params.title,
      content: params.content,
      priority: params.priority,
      data: params.data,
      is_read: false,
      created_at: new Date().toISOString()
    })
}
