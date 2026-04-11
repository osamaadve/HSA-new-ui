import { NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase'
import { withAgentContext } from '@/lib/api/with-schema-context'

// =====================================================
// Agent Social Conversations API (Read-Only)
// =====================================================
// GET /api/agent/social-conversations - List AI conversations (read-only)
// =====================================================

export const GET = withAgentContext(async (request, context) => {
  try {
    const supabase = await createSupabaseServerClient()
    if (!context.tenantId) {
      return NextResponse.json({ error: 'Tenant context required' }, { status: 400 })
    }

    const { searchParams } = new URL(request.url)
    const channel = searchParams.get('channel') || undefined
    const search = searchParams.get('search') || undefined
    const page = Math.max(parseInt(searchParams.get('page') || '1'), 1)
    const limit = Math.min(parseInt(searchParams.get('limit') || '30'), 100)

    const { data: conversations, error: convError } = await supabase.rpc(
      'get_unified_conversations',
      {
        p_tenant_id: context.tenantId,
        p_channel: channel || null,
        p_search: search || null,
        p_auth_status: null,
        p_date_from: null,
        p_date_to: null,
        p_page: page,
        p_limit: limit,
      }
    )

    if (convError) {
      console.error('Error fetching agent social conversations:', convError)
      return NextResponse.json({ error: 'Failed to fetch conversations' }, { status: 500 })
    }

    const { data: totalCount } = await supabase.rpc('count_unified_conversations', {
      p_tenant_id: context.tenantId,
      p_channel: channel || null,
      p_search: search || null,
      p_auth_status: null,
      p_date_from: null,
      p_date_to: null,
    })

    const total = typeof totalCount === 'number' ? totalCount : 0

    return NextResponse.json({
      data: conversations || [],
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
    })
  } catch (error) {
    console.error('Agent social conversations API error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
})
