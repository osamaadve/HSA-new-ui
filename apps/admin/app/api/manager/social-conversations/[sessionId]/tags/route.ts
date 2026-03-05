import { NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase'
import { withManagerContext } from '@/lib/api/with-schema-context'

// =====================================================
// Toggle Tag on Conversation
// =====================================================
// POST /api/manager/social-conversations/[sessionId]/tags
// =====================================================

export const POST = withManagerContext(async (request, context, params) => {
  try {
    const supabase = await createSupabaseServerClient()
    if (!context.tenantId) {
      return NextResponse.json({ error: 'Tenant context required' }, { status: 400 })
    }
    const resolvedParams = params?.params as { sessionId?: string } | undefined
    const sessionId = resolvedParams?.sessionId
    if (!sessionId) {
      return NextResponse.json({ error: 'Session ID required' }, { status: 400 })
    }
    const body = await request.json()
    if (!body.tag_id) {
      return NextResponse.json({ error: 'Tag ID required' }, { status: 400 })
    }
    const { data: added, error } = await supabase.rpc('toggle_session_tag', {
      p_tenant_id: context.tenantId,
      p_session_id: sessionId,
      p_tag_id: body.tag_id,
      p_user_id: context.userId || null,
    })
    if (error) {
      return NextResponse.json({ error: 'Failed to toggle tag' }, { status: 500 })
    }
    return NextResponse.json({ success: true, added: !!added })
  } catch (error) {
    console.error('Toggle tag API error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
})
