import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseAdminClient } from '@/lib/supabase'
import { withSystemAdminContext, getRouteId } from '@/lib/api/with-schema-context'

/**
 * POST /api/admin/tenants/[id]/landing-page/reset
 * Reset landing page to default template
 */
export const POST = withSystemAdminContext(
    async (request: NextRequest, context, routeParams) => {
        const tenantId = getRouteId(routeParams)
        const supabase = createSupabaseAdminClient()

        try {
            const { data, error } = await supabase.rpc('reset_landing_page_to_default', {
                p_tenant_id: tenantId
            })

            if (error) {
                console.error('Error resetting landing page:', error)
                return NextResponse.json(
                    { error: 'Failed to reset landing page' },
                    { status: 500 }
                )
            }

            return NextResponse.json(data)
        } catch (error) {
            console.error('Reset error:', error)
            return NextResponse.json(
                { error: 'Internal server error' },
                { status: 500 }
            )
        }
    }
)
