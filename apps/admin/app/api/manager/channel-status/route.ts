import { NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase'
import { withManagerContext } from '@/lib/api/with-schema-context'

// =====================================================
// Manager Channel Status API
// =====================================================
// GET /api/manager/channel-status - Get all messaging channel statuses
// =====================================================

export const GET = withManagerContext(async (_request, context) => {
  try {
    const supabase = await createSupabaseServerClient()

    if (!context.tenantId) {
      return NextResponse.json(
        { error: 'Tenant context required' },
        { status: 400 }
      )
    }

    const { data, error } = await supabase.rpc('get_all_channel_statuses', {
      p_tenant_id: context.tenantId,
    })

    if (error) {
      console.error('Error fetching channel statuses:', error)
      return NextResponse.json(
        { error: 'Failed to fetch channel statuses' },
        { status: 500 }
      )
    }

    return NextResponse.json({
      data: data || [],
    })
  } catch (error) {
    console.error('Channel status API error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
})
