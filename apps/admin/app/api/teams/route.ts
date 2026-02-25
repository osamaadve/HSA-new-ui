import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase'
import { 
  withAuthenticatedContext,
  withManagerContext 
} from '@/lib/api/with-schema-context'

// =====================================================
// Teams API using Database Functions
// =====================================================
// Uses: list_teams(), create_team(), update_team(), delete_team()
// Benefits: Audit logging, validation, schema isolation
// =====================================================

// GET /api/teams - List teams with filtering and pagination
export const GET = withAuthenticatedContext(async (request, context) => {
  try {
    const supabase = await createSupabaseServerClient()

    // Parse query parameters
    const { searchParams } = new URL(request.url)
    const page = parseInt(searchParams.get('page') || '1')
    const limit = Math.min(parseInt(searchParams.get('limit') || '50'), 100)

    const search = searchParams.get('search')
    const isActive = searchParams.get('is_active')
    const sortBy = searchParams.get('sortBy') || 'created_at'
    const sortOrder = searchParams.get('sortOrder') || 'desc'

    // Call RPC function
    const { data, error } = await supabase.rpc('list_teams', {
      p_tenant_id: context.tenantId,
      p_filters: {
        search: search || null,
        is_active: isActive ? (isActive === 'true') : null,
        sortBy,
        sortOrder
      },
      p_pagination: {
        page,
        limit
      }
    })

    if (error) {
      console.error('Database error:', error)
      return NextResponse.json(
        { error: 'Failed to fetch teams' },
        { status: 500 }
      )
    }

    const teams = data || []
    const total = teams.length > 0 ? teams[0].total_count : 0
    const hasMore = (page * limit) < total

    return NextResponse.json({
      data: teams.map(({ total_count, ...team }: { total_count: number; [key: string]: unknown }) => team),
      meta: {
        total,
        page,
        limit,
        hasMore,
        totalPages: Math.ceil(total / limit)
      }
    })

  } catch (error) {
    console.error('API Error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
})

// POST /api/teams - Create new team (managers and above)
export const POST = withManagerContext(async (request, context) => {
  try {
    const supabase = await createSupabaseServerClient()

    const body = await request.json()
    const {
      name,
      description,
      settings = {
        distribution_method: 'round_robin',
        max_tickets_per_agent: 20,
        auto_assign: true,
        working_hours: {
          start: '09:00',
          end: '17:00',
          timezone: 'UTC'
        }
      }
    } = body

    // Basic validation
    if (!name || name.trim().length < 2) {
      return NextResponse.json(
        { error: 'Team name must be at least 2 characters long' },
        { status: 400 }
      )
    }

    // Call RPC function
    const { data, error } = await supabase.rpc('create_team', {
      p_tenant_id: context.tenantId,
      p_team_data: {
        name: name.trim(),
        description: description?.trim() || null,
        settings: {
          ...settings,
          created_by: context.userId,
          tenant_id: context.tenantId
        }
      },
      p_user_id: context.userId
    })

    if (error) {
      console.error('Database error:', error)
      // Handle specific errors
      if (error.message?.includes('already exists')) {
        return NextResponse.json(
          { error: 'Team name already exists' },
          { status: 409 }
        )
      }
      return NextResponse.json(
        { error: 'Failed to create team' },
        { status: 500 }
      )
    }

    return NextResponse.json({ data }, { status: 201 })

  } catch (error) {
    console.error('API Error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
})

// PATCH /api/teams - Bulk update teams (managers and above)
// Note: For bulk operations, we call update_team for each ID
export const PATCH = withManagerContext(async (request, context) => {
  try {
    const supabase = await createSupabaseServerClient()

    const body = await request.json()
    const { team_ids, updates } = body

    if (!team_ids || !Array.isArray(team_ids) || team_ids.length === 0) {
      return NextResponse.json(
        { error: 'team_ids array is required' },
        { status: 400 }
      )
    }

    if (!updates || Object.keys(updates).length === 0) {
      return NextResponse.json(
        { error: 'updates object is required' },
        { status: 400 }
      )
    }

    // Validate updates (only allowed fields)
    const allowedFields = ['name', 'description', 'settings', 'is_active']
    const validUpdates: Record<string, unknown> = {}

    Object.keys(updates).forEach(key => {
      if (allowedFields.includes(key)) {
        validUpdates[key] = updates[key]
      }
    })

    if (Object.keys(validUpdates).length === 0) {
      return NextResponse.json(
        { error: 'No valid updates provided' },
        { status: 400 }
      )
    }

    // Update each team using RPC
    const results = await Promise.all(
      team_ids.map(async (teamId) => {
        const { data, error } = await supabase.rpc('update_team', {
          p_tenant_id: context.tenantId,
          p_team_id: teamId,
          p_updates: validUpdates,
          p_user_id: context.userId
        })
        return { teamId, data, error }
      })
    )

    // Check for errors
    const errors = results.filter(r => r.error)
    if (errors.length > 0) {
      console.error('Some updates failed:', errors)
      return NextResponse.json(
        { 
          error: 'Some teams failed to update',
          details: errors.map(e => ({ teamId: e.teamId, error: e.error?.message || 'Unknown error' }))
        },
        { status: 500 }
      )
    }

    return NextResponse.json({
      data: results.map(r => r.data),
      message: `Updated ${results.length} teams`
    })

  } catch (error) {
    console.error('API Error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
})
