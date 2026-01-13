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
  tenant_schema?: string  // Required for business hours lookup
  tenant_id?: string      // For fetching business settings via RPC
  team_id?: string        // NEW: For team-level SLA overrides
}

// Enhanced per-day working hours configuration
interface WorkingDayConfig {
  enabled: boolean
  start: string  // HH:MM format
  end: string    // HH:MM format
}

interface EnhancedWorkingHours {
  monday?: WorkingDayConfig
  tuesday?: WorkingDayConfig
  wednesday?: WorkingDayConfig
  thursday?: WorkingDayConfig
  friday?: WorkingDayConfig
  saturday?: WorkingDayConfig
  sunday?: WorkingDayConfig
}

interface Holiday {
  date: string   // YYYY-MM-DD format
  name: string
}

interface BusinessSettings {
  // Legacy fields (for backward compatibility)
  working_days?: number[]
  working_hours_start?: string
  working_hours_end?: string
  holiday_dates?: string[]
  // Enhanced fields
  working_hours?: EnhancedWorkingHours
  holidays?: Holiday[]
  timezone: string
}

interface EscalationSettings {
  auto_escalation_enabled: boolean
  auto_escalation_thresholds: {
    warning_percent: number
    critical_percent: number
    response_threshold_hours: number
    resolution_threshold_hours: number
  }
}

// Team SLA settings (when team_id is provided)
interface TeamSLASettings {
  use_team_sla_settings: boolean
  working_hours?: EnhancedWorkingHours
  holidays?: Holiday[]
  timezone?: string
}

interface SLAStatus {
  ticket_id: string
  deadline: string
  time_remaining: number // in minutes
  status: 'on_track' | 'warning' | 'critical' | 'breached'
  breach_time?: string
  escalation_level: number
}

interface DualSLAStatus {
  response: {
    deadline: string | null
    status: 'pending' | 'met' | 'missed' | 'warning'
    time_remaining_minutes: number | null
    first_response_at: string | null
  }
  resolution: {
    deadline: string | null
    status: 'on_track' | 'warning' | 'critical' | 'breached' | 'met'
    time_remaining_minutes: number | null
  }
}

// Default thresholds if not configured in business_settings
const DEFAULT_THRESHOLDS = {
  warning_percent: 50,
  critical_percent: 80,
  auto_escalate_percent: 100
}

