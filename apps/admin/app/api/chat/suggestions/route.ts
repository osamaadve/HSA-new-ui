import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseAdminClient } from '@/lib/supabase'
import { withSchemaContext } from '@/lib/api/with-schema-context'

// =====================================================
// Suggested Questions API
// GET /api/chat/suggestions - Get suggested questions
// =====================================================

export const GET = withSchemaContext(async (request, context) => {
  try {
    const supabase = createSupabaseAdminClient()

    if (!context.tenantId) {
      return NextResponse.json(
        { error: 'Tenant context required' },
        { status: 400 }
      )
    }

    const { searchParams } = new URL(request.url)
    const category = searchParams.get('category')
    const limit = parseInt(searchParams.get('limit') || '5')

    // Get suggestions via RPC
    const { data, error } = await supabase.rpc('get_suggested_questions', {
      p_tenant_id: context.tenantId,
      p_category: category || null,
      p_limit: Math.min(limit, 10), // Max 10 suggestions
    })

    if (error) {
      console.error('Suggestions fetch error:', error)
      return NextResponse.json(
        { error: error instanceof Error ? error.message : 'Unknown error' },
        { status: 500 }
      )
    }

    return NextResponse.json({
      suggestions: data || [],
    })

  } catch (error: unknown) {
    console.error('Suggestions API error:', error)
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Internal server error' },
      { status: 500 }
    )
  }
}, {
  requireContext: true,
  validate: false,
  allowedRoles: ['system_admin', 'support_manager', 'support_agent', 'customer'],
})
