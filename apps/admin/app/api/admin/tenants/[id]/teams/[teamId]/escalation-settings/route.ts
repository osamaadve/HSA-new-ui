import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase'
import { withManagerContext } from '@/lib/api/with-schema-context'
import { z } from 'zod'

// =====================================================
// Team Escalation Settings API
// =====================================================
// GET /api/admin/tenants/[id]/teams/[teamId]/escalation-settings - Get team escalation settings
// PATCH /api/admin/tenants/[id]/teams/[teamId]/escalation-settings - Update team escalation settings
// =====================================================

const updateTeamSettingsSchema = z.object({
  allow_agent_escalation: z.boolean().optional(),
  allowed_target_teams: z.array(z.string().uuid()).optional(),
  require_manager_approval: z.boolean().optional(),
  auto_assign_on_receive: z.boolean().optional(),
  notify_on_incoming_escalation: z.array(z.enum(['manager', 'all_agents'])).optional()
})

export const GET = withManagerContext(async (
  request: NextRequest,
  context: any
) => {
  try {
    const supabase = await createSupabaseServerClient()

    // Extract team ID from URL
    const url = new URL(request.url)
    const pathParts = url.pathname.split('/')
    // URL is /api/admin/tenants/[id]/teams/[teamId]/escalation-settings
    const teamId = pathParts[pathParts.length - 2]

    if (!context.tenantId || !teamId) {
      return NextResponse.json(
        { error: 'Tenant context and team ID required' },
        { status: 400 }
      )
    }

    // Call the get_team_escalation_settings RPC function
    const { data, error } = await supabase.rpc('get_team_escalation_settings', {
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
    const supabase = await createSupabaseServerClient()

    // Extract team ID from URL
    const url = new URL(request.url)
    const pathParts = url.pathname.split('/')
    // URL is /api/admin/tenants/[id]/teams/[teamId]/escalation-settings
    const teamId = pathParts[pathParts.length - 2]

    if (!context.tenantId || !teamId) {
      return NextResponse.json(
        { error: 'Tenant context and team ID required' },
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

    // Call the update_team_escalation_settings RPC function
    const { data, error } = await supabase.rpc('update_team_escalation_settings', {
      p_team_id: teamId,
      p_settings: validation.data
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

    console.log('⚙️ Team escalation settings updated:', {
      tenantId: context.tenantId,
      teamId,
      updates: Object.keys(validation.data),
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
