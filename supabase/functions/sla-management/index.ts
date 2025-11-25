import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

interface SLARequest {
  action: 'calculate' | 'check_breaches' | 'update_deadlines' | 'get_status'
  ticket_id?: string
  priority_id?: string
  created_at?: string
}

interface SLAStatus {
  ticket_id: string
  deadline: string
  time_remaining: number // in minutes
  status: 'on_track' | 'at_risk' | 'breached'
  breach_time?: string
  escalation_level: number
}

serve(async (req) => {
  // Handle CORS preflight requests
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const { action, ticket_id, priority_id, created_at }: SLARequest = await req.json()
    
    if (!action) {
      return new Response(
        JSON.stringify({ error: 'Action is required' }),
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

    switch (action) {
      case 'calculate':
        return await calculateSLADeadline(supabaseAdmin, ticket_id, priority_id, created_at)
      
      case 'check_breaches':
        return await checkSLABreaches(supabaseAdmin)
      
      case 'update_deadlines':
        return await updateAllDeadlines(supabaseAdmin)
      
      case 'get_status':
        return await getSLAStatus(supabaseAdmin, ticket_id)
      
      default:
        return new Response(
          JSON.stringify({ error: 'Invalid action' }),
          { 
            status: 400, 
            headers: { ...corsHeaders, 'Content-Type': 'application/json' }
          }
        )
    }

  } catch (error) {
    console.error('Unexpected error in SLA management:', error)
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

async function calculateSLADeadline(supabase: any, ticket_id?: string, priority_id?: string, created_at?: string) {
  try {
    if (ticket_id) {
      // Get ticket details
      const { data: ticket, error: ticketError } = await supabase
        .from('tickets')
        .select(`
          id, created_at, status,
          priority:ticket_priorities(id, name, sla_hours)
        `)
        .eq('id', ticket_id)
        .single()

      if (ticketError || !ticket) {
        return new Response(
          JSON.stringify({ 
            error: 'Ticket not found',
            details: ticketError?.message 
          }),
          { 
            status: 404, 
            headers: { ...corsHeaders, 'Content-Type': 'application/json' }
          }
        )
      }

      const deadline = calculateDeadline(ticket.created_at, ticket.priority.sla_hours)
      
      // Update ticket with SLA deadline
      const { error: updateError } = await supabase
        .from('tickets')
        .update({ sla_deadline: deadline })
        .eq('id', ticket_id)

      if (updateError) {
        console.error('Failed to update SLA deadline:', updateError)
      }

      return new Response(
        JSON.stringify({
          success: true,
          ticket_id: ticket.id,
          sla_deadline: deadline,
          priority: ticket.priority.name,
          sla_hours: ticket.priority.sla_hours,
          time_remaining: getTimeRemaining(deadline)
        }),
        { 
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        }
      )
    }

    // Calculate for new ticket
    if (priority_id && created_at) {
      const { data: priority, error: priorityError } = await supabase
        .from('ticket_priorities')
        .select('id, name, sla_hours')
        .eq('id', priority_id)
        .single()

      if (priorityError || !priority) {
        return new Response(
          JSON.stringify({ 
            error: 'Priority not found',
            details: priorityError?.message 
          }),
          { 
            status: 404, 
            headers: { ...corsHeaders, 'Content-Type': 'application/json' }
          }
        )
      }

      const deadline = calculateDeadline(created_at, priority.sla_hours)

      return new Response(
        JSON.stringify({
          success: true,
          sla_deadline: deadline,
          priority: priority.name,
          sla_hours: priority.sla_hours,
          time_remaining: getTimeRemaining(deadline)
        }),
        { 
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        }
      )
    }

    return new Response(
      JSON.stringify({ error: 'Either ticket_id or (priority_id and created_at) are required' }),
      { 
        status: 400, 
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      }
    )

  } catch (error) {
    return new Response(
      JSON.stringify({ 
        error: 'Failed to calculate SLA deadline',
        details: error.message 
      }),
      { 
        status: 500, 
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      }
    )
  }
}

async function checkSLABreaches(supabase: any) {
  try {
    const now = new Date().toISOString()
    
    // Get all active tickets with SLA deadlines
    const { data: tickets, error: ticketsError } = await supabase
      .from('tickets')
      .select(`
        id, title, status, sla_deadline, created_at,
        priority:ticket_priorities(name, level, sla_hours),
        assignee:users(id, name, email),
        customer:users!tickets_customer_id_fkey(name, email)
      `)
      .in('status', ['open', 'in_progress', 'pending'])
      .not('sla_deadline', 'is', null)

    if (ticketsError) {
      return new Response(
        JSON.stringify({ 
          error: 'Failed to fetch tickets',
          details: ticketsError.message 
        }),
        { 
          status: 500, 
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        }
      )
    }

    const slaStatuses: SLAStatus[] = []
    const breachedTickets = []
    const atRiskTickets = []

    for (const ticket of tickets || []) {
      const deadline = new Date(ticket.sla_deadline)
      const timeRemaining = Math.floor((deadline.getTime() - new Date().getTime()) / (1000 * 60))
      
      let status: 'on_track' | 'at_risk' | 'breached' = 'on_track'
      let escalationLevel = 0

      if (timeRemaining < 0) {
        status = 'breached'
        escalationLevel = Math.floor(Math.abs(timeRemaining) / 60) + 1 // Escalation level based on hours overdue
        breachedTickets.push(ticket)
      } else if (timeRemaining <= 60) { // At risk if less than 1 hour remaining
        status = 'at_risk'
        atRiskTickets.push(ticket)
      }

      slaStatuses.push({
        ticket_id: ticket.id,
        deadline: ticket.sla_deadline,
        time_remaining: timeRemaining,
        status,
        breach_time: timeRemaining < 0 ? now : undefined,
        escalation_level: escalationLevel
      })
    }

    // Send notifications for breached tickets
    if (breachedTickets.length > 0) {
      try {
        await supabase.functions.invoke('notifications', {
          body: {
            type: 'sla_breach',
            tickets: breachedTickets.map(t => ({
              id: t.id,
              title: t.title,
              assignee_email: t.assignee?.email,
              customer_email: t.customer?.email,
              priority: t.priority?.name,
              breach_time: now
            }))
          }
        })
      } catch (notificationError) {
        console.error('Failed to send breach notifications:', notificationError)
      }
    }

    // Send warnings for at-risk tickets
    if (atRiskTickets.length > 0) {
      try {
        await supabase.functions.invoke('notifications', {
          body: {
            type: 'sla_warning',
            tickets: atRiskTickets.map(t => ({
              id: t.id,
              title: t.title,
              assignee_email: t.assignee?.email,
              deadline: t.sla_deadline,
              time_remaining: Math.floor((new Date(t.sla_deadline).getTime() - new Date().getTime()) / (1000 * 60))
            }))
          }
        })
      } catch (notificationError) {
        console.error('Failed to send warning notifications:', notificationError)
      }
    }

    return new Response(
      JSON.stringify({
        success: true,
        summary: {
          total_active_tickets: tickets?.length || 0,
          breached_tickets: breachedTickets.length,
          at_risk_tickets: atRiskTickets.length,
          on_track_tickets: (tickets?.length || 0) - breachedTickets.length - atRiskTickets.length
        },
        sla_statuses: slaStatuses,
        breached_tickets: breachedTickets.map(t => ({
          id: t.id,
          title: t.title,
          assignee: t.assignee?.name,
          customer: t.customer?.name,
          priority: t.priority?.name,
          deadline: t.sla_deadline,
          hours_overdue: Math.floor(Math.abs((new Date(t.sla_deadline).getTime() - new Date().getTime()) / (1000 * 60 * 60)))
        })),
        at_risk_tickets: atRiskTickets.map(t => ({
          id: t.id,
          title: t.title,
          assignee: t.assignee?.name,
          deadline: t.sla_deadline,
          minutes_remaining: Math.floor((new Date(t.sla_deadline).getTime() - new Date().getTime()) / (1000 * 60))
        }))
      }),
      { 
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      }
    )

  } catch (error) {
    return new Response(
      JSON.stringify({ 
        error: 'Failed to check SLA breaches',
        details: error.message 
      }),
      { 
        status: 500, 
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      }
    )
  }
}

async function updateAllDeadlines(supabase: any) {
  try {
    // Get all tickets without SLA deadlines
    const { data: tickets, error: ticketsError } = await supabase
      .from('tickets')
      .select(`
        id, created_at,
        priority:ticket_priorities(sla_hours)
      `)
      .is('sla_deadline', null)
      .in('status', ['open', 'in_progress', 'pending'])

    if (ticketsError) {
      return new Response(
        JSON.stringify({ 
          error: 'Failed to fetch tickets',
          details: ticketsError.message 
        }),
        { 
          status: 500, 
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        }
      )
    }

    let updatedCount = 0

    for (const ticket of tickets || []) {
      if (ticket.priority?.sla_hours) {
        const deadline = calculateDeadline(ticket.created_at, ticket.priority.sla_hours)
        
        const { error: updateError } = await supabase
          .from('tickets')
          .update({ sla_deadline: deadline })
          .eq('id', ticket.id)

        if (!updateError) {
          updatedCount++
        }
      }
    }

    return new Response(
      JSON.stringify({
        success: true,
        message: `Updated SLA deadlines for ${updatedCount} tickets`,
        updated_count: updatedCount,
        total_tickets: tickets?.length || 0
      }),
      { 
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      }
    )

  } catch (error) {
    return new Response(
      JSON.stringify({ 
        error: 'Failed to update SLA deadlines',
        details: error.message 
      }),
      { 
        status: 500, 
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      }
    )
  }
}

async function getSLAStatus(supabase: any, ticket_id?: string) {
  try {
    if (!ticket_id) {
      return new Response(
        JSON.stringify({ error: 'ticket_id is required' }),
        { 
          status: 400, 
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        }
      )
    }

    const { data: ticket, error: ticketError } = await supabase
      .from('tickets')
      .select(`
        id, title, status, sla_deadline, created_at, first_response_at, resolved_at,
        priority:ticket_priorities(name, level, sla_hours)
      `)
      .eq('id', ticket_id)
      .single()

    if (ticketError || !ticket) {
      return new Response(
        JSON.stringify({ 
          error: 'Ticket not found',
          details: ticketError?.message 
        }),
        { 
          status: 404, 
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        }
      )
    }

    if (!ticket.sla_deadline) {
      return new Response(
        JSON.stringify({
          ticket_id: ticket.id,
          title: ticket.title,
          status: 'no_sla',
          message: 'No SLA deadline set for this ticket'
        }),
        { 
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        }
      )
    }

    const deadline = new Date(ticket.sla_deadline)
    const now = new Date()
    const timeRemaining = Math.floor((deadline.getTime() - now.getTime()) / (1000 * 60))
    
    let status: 'on_track' | 'at_risk' | 'breached' | 'resolved' = 'on_track'
    
    if (ticket.resolved_at) {
      const resolvedTime = new Date(ticket.resolved_at)
      status = resolvedTime <= deadline ? 'resolved' : 'breached'
    } else if (timeRemaining < 0) {
      status = 'breached'
    } else if (timeRemaining <= 60) {
      status = 'at_risk'
    }

    // Calculate response time SLA
    let responseStatus = 'pending'
    if (ticket.first_response_at) {
      const responseTime = new Date(ticket.first_response_at)
      const responseDeadline = new Date(new Date(ticket.created_at).getTime() + (2 * 60 * 60 * 1000)) // 2 hours for first response
      responseStatus = responseTime <= responseDeadline ? 'met' : 'missed'
    }

    return new Response(
      JSON.stringify({
        success: true,
        ticket_id: ticket.id,
        title: ticket.title,
        status: ticket.status,
        sla_status: status,
        sla_deadline: ticket.sla_deadline,
        priority: ticket.priority?.name,
        sla_hours: ticket.priority?.sla_hours,
        time_remaining_minutes: timeRemaining,
        time_remaining_hours: Math.floor(timeRemaining / 60),
        is_breached: status === 'breached',
        breach_severity: timeRemaining < 0 ? Math.floor(Math.abs(timeRemaining) / 60) : 0,
        response_sla: {
          status: responseStatus,
          first_response_at: ticket.first_response_at,
          response_time_hours: ticket.first_response_at 
            ? Math.floor((new Date(ticket.first_response_at).getTime() - new Date(ticket.created_at).getTime()) / (1000 * 60 * 60))
            : null
        }
      }),
      { 
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      }
    )

  } catch (error) {
    return new Response(
      JSON.stringify({ 
        error: 'Failed to get SLA status',
        details: error.message 
      }),
      { 
        status: 500, 
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      }
    )
  }
}

// Helper functions
function calculateDeadline(createdAt: string, slaHours: number): string {
  const created = new Date(createdAt)
  
  // Add business hours logic here if needed
  // For now, simple addition of hours
  const deadline = new Date(created.getTime() + (slaHours * 60 * 60 * 1000))
  
  return deadline.toISOString()
}

function getTimeRemaining(deadline: string): number {
  const deadlineTime = new Date(deadline)
  const now = new Date()
  
  return Math.floor((deadlineTime.getTime() - now.getTime()) / (1000 * 60))
}

function isBusinessHour(date: Date): boolean {
  const hour = date.getHours()
  const day = date.getDay()
  
  // Monday to Friday, 9 AM to 5 PM
  return day >= 1 && day <= 5 && hour >= 9 && hour < 17
}

function addBusinessHours(startDate: Date, hours: number): Date {
  const result = new Date(startDate)
  let remainingHours = hours
  
  while (remainingHours > 0) {
    result.setHours(result.getHours() + 1)
    
    if (isBusinessHour(result)) {
      remainingHours--
    }
  }
  
  return result
}