serve(async (req) => {
  // Handle CORS preflight requests
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const { action, ticket_id, priority_id, created_at, tenant_schema, tenant_id, team_id }: SLARequest = await req.json()
    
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
        return await calculateSLADeadline(supabaseAdmin, ticket_id, priority_id, created_at, tenant_schema, team_id)
      
      case 'check_breaches':
        return await checkSLABreaches(supabaseAdmin, tenant_schema, tenant_id)
      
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

async function calculateSLADeadline(supabase: any, ticket_id?: string, priority_id?: string, created_at?: string, tenant_schema?: string, team_id?: string) {
  try {
    // Fetch business settings if tenant_schema provided
    let businessSettings: BusinessSettings | null = null
    if (tenant_schema) {
      try {
        const { data: settings } = await supabase
          .from(`${tenant_schema}.business_settings`)
          .select('*')
          .single()
        businessSettings = settings
      } catch (e) {
        console.log('Could not fetch tenant business settings, using simple calculation')
      }
    }

    // NEW: Check for team-level SLA override
    if (team_id && tenant_schema) {
      try {
        const { data: teamData } = await supabase
          .from(`${tenant_schema}.teams`)
          .select('settings')
          .eq('id', team_id)
          .single()
        
        if (teamData?.settings?.use_team_sla_settings && teamData.settings.working_hours) {
          console.log(`Using team-level SLA settings for team ${team_id}`)
          
          // Merge holidays: team holidays + tenant holidays
          const tenantHolidays = businessSettings?.holidays || []
          const teamHolidays = teamData.settings.holidays || []
          const mergedHolidays = [...tenantHolidays]
          
          // Add team holidays that aren't already in tenant holidays
          for (const th of teamHolidays) {
            if (!mergedHolidays.some((h: Holiday) => h.date === th.date)) {
              mergedHolidays.push(th)
            }
          }
          
          // Override business settings with team settings
          businessSettings = {
            ...(businessSettings || {}),
            working_hours: teamData.settings.working_hours,
            holidays: mergedHolidays,
            timezone: teamData.settings.timezone || businessSettings?.timezone || 'UTC'
          }
        }
      } catch (e) {
        console.log('Could not fetch team settings, using tenant settings:', e)
      }
    }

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

      const deadline = calculateDeadlineWithBusinessHours(
        ticket.created_at, 
        ticket.priority.sla_hours,
        businessSettings
      )
      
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

      const deadline = calculateDeadlineWithBusinessHours(created_at, priority.sla_hours, businessSettings)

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

async function checkSLABreaches(supabase: any, tenant_schema?: string, tenant_id?: string) {
  try {
    const now = new Date().toISOString()
    
    // =========================================================
    // FETCH ESCALATION THRESHOLDS FROM GLOBAL_ESCALATION_SETTINGS
    // =========================================================
    let thresholds = { ...DEFAULT_THRESHOLDS }
    let autoEscalationEnabled = false
    
    if (tenant_id) {
      try {
        const { data: settings } = await supabase.rpc('admin_get_tenant_escalation_settings', {
          tenant_id_param: tenant_id
        })
        
        if (settings?.success && settings?.settings?.auto_escalation_thresholds) {
          thresholds = {
            ...DEFAULT_THRESHOLDS,
            warning_percent: settings.settings.auto_escalation_thresholds.warning_percent || DEFAULT_THRESHOLDS.warning_percent,
            critical_percent: settings.settings.auto_escalation_thresholds.critical_percent || DEFAULT_THRESHOLDS.critical_percent
          }
          autoEscalationEnabled = settings.settings.auto_escalation_enabled || false
          console.log('Using escalation thresholds from global_escalation_settings:', thresholds)
        }
      } catch (e) {
        console.log('Could not fetch escalation settings, using default thresholds:', e)
      }
    } else if (tenant_schema) {
      // Fallback: try direct table query if tenant_id not provided
      try {
        const { data: settings } = await supabase
          .from(`${tenant_schema}.global_escalation_settings`)
          .select('auto_escalation_enabled, auto_escalation_thresholds')
          .single()
        
        if (settings?.auto_escalation_thresholds) {
          thresholds = {
            ...DEFAULT_THRESHOLDS,
            warning_percent: settings.auto_escalation_thresholds.warning_percent || DEFAULT_THRESHOLDS.warning_percent,
            critical_percent: settings.auto_escalation_thresholds.critical_percent || DEFAULT_THRESHOLDS.critical_percent
          }
          autoEscalationEnabled = settings.auto_escalation_enabled || false
        }
      } catch (e) {
        console.log('Could not fetch escalation settings via schema, using defaults')
      }
    }
    
    // =========================================================
    // GET ALL ACTIVE TICKETS WITH DUAL SLA DEADLINES
    // =========================================================
    const ticketQuery = tenant_schema 
      ? supabase.from(`${tenant_schema}.tickets`)
      : supabase.from('tickets')
    
    const { data: tickets, error: ticketsError } = await ticketQuery
      .select(`
        id, title, status, sla_deadline, created_at,
        response_due_at, resolution_due_at, first_response_at,
        team_id, is_escalated,
        priority:ticket_priorities(name, level, response_time_hours, resolution_time_hours),
        assignee:users(id, name, email),
        customer:users!tickets_customer_id_fkey(name, email)
      `)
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

    const slaStatuses: SLAStatus[] = []
    
    // Separate tracking for response and resolution breaches
    const responseBreachedTickets: any[] = []
    const responseAtRiskTickets: any[] = []
    const resolutionBreachedTickets: any[] = []
    const resolutionWarningTickets: any[] = []
    const resolutionCriticalTickets: any[] = []

    for (const ticket of tickets || []) {
      // =========================================================
      // CHECK RESPONSE SLA (first response required)
      // =========================================================
      if (ticket.response_due_at && !ticket.first_response_at) {
        const responseDeadline = new Date(ticket.response_due_at)
        const responseCreated = new Date(ticket.created_at)
        const responseTotalMinutes = (responseDeadline.getTime() - responseCreated.getTime()) / (1000 * 60)
        const responseElapsedMinutes = (new Date().getTime() - responseCreated.getTime()) / (1000 * 60)
        const responsePercentElapsed = (responseElapsedMinutes / responseTotalMinutes) * 100
        const responseTimeRemaining = Math.floor((responseDeadline.getTime() - new Date().getTime()) / (1000 * 60))
        
        if (responsePercentElapsed >= 100 || responseTimeRemaining < 0) {
          responseBreachedTickets.push({
            ...ticket,
            breach_type: 'response',
            overdue_minutes: Math.abs(responseTimeRemaining)
          })
        } else if (responsePercentElapsed >= thresholds.critical_percent) {
          responseAtRiskTickets.push({
            ...ticket,
            time_remaining_minutes: responseTimeRemaining
          })
        }
      }
      
      // =========================================================
      // CHECK RESOLUTION SLA (ticket must be resolved)
      // =========================================================
      const resolutionDeadline = ticket.resolution_due_at || ticket.sla_deadline
      if (resolutionDeadline) {
        const deadline = new Date(resolutionDeadline)
        const created = new Date(ticket.created_at)
        const totalSlaMinutes = (deadline.getTime() - created.getTime()) / (1000 * 60)
        const elapsedMinutes = (new Date().getTime() - created.getTime()) / (1000 * 60)
        const percentElapsed = (elapsedMinutes / totalSlaMinutes) * 100
        const timeRemaining = Math.floor((deadline.getTime() - new Date().getTime()) / (1000 * 60))
        
        let status: 'on_track' | 'warning' | 'critical' | 'breached' = 'on_track'
        let escalationLevel = 0

        if (percentElapsed >= 100 || timeRemaining < 0) {
          status = 'breached'
          escalationLevel = Math.floor(Math.abs(timeRemaining) / 60) + 1
          resolutionBreachedTickets.push(ticket)
        } else if (percentElapsed >= thresholds.critical_percent) {
          status = 'critical'
          resolutionCriticalTickets.push(ticket)
        } else if (percentElapsed >= thresholds.warning_percent) {
          status = 'warning'
          resolutionWarningTickets.push(ticket)
        }

        slaStatuses.push({
          ticket_id: ticket.id,
          deadline: resolutionDeadline,
          time_remaining: timeRemaining,
          status,
          breach_time: timeRemaining < 0 ? now : undefined,
          escalation_level: escalationLevel
        })
      }
    }

    // =========================================================
    // SEND NOTIFICATIONS FOR RESPONSE SLA BREACHES
    // =========================================================
    if (responseBreachedTickets.length > 0) {
      try {
        await supabase.functions.invoke('notifications', {
          body: {
            type: 'response_sla_breach',
            tickets: responseBreachedTickets.map(t => ({
              id: t.id,
              title: t.title,
              assignee_email: t.assignee?.email,
              customer_email: t.customer?.email,
              priority: t.priority?.name,
              breach_type: 'response',
              overdue_minutes: t.overdue_minutes,
              breach_time: now
            }))
          }
        })
      } catch (notificationError) {
        console.error('Failed to send response breach notifications:', notificationError)
      }
    }
    
    // Send warnings for response at-risk tickets
    if (responseAtRiskTickets.length > 0) {
      try {
        await supabase.functions.invoke('notifications', {
          body: {
            type: 'response_sla_warning',
            tickets: responseAtRiskTickets.map(t => ({
              id: t.id,
              title: t.title,
              assignee_email: t.assignee?.email,
              deadline: t.response_due_at,
              time_remaining: t.time_remaining_minutes
            }))
          }
        })
      } catch (notificationError) {
        console.error('Failed to send response warning notifications:', notificationError)
      }
    }

    // =========================================================
    // SEND NOTIFICATIONS FOR RESOLUTION SLA BREACHES
    // =========================================================
    if (resolutionBreachedTickets.length > 0) {
      try {
        await supabase.functions.invoke('notifications', {
          body: {
            type: 'resolution_sla_breach',
            tickets: resolutionBreachedTickets.map(t => ({
              id: t.id,
              title: t.title,
              assignee_email: t.assignee?.email,
              customer_email: t.customer?.email,
              priority: t.priority?.name,
              breach_type: 'resolution',
              breach_time: now
            }))
          }
        })
      } catch (notificationError) {
        console.error('Failed to send resolution breach notifications:', notificationError)
      }
    }

    // Send warnings for resolution critical tickets
    if (resolutionCriticalTickets.length > 0) {
      try {
        await supabase.functions.invoke('notifications', {
          body: {
            type: 'resolution_sla_critical',
            tickets: resolutionCriticalTickets.map(t => ({
              id: t.id,
              title: t.title,
              assignee_email: t.assignee?.email,
              deadline: t.resolution_due_at || t.sla_deadline,
              time_remaining: Math.floor((new Date(t.resolution_due_at || t.sla_deadline).getTime() - new Date().getTime()) / (1000 * 60))
            }))
          }
        })
      } catch (notificationError) {
        console.error('Failed to send resolution critical notifications:', notificationError)
      }
    }
    
    // Send warnings for resolution warning tickets
    if (resolutionWarningTickets.length > 0) {
      try {
        await supabase.functions.invoke('notifications', {
          body: {
            type: 'resolution_sla_warning',
            tickets: resolutionWarningTickets.map(t => ({
              id: t.id,
              title: t.title,
              assignee_email: t.assignee?.email,
              deadline: t.resolution_due_at || t.sla_deadline,
              time_remaining: Math.floor((new Date(t.resolution_due_at || t.sla_deadline).getTime() - new Date().getTime()) / (1000 * 60))
            }))
          }
        })
      } catch (notificationError) {
        console.error('Failed to send resolution warning notifications:', notificationError)
      }
    }

    // =========================================================
    // AUTO-ESCALATION ON SLA BREACH (if enabled)
    // =========================================================
    let autoEscalatedCount = 0
    if (autoEscalationEnabled && resolutionBreachedTickets.length > 0) {
      console.log(`Auto-escalation enabled. Processing ${resolutionBreachedTickets.length} breached tickets...`)
      
      for (const ticket of resolutionBreachedTickets) {
        // Skip if already escalated
        if (ticket.is_escalated) {
          console.log(`Ticket ${ticket.id} already escalated, skipping`)
          continue
        }
        
        // Skip if no team assigned
        if (!ticket.team_id) {
          console.log(`Ticket ${ticket.id} has no team, skipping auto-escalation`)
          continue
        }
        
        try {
          // Get escalation target team using tenant-aware RPC
          const rpcName = tenant_schema 
            ? `${tenant_schema}.get_escalation_targets`
            : 'get_escalation_targets'
          
          const { data: targets, error: targetsError } = await supabase.rpc(rpcName, {
            p_source_team_id: ticket.team_id
          })
          
          if (targetsError) {
            console.error(`Failed to get escalation targets for ticket ${ticket.id}:`, targetsError)
            continue
          }
          
          if (targets?.success && targets.targets?.length > 0) {
            // Auto-escalate to first available target
            const targetTeam = targets.targets[0]
            const escalateRpcName = tenant_schema
              ? `${tenant_schema}.escalate_ticket`
              : 'escalate_ticket'
            
            const { data: escalationResult, error: escalationError } = await supabase.rpc(escalateRpcName, {
              p_ticket_id: ticket.id,
              p_target_team_id: targetTeam.team_id,
              p_reason: `Auto-escalated: Resolution SLA breached (deadline was ${ticket.resolution_due_at || ticket.sla_deadline})`
            })
            
            if (escalationError) {
              console.error(`Failed to auto-escalate ticket ${ticket.id}:`, escalationError)
            } else if (escalationResult?.success) {
              console.log(`Successfully auto-escalated ticket ${ticket.id} to team ${targetTeam.team_name}`)
              autoEscalatedCount++
            } else {
              console.log(`Auto-escalation failed for ticket ${ticket.id}:`, escalationResult?.error)
            }
          } else {
            console.log(`No escalation targets available for ticket ${ticket.id}'s team`)
          }
        } catch (escalationError) {
          console.error(`Error during auto-escalation of ticket ${ticket.id}:`, escalationError)
        }
      }
      
      console.log(`Auto-escalation complete. Escalated ${autoEscalatedCount} tickets.`)
    }

    return new Response(
      JSON.stringify({
        success: true,
        thresholds_used: thresholds,
        auto_escalation_enabled: autoEscalationEnabled,
        summary: {
          total_active_tickets: tickets?.length || 0,
          response_breached: responseBreachedTickets.length,
          response_at_risk: responseAtRiskTickets.length,
          resolution_breached: resolutionBreachedTickets.length,
          resolution_critical: resolutionCriticalTickets.length,
          resolution_warning: resolutionWarningTickets.length,
          auto_escalated: autoEscalatedCount,
          on_track: (tickets?.length || 0) - resolutionBreachedTickets.length - resolutionCriticalTickets.length - resolutionWarningTickets.length
        },
        sla_statuses: slaStatuses,
        breached_tickets: {
          response: responseBreachedTickets.map(t => ({
            id: t.id,
            title: t.title,
            assignee: t.assignee?.name,
            deadline: t.response_due_at,
            minutes_overdue: t.overdue_minutes
          })),
          resolution: resolutionBreachedTickets.map(t => ({
            id: t.id,
            title: t.title,
            assignee: t.assignee?.name,
            customer: t.customer?.name,
            priority: t.priority?.name,
            deadline: t.resolution_due_at || t.sla_deadline,
            hours_overdue: Math.floor(Math.abs((new Date(t.resolution_due_at || t.sla_deadline).getTime() - new Date().getTime()) / (1000 * 60 * 60)))
          }))
        },
        at_risk_tickets: {
          response: responseAtRiskTickets.map(t => ({
            id: t.id,
            title: t.title,
            assignee: t.assignee?.name,
            deadline: t.response_due_at,
            minutes_remaining: t.time_remaining_minutes
          })),
          resolution_critical: resolutionCriticalTickets.map(t => ({
            id: t.id,
            title: t.title,
            assignee: t.assignee?.name,
            deadline: t.resolution_due_at || t.sla_deadline,
            minutes_remaining: Math.floor((new Date(t.resolution_due_at || t.sla_deadline).getTime() - new Date().getTime()) / (1000 * 60))
          })),
          resolution_warning: resolutionWarningTickets.map(t => ({
            id: t.id,
            title: t.title,
            assignee: t.assignee?.name,
            deadline: t.resolution_due_at || t.sla_deadline,
            minutes_remaining: Math.floor((new Date(t.resolution_due_at || t.sla_deadline).getTime() - new Date().getTime()) / (1000 * 60))
          }))
        }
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
        const deadline = calculateDeadlineWithBusinessHours(ticket.created_at, ticket.priority.sla_hours, null)
        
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
        response_due_at, resolution_due_at,
        priority:ticket_priorities(name, level, response_time_hours, resolution_time_hours)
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

    const now = new Date()
    
    // =========================================================
    // RESPONSE SLA STATUS (uses response_due_at from DB)
    // =========================================================
    let responseSlaStatus: 'pending' | 'met' | 'missed' | 'warning' = 'pending'
    let responseTimeRemainingMinutes: number | null = null
    
    if (ticket.first_response_at) {
      // First response already made - check if it was within deadline
      if (ticket.response_due_at) {
        const responseDeadline = new Date(ticket.response_due_at)
        const responseTime = new Date(ticket.first_response_at)
        responseSlaStatus = responseTime <= responseDeadline ? 'met' : 'missed'
      } else {
        responseSlaStatus = 'met' // No deadline set, assume met
      }
    } else if (ticket.response_due_at) {
      // No response yet - check if still within deadline
      const responseDeadline = new Date(ticket.response_due_at)
      responseTimeRemainingMinutes = Math.floor((responseDeadline.getTime() - now.getTime()) / (1000 * 60))
      
      if (responseTimeRemainingMinutes < 0) {
        responseSlaStatus = 'missed'
      } else if (responseTimeRemainingMinutes <= 30) { // Warning if less than 30 min
        responseSlaStatus = 'warning'
      }
    }
    
    // =========================================================
    // RESOLUTION SLA STATUS (uses resolution_due_at from DB)
    // =========================================================
    const resolutionDeadline = ticket.resolution_due_at || ticket.sla_deadline
    let resolutionSlaStatus: 'on_track' | 'warning' | 'critical' | 'breached' | 'met' = 'on_track'
    let resolutionTimeRemainingMinutes: number | null = null
    
    if (resolutionDeadline) {
      const deadline = new Date(resolutionDeadline)
      resolutionTimeRemainingMinutes = Math.floor((deadline.getTime() - now.getTime()) / (1000 * 60))
      
      if (ticket.resolved_at) {
        const resolvedTime = new Date(ticket.resolved_at)
        resolutionSlaStatus = resolvedTime <= deadline ? 'met' : 'breached'
      } else if (resolutionTimeRemainingMinutes < 0) {
        resolutionSlaStatus = 'breached'
      } else {
        // Calculate percentage elapsed for warning/critical thresholds
        const created = new Date(ticket.created_at)
        const totalMinutes = (deadline.getTime() - created.getTime()) / (1000 * 60)
        const elapsedMinutes = (now.getTime() - created.getTime()) / (1000 * 60)
        const percentElapsed = (elapsedMinutes / totalMinutes) * 100
        
        if (percentElapsed >= DEFAULT_THRESHOLDS.critical_percent) {
          resolutionSlaStatus = 'critical'
        } else if (percentElapsed >= DEFAULT_THRESHOLDS.warning_percent) {
          resolutionSlaStatus = 'warning'
        }
      }
    }

    // Build dual SLA response
    const dualSlaStatus: DualSLAStatus = {
      response: {
        deadline: ticket.response_due_at,
        status: responseSlaStatus,
        time_remaining_minutes: responseTimeRemainingMinutes,
        first_response_at: ticket.first_response_at
      },
      resolution: {
        deadline: resolutionDeadline,
        status: resolutionSlaStatus,
        time_remaining_minutes: resolutionTimeRemainingMinutes
      }
    }

    return new Response(
      JSON.stringify({
        success: true,
        ticket_id: ticket.id,
        title: ticket.title,
        status: ticket.status,
        priority: ticket.priority?.name,
        
        // Dual SLA status (new format)
        sla: dualSlaStatus,
        
        // Legacy fields for backward compatibility
        sla_status: resolutionSlaStatus,
        sla_deadline: resolutionDeadline,
        time_remaining_minutes: resolutionTimeRemainingMinutes,
        time_remaining_hours: resolutionTimeRemainingMinutes ? Math.floor(resolutionTimeRemainingMinutes / 60) : null,
        is_breached: resolutionSlaStatus === 'breached' || responseSlaStatus === 'missed',
        breach_severity: resolutionTimeRemainingMinutes && resolutionTimeRemainingMinutes < 0 
          ? Math.floor(Math.abs(resolutionTimeRemainingMinutes) / 60) 
          : 0,
        
        // Detailed response SLA
        response_sla: {
          status: responseSlaStatus,
          deadline: ticket.response_due_at,
          first_response_at: ticket.first_response_at,
          time_remaining_minutes: responseTimeRemainingMinutes,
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

// Map day number (0=Sunday) to day name for working_hours lookup
const DAY_NAMES = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'] as const

// Get working hours for a specific day from enhanced or legacy settings
function getWorkingHoursForDay(
  dayNum: number, 
  settings: BusinessSettings
): { enabled: boolean; start: string; end: string } | null {
  const dayName = DAY_NAMES[dayNum] as keyof EnhancedWorkingHours
  
  // Try enhanced working_hours first
  if (settings.working_hours && settings.working_hours[dayName]) {
    const dayConfig = settings.working_hours[dayName]!
    return {
      enabled: dayConfig.enabled,
      start: dayConfig.start,
      end: dayConfig.end
    }
  }
  
  // Fall back to legacy working_days array
  if (settings.working_days && settings.working_hours_start && settings.working_hours_end) {
    return {
      enabled: settings.working_days.includes(dayNum),
      start: settings.working_hours_start,
      end: settings.working_hours_end
    }
  }
  
  return null
}

// Get holiday dates as array of YYYY-MM-DD strings
function getHolidayDates(settings: BusinessSettings): string[] {
  // Try enhanced holidays array first
  if (settings.holidays && Array.isArray(settings.holidays)) {
    return settings.holidays.map(h => h.date)
  }
  
  // Fall back to legacy holiday_dates array
  if (settings.holiday_dates && Array.isArray(settings.holiday_dates)) {
    return settings.holiday_dates
  }
  
  return []
}

function calculateDeadlineWithBusinessHours(
  createdAt: string, 
  slaHours: number,
  settings: BusinessSettings | null
): string {
  const created = new Date(createdAt)
  
  // If no business settings, use simple calculation
  if (!settings) {
    const deadline = new Date(created.getTime() + (slaHours * 60 * 60 * 1000))
    return deadline.toISOString()
  }

  const holidayDates = getHolidayDates(settings)
  
  let deadline = new Date(created)
  let remainingMinutes = slaHours * 60
  let iterations = 0
  const maxIterations = 365 * 24 * 60 // Prevent infinite loops

  while (remainingMinutes > 0 && iterations < maxIterations) {
    iterations++
    const currentDay = deadline.getDay()
    const currentDateStr = deadline.toISOString().split('T')[0]
    
    // Get working hours for current day
    const dayConfig = getWorkingHoursForDay(currentDay, settings)
    
    // If no config or day is disabled, move to next day
    if (!dayConfig || !dayConfig.enabled) {
      deadline.setDate(deadline.getDate() + 1)
      deadline.setHours(0, 0, 0, 0)
      continue
    }
    
    // Check if current date is a holiday
    if (holidayDates.includes(currentDateStr)) {
      deadline.setDate(deadline.getDate() + 1)
      deadline.setHours(0, 0, 0, 0)
      continue
    }
    
    // Parse working hours for this day
    const [startHour, startMin] = dayConfig.start.split(':').map(Number)
    const [endHour, endMin] = dayConfig.end.split(':').map(Number)
    
    const currentHour = deadline.getHours()
    const currentMin = deadline.getMinutes()
    const currentTimeMinutes = currentHour * 60 + currentMin
    const startTimeMinutes = startHour * 60 + startMin
    const endTimeMinutes = endHour * 60 + endMin
    
    // If before business hours, move to start
    if (currentTimeMinutes < startTimeMinutes) {
      deadline.setHours(startHour, startMin, 0, 0)
      continue
    }
    
    // If after business hours, move to next day
    if (currentTimeMinutes >= endTimeMinutes) {
      deadline.setDate(deadline.getDate() + 1)
      deadline.setHours(0, 0, 0, 0)
      continue
    }
    
    // We're within business hours - calculate remaining time today
    const minutesLeftToday = endTimeMinutes - currentTimeMinutes
    
    if (remainingMinutes <= minutesLeftToday) {
      // Deadline is within today's business hours
      deadline = new Date(deadline.getTime() + remainingMinutes * 60 * 1000)
      remainingMinutes = 0
    } else {
      // Use up today's time and move to next day
      remainingMinutes -= minutesLeftToday
      deadline.setDate(deadline.getDate() + 1)
      deadline.setHours(0, 0, 0, 0)
    }
  }

  if (iterations >= maxIterations) {
    console.warn('calculateDeadlineWithBusinessHours: Max iterations reached, using simple calculation')
    return new Date(new Date(createdAt).getTime() + (slaHours * 60 * 60 * 1000)).toISOString()
  }

  return deadline.toISOString()
}


// Legacy function for backwards compatibility
function calculateDeadline(createdAt: string, slaHours: number): string {
  return calculateDeadlineWithBusinessHours(createdAt, slaHours, null)
}

function getTimeRemaining(deadline: string): number {
  const deadlineTime = new Date(deadline)
  const now = new Date()
  
  return Math.floor((deadlineTime.getTime() - now.getTime()) / (1000 * 60))
}

