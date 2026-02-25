import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase'
import { withManagerContext } from '@/lib/api/with-schema-context'

// =====================================================
// Manager My Teams API
// =====================================================
// GET /api/manager/my-teams - Get teams the current manager manages
// Uses public RPC wrapper that routes to tenant schema function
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

    console.log('🔍 Fetching teams for manager:', {
      tenantId: context.tenantId,
      schemaName: context.schemaName
    })

    // Use server client with authenticated user session
    const supabase = await createSupabaseServerClient()

    // Call the PUBLIC wrapper RPC with tenant_id parameter
    // This routes to the tenant-specific get_my_managed_teams function
    const { data, error } = await supabase.rpc('get_my_managed_teams', {
      tenant_id_param: context.tenantId
    })

    if (error) {
      console.error('Error fetching managed teams:', error)
      return NextResponse.json(
        { error: 'Failed to fetch teams', details: error.message },
        { status: 500 }
      )
    }

    if (!data || !data.success) {
      console.error('RPC returned error:', data?.error)
      return NextResponse.json(
        { error: data?.error || 'Failed to fetch teams' },
        { status: data?.error?.includes('permission') ? 403 : 500 }
      )
    }

    console.log('📋 Teams found for manager:', {
      total: data.total,
      userId: data.user_id,
      teams: data.teams?.map((t: { name: string }) => t.name)
    })

    return NextResponse.json({
      success: true,
      teams: data.teams || [],
      total: data.total || 0
    })

  } catch (error) {
    console.error('Get manager teams API error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
})
