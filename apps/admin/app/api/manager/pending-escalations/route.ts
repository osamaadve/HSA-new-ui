import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase'
import { withManagerContext } from '@/lib/api/with-schema-context'

// =====================================================
// Pending Escalation Requests API (Manager)
// =====================================================
// GET - Get pending escalation requests for manager's teams
// =====================================================

export const GET = withManagerContext(async (
  request: NextRequest,
  context: any
) => {
  try {
    const supabase = await createSupabaseServerClient()

    // Call public wrapper RPC with tenant_id
    const { data, error } = await supabase.rpc('get_pending_escalation_requests', {
      tenant_id_param: context.tenantId
    })

    if (error) {
      console.error('Error getting pending escalation requests:', error)
      return NextResponse.json(
        { error: 'Failed to get pending requests', details: error.message },
        { status: 500 }
      )
    }

    if (data && !data.success) {
      return NextResponse.json(
        { error: data.error || 'Failed to get pending requests' },
        { status: 403 }
      )
    }

    return NextResponse.json({
      success: true,
      requests: data?.requests || [],
      count: data?.count || 0
    })

  } catch (error) {
    console.error('Get pending escalations API error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
})
