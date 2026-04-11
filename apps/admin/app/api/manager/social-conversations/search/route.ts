import { NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase'
import { withManagerContext } from '@/lib/api/with-schema-context'

// =====================================================
// Search Conversation Messages API
// =====================================================
// GET /api/manager/social-conversations/search?q=&channel=&limit=
// =====================================================

export const GET = withManagerContext(async (request, context) => {
  try {
    const supabase = await createSupabaseServerClient()
    if (!context.tenantId) {
      return NextResponse.json({ error: 'Tenant context required' }, { status: 400 })
    }
    const { searchParams } = new URL(request.url)
    const query = searchParams.get('q')
    const channel = searchParams.get('channel') || undefined
    const limit = Math.min(parseInt(searchParams.get('limit') || '50'), 200)

    if (!query || query.trim().length < 2) {
      return NextResponse.json({ error: 'Search query must be at least 2 characters' }, { status: 400 })
    }

    const { data, error } = await supabase.rpc('search_conversation_messages', {
      p_tenant_id: context.tenantId,
      p_query: query.trim(),
      p_channel: channel || null,
      p_limit: limit,
    })

    if (error) {
      console.error('Search messages error:', error)
      return NextResponse.json({ error: 'Search failed' }, { status: 500 })
    }

    return NextResponse.json({ data: data || [] })
  } catch (error) {
    console.error('Search API error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
})
