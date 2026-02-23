import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseAdminClient } from '@/lib/supabase'
import { withSystemAdminContext, getRouteId, RouteParams } from '@/lib/api/with-schema-context'

/**
 * POST /api/admin/tenants/[id]/services/[serviceId]/generate-article
 * Generate a knowledge base article from a service catalog entry
 * 
 * This creates a structured KB article that can be used for AI/RAG
 * to help answer citizen questions about government services.
 */
export const POST = withSystemAdminContext(async (request: NextRequest, context, routeParams) => {
    try {
        const tenantId = getRouteId(routeParams)
        const serviceId = (routeParams as RouteParams)?.params?.serviceId

        console.log('📝 Generating KB article from service:', {
            tenantId,
            serviceId,
            adminUserId: context.userId
        })

        const supabase = createSupabaseAdminClient()

        const { data, error } = await supabase.rpc('generate_service_kb_article', {
            p_tenant_id: tenantId,
            p_service_id: serviceId,
        })

        if (error) {
            console.error('❌ Error generating KB article:', error)
            return NextResponse.json(
                { error: 'Failed to generate article', details: error.message },
                { status: 500 }
            )
        }

        if (!data || !data.success) {
            return NextResponse.json(
                { error: data?.error || 'Failed to generate article' },
                { status: 400 }
            )
        }

        console.log('✅ Generated KB article:', { 
            serviceId,
            articleId: data.article_id 
        })

        return NextResponse.json(data, { status: 201 })

    } catch (error) {
        console.error('❌ Unexpected error in POST /api/admin/tenants/[id]/services/[serviceId]/generate-article:', error)
        return NextResponse.json(
            { error: 'Internal server error' },
            { status: 500 }
        )
    }
})
