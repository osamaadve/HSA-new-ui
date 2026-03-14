import { NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase'
import { withManagerContext } from '@/lib/api/with-schema-context'

// =====================================================
// Unified Customers API
// =====================================================
// GET /api/manager/customers?tier=&platform=&search=&has_tickets=&active_days=&page=&limit=
// =====================================================

export const GET = withManagerContext(async (request, context) => {
  try {
    const supabase = await createSupabaseServerClient()

    if (!context.tenantId) {
      return NextResponse.json({ error: 'Tenant context required' }, { status: 400 })
    }

    const { searchParams } = new URL(request.url)
    const tier = searchParams.get('tier') || undefined
    const platform = searchParams.get('platform') || undefined
    const search = searchParams.get('search') || undefined
    const hasTickets = searchParams.get('has_tickets')
    const activeDays = searchParams.get('active_days')
    const page = parseInt(searchParams.get('page') || '1', 10)
    const limit = Math.min(parseInt(searchParams.get('limit') || '50', 10), 100)

    const { data, error } = await supabase.rpc('get_unified_customers', {
      p_tenant_id: context.tenantId,
      p_tier: tier || null,
      p_platform: platform || null,
      p_search: search || null,
      p_has_tickets: hasTickets === 'true' ? true : hasTickets === 'false' ? false : null,
      p_active_days: activeDays ? parseInt(activeDays, 10) : null,
      p_page: page,
      p_limit: limit,
    })

    if (error) {
      console.error('Unified customers API error:', error)
      return NextResponse.json(
        { error: 'Failed to fetch customers', details: error.message },
        { status: 500 }
      )
    }

    const totalCount = data?.[0]?.total_count || 0
    const totalPages = Math.ceil(Number(totalCount) / limit)

    return NextResponse.json({
      customers: data || [],
      pagination: {
        page,
        limit,
        total_count: Number(totalCount),
        total_pages: totalPages,
        has_next: page < totalPages,
        has_prev: page > 1,
      },
    })
  } catch (error) {
    console.error('Unified customers API exception:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
})
