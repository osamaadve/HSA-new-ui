import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase'
import { withAgentContext } from '@/lib/api/with-schema-context'

// =====================================================
// Agent Knowledge Base API
// =====================================================
// GET /api/agent/knowledge - Get knowledge base articles
// =====================================================

export const GET = withAgentContext(async (request, context) => {
  try {
    const supabase = await createSupabaseServerClient()

    if (!context.tenantId) {
      return NextResponse.json(
        { error: 'Tenant context required' },
        { status: 400 }
      )
    }

    // Parse query parameters
    const { searchParams } = new URL(request.url)
    const search = searchParams.get('search')

    // TODO: When knowledge_base table exists, query it here
    // For now, return placeholder data structure
    // This allows the UI to work without errors

    // Placeholder: Check if knowledge_articles table exists
    // If it does, query it; otherwise return empty data
    
    let articles: any[] = []
    let popular: any[] = []

    try {
      // Try to query knowledge articles if table exists
      const { data, error } = await supabase.rpc('list_knowledge_articles', {
        p_tenant_id: context.tenantId,
        p_search: search || null,
        p_pagination: { page: 1, limit: 50 }
      })

      if (!error && data) {
        articles = data
      }
    } catch (e) {
      // Table/function doesn't exist yet, return empty
      console.log('Knowledge base not yet implemented')
    }

    return NextResponse.json({
      data: {
        articles,
        popular: popular.length > 0 ? popular : articles.slice(0, 5)
      }
    })

  } catch (error) {
    console.error('Agent knowledge API error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
})
