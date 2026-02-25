import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseAdminClient } from '@/lib/supabase'
import { withSchemaContext } from '@/lib/api/with-schema-context'

// =====================================================
// Top Questions Analytics API
// GET /api/analytics/questions - Most frequent user questions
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
    const startDate = searchParams.get('start_date') || undefined
    const endDate = searchParams.get('end_date') || undefined
    const limit = parseInt(searchParams.get('limit') || '20')

    const { data, error } = await supabase.rpc('get_top_questions', {
      p_tenant_id: context.tenantId,
      p_limit: Math.min(limit, 50),
      p_start_date: startDate,
      p_end_date: endDate,
    })

    if (error) {
      console.error('Top questions error:', error)
      return NextResponse.json(
        { error: error instanceof Error ? error.message : 'Unknown error' },
        { status: 500 }
      )
    }

    return NextResponse.json({
      questions: data || [],
    })

  } catch (error: unknown) {
    console.error('Questions analytics API error:', error)
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Internal server error' },
      { status: 500 }
    )
  }
}, {
  requireContext: true,
  validate: false,
  allowedRoles: ['system_admin', 'support_manager'],
})
