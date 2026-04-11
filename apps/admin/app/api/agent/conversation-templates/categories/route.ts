import { NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase'
import { withAgentContext } from '@/lib/api/with-schema-context'

// =====================================================
// Agent Template Categories API (Read-Only)
// =====================================================
// GET /api/agent/conversation-templates/categories
// =====================================================

export const GET = withAgentContext(async (_request, context) => {
  try {
    const supabase = await createSupabaseServerClient()
    if (!context.tenantId) {
      return NextResponse.json({ error: 'Tenant context required' }, { status: 400 })
    }

    const { data, error } = await supabase.rpc('list_template_categories', {
      p_tenant_id: context.tenantId,
      p_active_only: true,
    })

    if (error) {
      console.error('Error listing agent categories:', error)
      return NextResponse.json({ error: 'Failed to list categories' }, { status: 500 })
    }
    return NextResponse.json({ data: data || [] })
  } catch (error) {
    console.error('Agent categories API error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
})
