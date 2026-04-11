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
    const category = searchParams.get('category')
    const limit = parseInt(searchParams.get('limit') || '50')

    // Use the real RPC function
    const { data: articles, error } = await supabase.rpc('list_knowledge_articles', {
      p_tenant_id: context.tenantId,
      p_category: category,
      p_search: search,
      p_include_unpublished: false, // Agents only see published articles
      p_limit: limit,
      p_offset: 0,
    })

    if (error) {
      console.error('Knowledge base query error:', error)
      // Return empty data on error for graceful degradation
      return NextResponse.json({
        data: {
          articles: [],
          popular: []
        }
      })
    }

    return NextResponse.json({
      data: {
        articles: articles || [],
        popular: (articles || []).slice(0, 5)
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

