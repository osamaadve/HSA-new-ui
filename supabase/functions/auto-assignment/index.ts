import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

interface AssignmentRequest {
  ticket_id: string
  assignment_method?: 'round_robin' | 'load_balanced' | 'skill_based' | 'manual'
  preferred_assignee_id?: string
  team_id?: string
  tenant_schema?: string  // For fetching category default_team_id
  force_assign?: boolean  // Override team's auto_assign_on_receive setting
}

interface TeamEscalationSettings {
  allow_agent_escalation: boolean
  allowed_target_teams: string[]
  require_manager_approval: boolean
  auto_assign_on_receive: boolean
  notify_on_incoming_escalation: string[]
}

interface Agent {
  id: string
  name: string
  team_id: string
  role: string
  status: string
  settings: any
  current_tickets: number
  max_tickets: number
  specialization: string[]
  last_assigned: string | null
}

serve(async (req) => {
  // Handle CORS preflight requests
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const { ticket_id, assignment_method = 'round_robin', preferred_assignee_id, team_id, tenant_schema, force_assign = false }: AssignmentRequest = await req.json()
    
    if (!ticket_id) {
      return new Response(
        JSON.stringify({ error: 'ticket_id is required' }),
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

    // Get ticket details with category's default_team_id and team escalation settings
    const { data: ticket, error: ticketError } = await supabaseAdmin
      .from('tickets')
      .select(`
        id, title, description, status, customer_id, team_id, category_id,
        priority:ticket_priorities(name, level, sla_hours, response_time_hours, resolution_time_hours),
        category:ticket_categories(id, name, description, default_team_id),
        team:teams(id, name, escalation_settings, manager_id),
        assignee_id,
        escalated_from_team_id,
        escalation_count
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

    // If ticket is already assigned, return current assignment
    if (ticket.assignee_id) {
      return new Response(
        JSON.stringify({
          success: true,
          message: 'Ticket already assigned',
          assignment: {
            ticket_id: ticket.id,
            assignee_id: ticket.assignee_id,
            method: 'existing',
            assigned_at: new Date().toISOString()
          }
        }),
        { 
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        }
      )
    }

    // For escalated tickets, check if team wants auto-assign (Task 2.2)
    if (ticket.escalated_from_team_id && ticket.team && !force_assign) {
      const escalationSettings = ticket.team.escalation_settings as TeamEscalationSettings | null
      
      if (escalationSettings && !escalationSettings.auto_assign_on_receive) {
        console.log(`Escalated ticket ${ticket_id}: team ${ticket.team.name} has auto_assign_on_receive=false, leaving in queue`)
        
        return new Response(
          JSON.stringify({
            success: true,
            message: 'Escalated ticket left in queue per team settings',
            assignment: null,
            reason: 'Team has auto_assign_on_receive disabled for escalated tickets',
            team_id: ticket.team.id,
            team_name: ticket.team.name,
            escalated_from_team_id: ticket.escalated_from_team_id
          }),
          { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
      }
    }

    // Handle manual assignment
    if (assignment_method === 'manual' && preferred_assignee_id) {
      // Verify the assignee exists and can take the ticket
      const { data: assignee, error: assigneeError } = await supabaseAdmin
        .from('users')
        .select('id, name, role, status, team_id, settings')
        .eq('id', preferred_assignee_id)
        .eq('status', 'active')
        .in('role', ['support_agent', 'support_manager', 'system_admin'])
        .single()

      if (assigneeError || !assignee) {
        return new Response(
          JSON.stringify({ 
            error: 'Invalid assignee',
            message: 'The specified assignee is not available or does not have permission to handle tickets'
          }),
          { 
            status: 400, 
            headers: { ...corsHeaders, 'Content-Type': 'application/json' }
          }
        )
      }

      // Check assignee's current workload
      const { data: currentTickets } = await supabaseAdmin
        .from('tickets')
        .select('id')
        .eq('assignee_id', preferred_assignee_id)
        .in('status', ['open', 'in_progress', 'pending'])

      const currentWorkload = currentTickets?.length || 0
      const maxTickets = assignee.settings?.max_tickets_per_agent || 20

      if (currentWorkload >= maxTickets) {
        return new Response(
          JSON.stringify({
            error: 'Assignee at capacity',
            message: `${assignee.name} has reached their maximum ticket capacity (${maxTickets})`
          }),
          { 
            status: 400, 
            headers: { ...corsHeaders, 'Content-Type': 'application/json' }
          }
        )
      }

      // Assign the ticket
      const { error: assignError } = await supabaseAdmin
        .from('tickets')
        .update({
          assignee_id: preferred_assignee_id,
          team_id: assignee.team_id,
          status: 'in_progress',
          assigned_at: new Date().toISOString()
        })
        .eq('id', ticket_id)

      if (assignError) {
        return new Response(
          JSON.stringify({ 
            error: 'Assignment failed',
            details: assignError.message 
          }),
          { 
            status: 500, 
            headers: { ...corsHeaders, 'Content-Type': 'application/json' }
          }
        )
      }

      return new Response(
        JSON.stringify({
          success: true,
          message: 'Ticket assigned successfully',
          assignment: {
            ticket_id: ticket.id,
            assignee_id: preferred_assignee_id,
            assignee_name: assignee.name,
            team_id: assignee.team_id,
            method: 'manual',
            assigned_at: new Date().toISOString()
          }
        }),
        { 
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        }
      )
    }

    // Get available agents for automatic assignment
    // Priority: explicit team_id > ticket.team_id > category.default_team_id
    let targetTeamId = team_id || ticket.team_id
    
    // If no team specified, try to get from category's default_team_id
    if (!targetTeamId && ticket.category?.default_team_id) {
      targetTeamId = ticket.category.default_team_id
      console.log(`Using category default_team_id: ${targetTeamId}`)
      
      // Update ticket with the category's default team
      await supabaseAdmin
        .from('tickets')
        .update({ team_id: targetTeamId })
        .eq('id', ticket_id)
    }

    let agentsQuery = supabaseAdmin
      .from('users')
      .select('id, name, role, status, team_id, settings, last_login')
      .eq('status', 'active')
      .in('role', ['support_agent', 'support_manager'])

    if (targetTeamId) {
      agentsQuery = agentsQuery.eq('team_id', targetTeamId)
    }

    const { data: availableAgents, error: agentsError } = await agentsQuery

    if (agentsError || !availableAgents || availableAgents.length === 0) {
      return new Response(
        JSON.stringify({ 
          error: 'No available agents',
          message: 'No agents are available to handle this ticket'
        }),
        { 
          status: 404, 
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        }
      )
    }

    // Get current workload for each agent
    const agentIds = availableAgents.map(agent => agent.id)
    const { data: workloadData } = await supabaseAdmin
      .from('tickets')
      .select('assignee_id')
      .in('assignee_id', agentIds)
      .in('status', ['open', 'in_progress', 'pending'])

    const workloadMap = workloadData?.reduce((acc, ticket) => {
      acc[ticket.assignee_id] = (acc[ticket.assignee_id] || 0) + 1
      return acc
    }, {} as Record<string, number>) || {}

    // Build agent objects with current workload
    const agents: Agent[] = availableAgents.map(agent => ({
      id: agent.id,
      name: agent.name,
      team_id: agent.team_id,
      role: agent.role,
      status: agent.status,
      settings: agent.settings || {},
      current_tickets: workloadMap[agent.id] || 0,
      max_tickets: agent.settings?.max_tickets_per_agent || 20,
      specialization: agent.settings?.specialization || [],
      last_assigned: agent.settings?.last_assigned || null
    }))

    // Filter out agents at capacity
    const availableAgentsFiltered = agents.filter(agent => 
      agent.current_tickets < agent.max_tickets
    )

    if (availableAgentsFiltered.length === 0) {
      return new Response(
        JSON.stringify({
          error: 'All agents at capacity',
          message: 'All available agents are currently at their maximum capacity'
        }),
        { 
          status: 503, 
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        }
      )
    }

    let selectedAgent: Agent | null = null

    // Apply assignment algorithm
    switch (assignment_method) {
      case 'load_balanced':
        // Select agent with lowest current workload
        selectedAgent = availableAgentsFiltered.reduce((min, agent) =>
          agent.current_tickets < min.current_tickets ? agent : min
        )
        break

      case 'skill_based':
        // Match agent specialization with ticket category
        const categoryName = ticket.category?.name?.toLowerCase()
        const skilledAgents = availableAgentsFiltered.filter(agent =>
          agent.specialization.some(skill => 
            skill.toLowerCase().includes(categoryName) || 
            categoryName?.includes(skill.toLowerCase())
          )
        )

        if (skilledAgents.length > 0) {
          // Among skilled agents, choose the one with lowest workload
          selectedAgent = skilledAgents.reduce((min, agent) =>
            agent.current_tickets < min.current_tickets ? agent : min
          )
        } else {
          // Fall back to load balanced if no skilled agent available
          selectedAgent = availableAgentsFiltered.reduce((min, agent) =>
            agent.current_tickets < min.current_tickets ? agent : min
          )
        }
        break

      case 'round_robin':
      default:
        // Select agent who was assigned longest ago (or never)
        selectedAgent = availableAgentsFiltered.reduce((oldest, agent) => {
          if (!oldest.last_assigned && !agent.last_assigned) {
            return agent // If both never assigned, prefer current
          }
          if (!oldest.last_assigned) return oldest // Prefer never assigned
          if (!agent.last_assigned) return agent // Prefer never assigned
          
          return new Date(agent.last_assigned) < new Date(oldest.last_assigned) 
            ? agent : oldest
        })
        break
    }

    if (!selectedAgent) {
      return new Response(
        JSON.stringify({
          error: 'Assignment algorithm failed',
          message: 'Could not select an appropriate agent'
        }),
        { 
          status: 500, 
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        }
      )
    }

    // Assign the ticket
    const assignmentTime = new Date().toISOString()
    
    const { error: assignError } = await supabaseAdmin
      .from('tickets')
      .update({
        assignee_id: selectedAgent.id,
        team_id: selectedAgent.team_id,
        status: ticket.status === 'open' ? 'in_progress' : ticket.status,
        assigned_at: assignmentTime
      })
      .eq('id', ticket_id)

    if (assignError) {
      return new Response(
        JSON.stringify({ 
          error: 'Assignment failed',
          details: assignError.message 
        }),
        { 
          status: 500, 
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        }
      )
    }

    // Update agent's last assigned timestamp
    await supabaseAdmin
      .from('users')
      .update({
        settings: {
          ...selectedAgent.settings,
          last_assigned: assignmentTime
        }
      })
      .eq('id', selectedAgent.id)

    // Log assignment in audit trail
    try {
      await supabaseAdmin
        .from('audit_logs')
        .insert({
          tenant_id: '00000000-0000-0000-0000-000000000000', // Will be set by tenant context
          schema_name: 'current_tenant',
          action: 'UPDATE',
          table_name: 'tickets',
          record_id: ticket_id,
          changes: {
            action: 'auto_assignment',
            assignee_id: selectedAgent.id,
            assignee_name: selectedAgent.name,
            method: assignment_method,
            workload_before: selectedAgent.current_tickets,
            assigned_at: assignmentTime
          }
        })
    } catch (auditError) {
      console.error('Failed to log assignment:', auditError)
    }

    return new Response(
      JSON.stringify({
        success: true,
        message: 'Ticket assigned automatically',
        assignment: {
          ticket_id: ticket.id,
          ticket_title: ticket.title,
          assignee_id: selectedAgent.id,
          assignee_name: selectedAgent.name,
          team_id: selectedAgent.team_id,
          method: assignment_method,
          assigned_at: assignmentTime,
          agent_workload: selectedAgent.current_tickets + 1,
          agent_capacity: selectedAgent.max_tickets
        }
      }),
      { 
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      }
    )

  } catch (error) {
    console.error('Unexpected error in auto-assignment:', error)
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
