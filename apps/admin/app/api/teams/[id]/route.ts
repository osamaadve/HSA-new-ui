import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase'
import { 
  withAuthenticatedContext,
  withManagerContext,
  withSystemAdminContext,
  getRouteId
} from '@/lib/api/with-schema-context'

// =====================================================
// Teams Individual API using Database Functions
// =====================================================
// Uses: get_team(), update_team(), delete_team()
// Benefits: Audit logging, validation, schema isolation
// =====================================================

// GET /api/teams/[id] - Get team by ID
export const GET = withAuthenticatedContext(async (request, context, params) => {
  try {
    const supabase = await createSupabaseServerClient()
    const teamId = getRouteId(params)

    if (!teamId) {
      return NextResponse.json(
        { error: 'Team ID is required' },
        { status: 400 }
      )
    }

    // Call RPC function
    const { data, error } = await supabase.rpc('get_team', {
      p_tenant_id: context.tenantId,
      p_team_id: teamId
    })

    if (error) {
      console.error('Database error:', error)
      if (error.message?.includes('not found')) {
        return NextResponse.json(
          { error: 'Team not found' },
          { status: 404 }
        )
      }
      return NextResponse.json(
        { error: 'Failed to fetch team' },
        { status: 500 }
      )
    }

    return NextResponse.json({ data })

  } catch (error) {
    console.error('API Error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
})

// PATCH /api/teams/[id] - Update team (managers and above)
export const PATCH = withManagerContext(async (request, context, params) => {
  try {
    const supabase = await createSupabaseServerClient()
    const teamId = getRouteId(params)

    if (!teamId) {
      return NextResponse.json(
        { error: 'Team ID is required' },
        { status: 400 }
      )
    }

    const body = await request.json()
    const { name, description, settings, is_active } = body

    // Validate updates
    const allowedFields = ['name', 'description', 'settings', 'is_active']
    const updates: any = {}

    if (name !== undefined) updates.name = name
    if (description !== undefined) updates.description = description
    if (settings !== undefined) updates.settings = settings
    if (is_active !== undefined) updates.is_active = is_active

    if (Object.keys(updates).length === 0) {
      return NextResponse.json(
        { error: 'No valid updates provided' },
        { status: 400 }
      )
    }

    // Call RPC function
    const { data, error } = await supabase.rpc('update_team', {
      p_tenant_id: context.tenantId,
      p_team_id: teamId,
      p_updates: updates,
      p_user_id: context.userId
    })

    if (error) {
      console.error('Database error:', error)
      if (error.message?.includes('not found')) {
        return NextResponse.json(
          { error: 'Team not found' },
          { status: 404 }
        )
      }
      if (error.message?.includes('already exists')) {
        return NextResponse.json(
          { error: 'Team name already exists' },
          { status: 409 }
        )
      }
      return NextResponse.json(
        { error: 'Failed to update team' },
        { status: 500 }
      )
    }

    return NextResponse.json({ data })

  } catch (error) {
    console.error('API Error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
})

// DELETE /api/teams/[id] - Delete team (managers and above)
export const DELETE = withManagerContext(async (request, context, params) => {
  try {
    const supabase = await createSupabaseServerClient()
    const teamId = getRouteId(params)

    if (!teamId) {
      return NextResponse.json(
        { error: 'Team ID is required' },
        { status: 400 }
      )
    }

    // Call RPC function
    const { data, error } = await supabase.rpc('delete_team', {
      p_tenant_id: context.tenantId,
      p_team_id: teamId,
      p_user_id: context.userId
    })

    if (error) {
      console.error('Database error:', error)
      if (error.message?.includes('not found')) {
        return NextResponse.json(
          { error: 'Team not found' },
          { status: 404 }
        )
      }
      if (error.message?.includes('active members') || error.message?.includes('tickets')) {
        return NextResponse.json(
          { error: error.message },
          { status: 400 }
        )
      }
      return NextResponse.json(
        { error: 'Failed to delete team' },
        { status: 500 }
      )
    }

    return NextResponse.json({ data })

  } catch (error) {
    console.error('API Error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
})
