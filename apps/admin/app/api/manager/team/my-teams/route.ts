import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase'
import { withManagerContext } from '@/lib/api/with-schema-context'

// =====================================================
// Manager My Teams API
// =====================================================
// GET /api/manager/team/my-teams - Get teams the current manager manages
// =====================================================

export const GET = withManagerContext(async (
  request: NextRequest,
  context: any
) => {
  try {
    const supabase = await createSupabaseServerClient()

    if (!context.tenantId) {
      return NextResponse.json(
        { error: 'Tenant context required' },
        { status: 400 }
      )
    }

    // Get current user
    const { data: { user: authUser } } = await supabase.auth.getUser()
    if (!authUser) {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401 }
      )
    }

    // Get current user's profile to find their ID
    const { data: userProfile, error: userError } = await supabase
      .from('users')
      .select('id, role')
      .eq('auth_user_id', authUser.id)
      .single()

    if (userError || !userProfile) {
      return NextResponse.json(
        { error: 'User profile not found' },
        { status: 404 }
      )
    }

    // Get teams where this user is the manager
    const { data: teams, error: teamsError } = await supabase
      .from('teams')
      .select(`
        id,
        name,
        description,
        is_active,
        escalation_settings,
        created_at
      `)
      .eq('manager_id', userProfile.id)
      .eq('is_active', true)
      .order('name')

    if (teamsError) {
      console.error('Error fetching manager teams:', teamsError)
      return NextResponse.json(
        { error: 'Failed to fetch teams' },
        { status: 500 }
      )
    }

    return NextResponse.json({
      success: true,
      teams: teams || [],
      total: teams?.length || 0
    })

  } catch (error) {
    console.error('Get manager teams API error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
})
