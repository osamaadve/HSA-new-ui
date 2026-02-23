import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseAdminClient } from '@/lib/supabase'
import { withSystemAdminContext, getRouteId } from '@/lib/api/with-schema-context'

/**
 * POST /api/admin/tenants/[id]/landing-page/publish
 * Publish landing page (draft → published)
 */
export const POST = withSystemAdminContext(
    async (request: NextRequest, context, routeParams) => {
        const tenantId = getRouteId(routeParams)
        const supabase = createSupabaseAdminClient()

        try {
            const { data, error } = await supabase.rpc('publish_landing_page', {
                p_tenant_id: tenantId
            })

            if (error) {
                console.error('Error publishing landing page:', error)
                return NextResponse.json(
                    { error: 'Failed to publish landing page' },
                    { status: 500 }
                )
            }

            // TODO: Invalidate cache if using Redis/Vercel KV
            // await cache.delete(`landing-page:${tenantId}:published`)

            return NextResponse.json(data)
        } catch (error) {
            console.error('Publish error:', error)
            return NextResponse.json(
                { error: 'Internal server error' },
                { status: 500 }
            )
        }
    }
)
