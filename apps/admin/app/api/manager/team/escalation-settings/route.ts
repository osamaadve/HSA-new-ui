import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase'
import { withManagerContext } from '@/lib/api/with-schema-context'
import { z } from 'zod'

// =====================================================
// Manager Team Escalation Settings API
// =====================================================
// GET /api/manager/team/escalation-settings - Get my team's escalation settings
// PATCH /api/manager/team/escalation-settings - Update my team's escalation settings
// Uses PUBLIC wrapper RPCs with tenant_id parameter
// =====================================================

const updateTeamSettingsSchema = z.object({
  team_id: z.string().uuid('Team ID is required'),
  allow_agent_escalation: z.boolean().optional(),
  allowed_target_teams: z.array(z.string().uuid()).optional(),
  require_manager_approval: z.boolean().optional(),
  auto_assign_on_receive: z.boolean().optional(),
  notify_on_incoming_escalation: z.array(z.enum(['manager', 'all_agents'])).optional(),
  // Team-level escalation limits (added to support full settings panel)
  max_escalations_per_ticket: z.number().int().min(1).max(10).nullable().optional(),
  escalation_cooldown_minutes: z.number().int().min(0).max(1440).nullable().optional()
})

export const GET = withManagerContext(async (
  request: NextRequest,
  context: any
) => {
  try {
    if (!context.tenantId) {
      return NextResponse.json(
        { error: 'Tenant context required' },
        { status: 400 }
      )
    }

    // Extract team ID from query params
    const { searchParams } = new URL(request.url)
    const teamId = searchParams.get('team_id')

    if (!teamId) {
      return NextResponse.json(
        { error: 'Team ID is required' },
        { status: 400 }
      )
    }

    // Use server client with user's session for RPC call
    const supabase = await createSupabaseServerClient()

    // Call the PUBLIC wrapper RPC with tenant_id parameter
    const { data, error } = await supabase.rpc('get_team_escalation_settings', {
      tenant_id_param: context.tenantId,
      p_team_id: teamId
    })

    if (error) {
      console.error('Error getting team escalation settings:', error)
      return NextResponse.json(
        { error: 'Failed to get team escalation settings', details: error.message },
        { status: 500 }
      )
    }

    if (data && !data.success) {
      const statusCode = data.error?.includes('permission') ? 403 : 400
      return NextResponse.json(
        { error: data.error || 'Failed to get team escalation settings' },
        { status: statusCode }
      )
    }

    return NextResponse.json({
      success: true,
      team_id: data?.team_id,
      team_name: data?.team_name,
      manager_id: data?.manager_id,
      settings: data?.settings || {}
    })

  } catch (error) {
    console.error('Get team escalation settings API error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
})

export const PATCH = withManagerContext(async (
  request: NextRequest,
  context: any
) => {
  try {
    if (!context.tenantId) {
      return NextResponse.json(
        { error: 'Tenant context required' },
        { status: 400 }
      )
    }

    // Parse and validate request body
    const body = await request.json().catch(() => ({}))
    const validation = updateTeamSettingsSchema.safeParse(body)

    if (!validation.success) {
      return NextResponse.json(
        { error: 'Validation failed', details: validation.error.flatten() },
        { status: 400 }
      )
    }

    const { team_id, ...settingsToUpdate } = validation.data

    // Use server client with user's session for RPC call
    const supabase = await createSupabaseServerClient()

    // Call the PUBLIC wrapper RPC with tenant_id parameter
    const { data, error } = await supabase.rpc('update_team_escalation_settings', {
      tenant_id_param: context.tenantId,
      p_team_id: team_id,
      p_settings: settingsToUpdate
    })

    if (error) {
      console.error('Error updating team escalation settings:', error)
      return NextResponse.json(
        { error: 'Failed to update team escalation settings', details: error.message },
        { status: 500 }
      )
    }

    if (data && !data.success) {
      const statusCode = data.error?.includes('permission') ? 403 : 400
      return NextResponse.json(
        { error: data.error || 'Failed to update team escalation settings' },
        { status: statusCode }
      )
    }

    console.log('⚙️ Team escalation settings updated by manager:', {
      tenantId: context.tenantId,
      teamId: team_id,
      updates: Object.keys(settingsToUpdate),
      targetsFiltered: data?.targets_filtered
    })

    return NextResponse.json({
      success: true,
      message: data?.message || 'Team escalation settings updated successfully',
      targets_filtered: data?.targets_filtered || false
    })

  } catch (error) {
    console.error('Update team escalation settings API error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
})
