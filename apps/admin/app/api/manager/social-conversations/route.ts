import { NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase'
import { withManagerContext } from '@/lib/api/with-schema-context'

// =====================================================
// Manager Social Conversations API
// =====================================================
// GET /api/manager/social-conversations - List unified AI conversations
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

    const { searchParams } = new URL(request.url)
    const channel = searchParams.get('channel') || undefined
    const search = searchParams.get('search') || undefined
    const authStatus = searchParams.get('auth_status') || undefined
    const dateFrom = searchParams.get('date_from') || undefined
    const dateTo = searchParams.get('date_to') || undefined
    const page = Math.max(parseInt(searchParams.get('page') || '1'), 1)
    const limit = Math.min(parseInt(searchParams.get('limit') || '50'), 100)

    // Get conversations
    const { data: conversations, error: convError } = await supabase.rpc(
      'get_unified_conversations',
      {
        p_tenant_id: context.tenantId,
        p_channel: channel || null,
        p_search: search || null,
        p_auth_status: authStatus || null,
        p_date_from: dateFrom || null,
        p_date_to: dateTo || null,
        p_page: page,
        p_limit: limit,
      }
    )

    if (convError) {
      console.error('Error fetching social conversations:', convError)
      return NextResponse.json(
        { error: 'Failed to fetch conversations', details: convError.message },
        { status: 500 }
      )
    }

    // Get total count for pagination
    const { data: totalCount, error: countError } = await supabase.rpc(
      'count_unified_conversations',
      {
        p_tenant_id: context.tenantId,
        p_channel: channel || null,
        p_search: search || null,
        p_auth_status: authStatus || null,
        p_date_from: dateFrom || null,
        p_date_to: dateTo || null,
      }
    )

    if (countError) {
      console.error('Error counting conversations:', countError)
    }

    const total = typeof totalCount === 'number' ? totalCount : 0

    return NextResponse.json({
      data: conversations || [],
      meta: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    })
  } catch (error) {
    console.error('Social conversations API error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
})
