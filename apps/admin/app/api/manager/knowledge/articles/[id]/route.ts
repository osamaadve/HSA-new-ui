import { NextResponse } from 'next/server'
import { createSupabaseServerClient, createSupabaseAdminClient } from '@/lib/supabase'
import { withManagerContext, getRouteId } from '@/lib/api/with-schema-context'

// =====================================================
// Manager Knowledge Base Article Detail API
// GET /api/manager/knowledge/articles/[id] - Get single article
// PUT /api/manager/knowledge/articles/[id] - Update article
// DELETE /api/manager/knowledge/articles/[id] - Delete article
// =====================================================

export const GET = withManagerContext(async (request, context, routeParams) => {
  try {
    const supabase = await createSupabaseServerClient()
    const id = getRouteId(routeParams)

    if (!context.tenantId) {
      return NextResponse.json(
        { error: 'Tenant context required' },
        { status: 400 }
      )
    }

    const { data, error } = await supabase.rpc('get_knowledge_article', {
      p_tenant_id: context.tenantId,
      p_article_id: id,
    })

    if (error) {
      return NextResponse.json(
        { error: error.message },
        { status: 500 }
      )
    }

    if (!data.success) {
      return NextResponse.json(
        { error: data.error },
        { status: 404 }
      )
    }

    return NextResponse.json(data.article)

  } catch (error: unknown) {
    console.error('Get article error:', error)
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Internal server error' },
      { status: 500 }
    )
  }
})

export const PUT = withManagerContext(async (request, context, routeParams) => {
  try {
    const supabase = createSupabaseAdminClient()
    const id = getRouteId(routeParams)
    const updates = await request.json()

    if (!context.tenantId || !context.userId) {
      return NextResponse.json(
        { error: 'Tenant and user context required' },
        { status: 400 }
      )
    }

    const { data, error } = await supabase.rpc('update_knowledge_article', {
      p_tenant_id: context.tenantId,
      p_article_id: id,
      p_updates: updates,
      p_user_id: context.userId,
    })

    if (error) {
      return NextResponse.json(
        { error: error.message },
        { status: 500 }
      )
    }

    if (!data.success) {
      return NextResponse.json(
        { error: data.error },
        { status: 404 }
      )
    }

    return NextResponse.json(data)

  } catch (error: unknown) {
    console.error('Update article error:', error)
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Internal server error' },
      { status: 500 }
    )
  }
})

export const DELETE = withManagerContext(async (request, context, routeParams) => {
  try {
    const supabase = createSupabaseAdminClient()
    const id = getRouteId(routeParams)

    if (!context.tenantId) {
      return NextResponse.json(
        { error: 'Tenant context required' },
        { status: 400 }
      )
    }

    const { data, error } = await supabase.rpc('delete_knowledge_article', {
      p_tenant_id: context.tenantId,
      p_article_id: id,
    })

    if (error) {
      return NextResponse.json(
        { error: error.message },
        { status: 500 }
      )
    }

    if (!data.success) {
      return NextResponse.json(
        { error: data.error },
        { status: 404 }
      )
    }

    return NextResponse.json(data)

  } catch (error: unknown) {
    console.error('Delete article error:', error)
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Internal server error' },
      { status: 500 }
    )
  }
})
