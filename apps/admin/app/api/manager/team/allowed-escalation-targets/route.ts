import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase'
import { withManagerContext } from '@/lib/api/with-schema-context'

// =====================================================
// Manager Allowed Escalation Targets API
// =====================================================
// GET /api/manager/team/allowed-escalation-targets - Get admin-allowed targets for a team
// Uses RPC function for proper tenant schema access
// =====================================================

export const GET = withManagerContext(async (
  request: NextRequest,
  context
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

    // Get global escalation settings using manager-appropriate RPC
    const { data: globalData, error: globalError } = await supabase.rpc(
      'get_global_escalation_settings',
      { tenant_id_param: context.tenantId }
    )

    if (globalError) {
      console.error('Error fetching global escalation settings:', globalError)
      return NextResponse.json(
        { error: 'Failed to fetch global settings' },
        { status: 500 }
      )
    }

    // Extract allowed targets from admin matrix for this team
    const globalSettings = globalData?.settings || {}
    const matrix = globalSettings?.allowed_escalation_matrix || { allowed_paths: [] }
    const allowedPaths = matrix.allowed_paths || []

    // Find paths where 'from' matches our team
    const allowedTargetIds: string[] = []
    for (const path of allowedPaths) {
      if (path.from === teamId) {
        allowedTargetIds.push(...(path.to || []))
      }
    }

    // Get team details for allowed targets using RPC
    if (allowedTargetIds.length === 0) {
      return NextResponse.json({
        success: true,
        source_team_id: teamId,
        allowed_targets: [],
        total_admin_allowed: 0,
        message: 'No escalation paths defined by admin for this team'
      })
    }

    // Get all teams from tenant
    const { data: teamsData, error: teamsError } = await supabase.rpc(
      'admin_get_tenant_teams',
      {
        tenant_id_param: context.tenantId,
        limit_param: 100,
        offset_param: 0,
        search_param: null,
        status_filter: true
      }
    )

    if (teamsError) {
      console.error('Error fetching teams:', teamsError)
      return NextResponse.json(
        { error: 'Failed to fetch teams' },
        { status: 500 }
      )
    }

    // Filter to only allowed targets
    const allTeams = teamsData?.teams || []
    const allowedTeams = allTeams
      .filter((team: { id: string; name: string; manager_name?: string; is_active: boolean }) =>
        allowedTargetIds.includes(team.id) && team.id !== teamId
      )
      .map((team: { id: string; name: string; manager_name?: string; is_active: boolean }) => ({
        id: team.id,
        name: team.name,
        manager_name: team.manager_name,
        is_active: team.is_active
      }))

    return NextResponse.json({
      success: true,
      source_team_id: teamId,
      allowed_targets: allowedTeams,
      total_admin_allowed: allowedTargetIds.length,
      message: allowedTargetIds.length === 0
        ? 'No escalation paths defined by admin for this team'
        : undefined
    })

  } catch (error) {
    console.error('Get allowed escalation targets API error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
})
