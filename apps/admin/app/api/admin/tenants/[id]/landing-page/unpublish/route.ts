import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseAdminClient } from '@/lib/supabase'
import { withSystemAdminContext, getRouteId } from '@/lib/api/with-schema-context'
import { withPermissionCheck } from '@/lib/auth/api-permission-guard'

/**
 * POST /api/admin/tenants/[id]/landing-page/unpublish
 * Unpublish landing page (published → draft) without deleting content
 * Requires: tenant_settings.landing_pages_publish permission
 */
export const POST = withPermissionCheck(
  'tenant_settings.landing_pages_publish',
  withSystemAdminContext(
    async (request: NextRequest, context, routeParams) => {
        const tenantId = getRouteId(routeParams)
        const supabase = createSupabaseAdminClient()

        try {
            const { data, error } = await supabase
                .from('landing_page_configs')
                .update({
                    status: 'draft',
                    published_at: null,
                })
                .eq('tenant_id', tenantId)
                .select()
                .single()

            if (error) {
                console.error('Error unpublishing landing page:', error)
                return NextResponse.json(
                    { error: 'Failed to unpublish landing page' },
                    { status: 500 }
                )
            }

            if (!data) {
                return NextResponse.json(
                    { error: 'Landing page not found' },
                    { status: 404 }
                )
            }

            return NextResponse.json({
                success: true,
                message: 'Landing page unpublished successfully',
                config: data
            })
        } catch (error) {
            console.error('Unpublish error:', error)
            return NextResponse.json(
                { error: 'Internal server error' },
                { status: 500 }
            )
        }
    }
  ),
  { logAccess: true }
)
