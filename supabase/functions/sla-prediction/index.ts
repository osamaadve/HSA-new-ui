import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

interface SLAPredictionRequest {
  ticket_id: string
  new_priority_id: string
  tenant_schema?: string
}

interface SLAPredictionResponse {
  success: boolean
  ticket_id: string
  current_priority: {
    id: string
    name: string
    sla_hours: number
    resolution_time_hours: number
  }
  new_priority: {
    id: string
    name: string
    sla_hours: number
    resolution_time_hours: number
  }
  current_deadline: string
  new_deadline: string
  time_change_hours: number
  time_remaining_hours: number
  will_breach: boolean
  breach_risk_level: 'none' | 'low' | 'medium' | 'high' | 'immediate'
  recommendation: string
}

serve(async (req) => {
  // Handle CORS preflight requests
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const { ticket_id, new_priority_id, tenant_schema }: SLAPredictionRequest = await req.json()

    if (!ticket_id || !new_priority_id) {
      return new Response(
        JSON.stringify({ error: 'ticket_id and new_priority_id are required' }),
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

    // Get current ticket with priority
    const { data: ticket, error: ticketError } = await supabaseAdmin
      .from('tickets')
      .select(`
        id, created_at, status, sla_deadline,
        priority:ticket_priorities(id, name, sla_hours, response_time_hours)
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

    // Get new priority details (including resolution_time_hours)
    const { data: newPriority, error: priorityError } = await supabaseAdmin
      .from('ticket_priorities')
      .select('id, name, sla_hours, response_time_hours')
      .eq('id', new_priority_id)
      .single()

    if (priorityError || !newPriority) {
      return new Response(
        JSON.stringify({
          error: 'New priority not found',
          details: priorityError?.message
        }),
        {
          status: 404,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        }
      )
    }

    // Calculate current deadline
    const currentDeadline = ticket.sla_deadline
      ? new Date(ticket.sla_deadline)
      : new Date(new Date(ticket.created_at).getTime() + (ticket.priority.sla_hours * 60 * 60 * 1000))

    // Calculate new deadline based on new priority
    const createdAt = new Date(ticket.created_at)
    const newDeadline = new Date(createdAt.getTime() + (newPriority.sla_hours * 60 * 60 * 1000))

    const now = new Date()
    const timeChangeHours = (newDeadline.getTime() - currentDeadline.getTime()) / (1000 * 60 * 60)
    const timeRemainingHours = (newDeadline.getTime() - now.getTime()) / (1000 * 60 * 60)

    // Determine if the new priority will cause a breach
    const willBreach = newDeadline <= now

    // Calculate breach risk level
    let breachRiskLevel: 'none' | 'low' | 'medium' | 'high' | 'immediate'
    if (willBreach) {
      breachRiskLevel = 'immediate'
    } else if (timeRemainingHours <= 1) {
      breachRiskLevel = 'high'
    } else if (timeRemainingHours <= 4) {
      breachRiskLevel = 'medium'
    } else if (timeRemainingHours <= 8) {
      breachRiskLevel = 'low'
    } else {
      breachRiskLevel = 'none'
    }

    // Generate recommendation
    let recommendation = ''
    if (willBreach) {
      recommendation = `WARNING: Changing to "${newPriority.name}" will immediately breach SLA. The ticket was created ${Math.round((now.getTime() - createdAt.getTime()) / (1000 * 60 * 60))} hours ago, but "${newPriority.name}" requires resolution within ${newPriority.sla_hours} hours.`
    } else if (timeChangeHours < 0) {
      recommendation = `Changing to "${newPriority.name}" will reduce the SLA deadline by ${Math.abs(Math.round(timeChangeHours))} hours. New time remaining: ${Math.round(timeRemainingHours)} hours.`
    } else if (timeChangeHours > 0) {
      recommendation = `Changing to "${newPriority.name}" will extend the SLA deadline by ${Math.round(timeChangeHours)} hours. New time remaining: ${Math.round(timeRemainingHours)} hours.`
    } else {
      recommendation = `No change to SLA deadline. Priority "${newPriority.name}" has the same SLA hours as current priority.`
    }

    const response: SLAPredictionResponse = {
      success: true,
      ticket_id: ticket.id,
      current_priority: {
        id: ticket.priority.id,
        name: ticket.priority.name,
        sla_hours: ticket.priority.sla_hours,
        resolution_time_hours: ticket.priority.response_time_hours || ticket.priority.sla_hours
      },
      new_priority: {
        id: newPriority.id,
        name: newPriority.name,
        sla_hours: newPriority.sla_hours,
        resolution_time_hours: newPriority.response_time_hours || newPriority.sla_hours
      },
      current_deadline: currentDeadline.toISOString(),
      new_deadline: newDeadline.toISOString(),
      time_change_hours: Math.round(timeChangeHours * 10) / 10,
      time_remaining_hours: Math.round(timeRemainingHours * 10) / 10,
      will_breach: willBreach,
      breach_risk_level: breachRiskLevel,
      recommendation
    }

    return new Response(
      JSON.stringify(response),
      {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      }
    )

  } catch (error) {
    console.error('Unexpected error in SLA prediction:', error)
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
