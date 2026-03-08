import { NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase'
import { withManagerContext } from '@/lib/api/with-schema-context'

// =====================================================
// Manager Social Contact Stats API
// =====================================================
// GET /api/manager/social-contacts/stats - Platform-level contact stats
// =====================================================

export const GET = withManagerContext(async (request, context) => {
  try {
    const supabase = await createSupabaseServerClient()

    if (!context.tenantId) {
      return NextResponse.json(
        { error: 'Tenant context required' },
        { status: 400 }
      )
    }

    const { data: stats, error } = await supabase.rpc(
      'get_social_contact_stats',
      { p_tenant_id: context.tenantId }
    )

    if (error) {
      console.error('Error fetching social contact stats:', error)
      return NextResponse.json(
        { error: 'Failed to fetch stats', details: error.message },
        { status: 500 }
      )
    }

    return NextResponse.json({ data: stats || [] })
  } catch (error) {
    console.error('Social contact stats API error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
})
