import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase'
import { withAuthenticatedContext } from '@/lib/api/with-schema-context'

// =====================================================
// Customer Priorities API
// =====================================================
// GET /api/customer/priorities - Get active priorities for ticket form
// =====================================================

export const GET = withAuthenticatedContext(async (request, context) => {
  try {
    const supabase = await createSupabaseServerClient()

    if (!context.tenantId) {
      return NextResponse.json(
        { error: 'Tenant context required' },
        { status: 400 }
      )
    }

    // Get active priorities from tenant schema
    const { data, error } = await supabase.rpc('list_ticket_priorities', {
      p_tenant_id: context.tenantId,
      p_filters: { is_active: true },
      p_pagination: { page: 1, limit: 100 }
    })

    if (error) {
      console.error('Error fetching priorities:', error)
      return NextResponse.json(
        { error: 'Failed to fetch priorities' },
        { status: 500 }
      )
    }

    // Sort by level for display
    const sortedData = (data || []).sort((a: { level: number }, b: { level: number }) => a.level - b.level)

    return NextResponse.json({
      data: sortedData
    })

  } catch (error) {
    console.error('Priorities API error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
})
