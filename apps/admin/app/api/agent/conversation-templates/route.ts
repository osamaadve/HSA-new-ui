import { NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase'
import { withAgentContext } from '@/lib/api/with-schema-context'

// =====================================================
// Agent Conversation Templates API (Read-Only)
// =====================================================
// GET /api/agent/conversation-templates - List templates for use in conversations
// =====================================================

export const GET = withAgentContext(async (request, context) => {
  try {
    const supabase = await createSupabaseServerClient()
    if (!context.tenantId) {
      return NextResponse.json({ error: 'Tenant context required' }, { status: 400 })
    }

    const { searchParams } = new URL(request.url)
    const categoryId = searchParams.get('category_id') || undefined
    const platform = searchParams.get('platform') || undefined
    const search = searchParams.get('search') || undefined

    const { data, error } = await supabase.rpc('list_conversation_templates', {
      p_tenant_id: context.tenantId,
      p_category_id: categoryId || null,
      p_platform: platform || null,
      p_search: search || null,
      p_active_only: true,
      p_limit: 100,
    })

    if (error) {
      console.error('Error listing agent templates:', error)
      return NextResponse.json({ error: 'Failed to list templates' }, { status: 500 })
    }

    return NextResponse.json({ data: data || [] })
  } catch (error) {
    console.error('Agent templates API error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
})
