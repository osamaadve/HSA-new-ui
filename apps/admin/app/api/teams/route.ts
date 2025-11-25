import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase'
import { getAuthService } from '@/lib/auth'

// GET /api/teams - List teams with filtering and pagination
export async function GET(request: NextRequest) {
  try {
    const supabase = createSupabaseServerClient()
    const authService = getAuthService()
    
    const { user } = await authService.getSession()
    if (!user) {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401 }
      )
    }

    // Parse query parameters
    const { searchParams } = new URL(request.url)
    const page = parseInt(searchParams.get('page') || '1')
    const limit = Math.min(parseInt(searchParams.get('limit') || '50'), 100)
    const offset = (page - 1) * limit

    const search = searchParams.get('search')
    const isActive = searchParams.get('is_active')
    const sortBy = searchParams.get('sortBy') || 'created_at'
    const sortOrder = searchParams.get('sortOrder') || 'desc'

    // Build query
    let query = supabase
      .from('teams')
      .select(`
        id, name, description, settings, is_active, created_at, updated_at,
        members:users(count),
        active_tickets:tickets!tickets_team_id_fkey(count)
      `, { count: 'exact' })

    // Apply filters
    if (search) {
      query = query.or(`name.ilike.%${search}%,description.ilike.%${search}%`)
    }

    if (isActive !== null) {
      query = query.eq('is_active', isActive === 'true')
    }

    // Apply sorting
    const ascending = sortOrder === 'asc'
    query = query.order(sortBy, { ascending })

    // Apply pagination
    query = query.range(offset, offset + limit - 1)

    const { data: teams, error, count } = await query

    if (error) {
      console.error('Database error:', error)
      return NextResponse.json(
        { error: 'Failed to fetch teams' },
        { status: 500 }
      )
    }

    const hasMore = count ? (offset + limit) < count : false

    return NextResponse.json({
      data: teams,
      meta: {
        total: count || 0,
        page,
        limit,
        hasMore,
        totalPages: count ? Math.ceil(count / limit) : 0
      }
    })

  } catch (error) {
    console.error('API Error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}

// POST /api/teams - Create new team
export async function POST(request: NextRequest) {
  try {
    const supabase = createSupabaseServerClient()
    const authService = getAuthService()
    
    const { user } = await authService.getSession()
    if (!user) {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401 }
      )
    }

    // Check permissions
    if (!['system_admin', 'support_manager'].includes(user.role)) {
      return NextResponse.json(
        { error: 'Insufficient permissions' },
        { status: 403 }
      )
    }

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

    // Validation
    if (!name || name.trim().length < 2) {
      return NextResponse.json(
        { error: 'Team name must be at least 2 characters long' },
        { status: 400 }
      )
    }

    // Check if team name already exists
    const { data: existingTeam } = await supabase
      .from('teams')
      .select('id, name')
      .eq('name', name.trim())
      .single()

    if (existingTeam) {
      return NextResponse.json(
        { error: 'Team name already exists' },
        { status: 409 }
      )
    }

    // Create team
    const teamData = {
      name: name.trim(),
      description: description?.trim() || null,
      settings: {
        ...settings,
        created_by: user.id
      },
      is_active: true
    }

    const { data: newTeam, error } = await supabase
      .from('teams')
      .insert(teamData)
      .select(`
        id, name, description, settings, is_active, created_at
      `)
      .single()

    if (error) {
      console.error('Database error:', error)
      return NextResponse.json(
        { error: 'Failed to create team' },
        { status: 500 }
      )
    }

    return NextResponse.json({ data: newTeam }, { status: 201 })

  } catch (error) {
    console.error('API Error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}

// PATCH /api/teams - Bulk update teams
export async function PATCH(request: NextRequest) {
  try {
    const supabase = createSupabaseServerClient()
    const authService = getAuthService()
    
    const { user } = await authService.getSession()
    if (!user) {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401 }
      )
    }

    if (!['system_admin', 'support_manager'].includes(user.role)) {
      return NextResponse.json(
        { error: 'Insufficient permissions' },
        { status: 403 }
      )
    }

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

    // Validate updates
    const allowedFields = ['name', 'description', 'settings', 'is_active']
    const validUpdates: any = {}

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

    validUpdates.updated_at = new Date().toISOString()

    // Perform bulk update
    const { data: updatedTeams, error } = await supabase
      .from('teams')
      .update(validUpdates)
      .in('id', team_ids)
      .select('id, name, is_active, updated_at')

    if (error) {
      console.error('Database error:', error)
      return NextResponse.json(
        { error: 'Failed to update teams' },
        { status: 500 }
      )
    }

    return NextResponse.json({
      data: updatedTeams,
      message: `Updated ${updatedTeams?.length || 0} teams`
    })

  } catch (error) {
    console.error('API Error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}
