import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseAdminClient } from '@/lib/supabase'
import { withManagerContext } from '@/lib/api/with-schema-context'

// =====================================================
// Get Admin-Allowed Escalation Targets for a Team
// =====================================================
// Returns the teams that the admin matrix allows this team to escalate to
// Manager can only select from this subset

export const GET = withManagerContext(async (
  request: NextRequest,
  context
) => {
  try {
    const supabase = createSupabaseAdminClient()

    // Extract team ID from URL
    const url = new URL(request.url)
    const pathParts = url.pathname.split('/')
    // URL is /api/admin/tenants/[id]/teams/[teamId]/allowed-escalation-targets
    const teamId = pathParts[pathParts.length - 2]
    const tenantId = context.tenantId

    if (!tenantId || !teamId) {
      return NextResponse.json(
        { error: 'Tenant context and team ID required' },
        { status: 400 }
      )
    }

    // Get global escalation settings to get the admin matrix
    const { data: globalSettings, error: globalError } = await supabase.rpc(
      'admin_get_tenant_escalation_settings',
      { tenant_id_param: tenantId }
    )

    if (globalError) {
      console.error('Error fetching global escalation settings:', globalError)
      return NextResponse.json(
        { error: 'Failed to fetch global settings' },
        { status: 500 }
      )
    }

    // Extract allowed targets from admin matrix for this team
    const matrix = globalSettings?.settings?.allowed_escalation_matrix || { allowed_paths: [] }
    const allowedPaths = matrix.allowed_paths || []
    
    // Find paths where 'from' matches our team
    const allowedTargetIds: string[] = []
    for (const path of allowedPaths) {
      if (path.from === teamId) {
        allowedTargetIds.push(...(path.to || []))
      }
    }

    // Get team details for allowed targets
    const { data: teamsData, error: teamsError } = await supabase.rpc(
      'admin_get_tenant_teams',
      { 
        p_tenant_id: tenantId,
        p_limit: 100,
        p_offset: 0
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
      .filter((team: { id: string; is_active: boolean }) => 
        allowedTargetIds.includes(team.id) && team.id !== teamId
      )
      .map((team: { id: string; name: string; manager?: { full_name: string }; is_active: boolean }) => ({
        id: team.id,
        name: team.name,
        manager_name: team.manager?.full_name,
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
