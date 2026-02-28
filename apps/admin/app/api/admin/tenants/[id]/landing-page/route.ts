import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseAdminClient } from '@/lib/supabase'
import { withSystemAdminContext, getRouteId } from '@/lib/api/with-schema-context'
import { withPermissionCheck } from '@/lib/auth/api-permission-guard'
import { landingPageConfigSchema } from '@/lib/validations/landing-page'
import { z } from 'zod'

/**
 * GET /api/admin/tenants/[id]/landing-page
 * Fetch landing page configuration for a tenant
 * Requires: tenant_settings.landing_pages permission
 */
export const GET = withPermissionCheck(
  'tenant_settings.landing_pages',
  withSystemAdminContext(
    async (request: NextRequest, context, routeParams) => {
        const tenantId = getRouteId(routeParams)
        const supabase = createSupabaseAdminClient()

        try {
            const { data, error } = await supabase.rpc('get_landing_page_config', {
                p_tenant_id: tenantId
            })

            if (error) {
                console.error('Error fetching landing page config:', error)
                return NextResponse.json(
                    { error: 'Failed to fetch landing page configuration' },
                    { status: 500 }
                )
            }

            return NextResponse.json(data)
        } catch (error) {
            console.error('Landing page GET error:', error)
            return NextResponse.json(
                { error: 'Internal server error' },
                { status: 500 }
            )
        }
    }
  ),
  { logAccess: true }
)

/**
 * PUT /api/admin/tenants/[id]/landing-page
 * Update landing page configuration
 * Requires: tenant_settings.landing_pages permission
 */
export const PUT = withPermissionCheck(
  'tenant_settings.landing_pages',
  withSystemAdminContext(
    async (request: NextRequest, context, routeParams) => {
        const tenantId = getRouteId(routeParams)
        const supabase = createSupabaseAdminClient()

        try {
            const body = await request.json()

            // Validate request body
            const validated = landingPageConfigSchema.parse(body)

            // Update main config
            const { data, error } = await supabase
                .from('landing_page_configs')
                .update({
                    ...validated,
                    updated_at: new Date().toISOString()
                })
                .eq('tenant_id', tenantId)
                .select()
                .single()

            if (error) {
                console.error('Error updating landing page config:', error)
                return NextResponse.json(
                    { error: 'Failed to update landing page configuration' },
                    { status: 500 }
                )
            }

            return NextResponse.json({ success: true, data })
        } catch (error) {
            console.error('Landing page PUT error:', error)

            if (error instanceof z.ZodError) {
                return NextResponse.json(
                    { error: 'Validation failed', details: error.errors },
                    { status: 400 }
                )
            }

            return NextResponse.json(
                { error: 'Internal server error' },
                { status: 500 }
            )
        }
    }
  ),
  { logAccess: true }
)

/**
 * POST /api/admin/tenants/[id]/landing-page
 * Initialize landing page configuration for a tenant
 * Requires: tenant_settings.landing_pages permission
 */
export const POST = withPermissionCheck(
  'tenant_settings.landing_pages',
  withSystemAdminContext(
    async (request: NextRequest, context, routeParams) => {
        const tenantId = getRouteId(routeParams)
        const supabase = createSupabaseAdminClient()

        try {
            // Check if config already exists
            const { data: existing } = await supabase
                .from('landing_page_configs')
                .select('id')
                .eq('tenant_id', tenantId)
                .single()

            if (existing) {
                return NextResponse.json(
                    { error: 'Landing page configuration already exists for this tenant' },
                    { status: 409 }
                )
            }

            // Initialize default landing page
            const { data: configId, error } = await supabase.rpc(
                'initialize_tenant_landing_page',
                { p_tenant_id: tenantId }
            )

            if (error) {
                console.error('Error initializing landing page:', error)
                return NextResponse.json(
                    { error: 'Failed to initialize landing page' },
                    { status: 500 }
                )
            }

            return NextResponse.json({
                success: true,
                config_id: configId,
                message: 'Landing page initialized successfully'
            })
        } catch (error) {
            console.error('Landing page POST error:', error)
            return NextResponse.json(
                { error: 'Internal server error' },
                { status: 500 }
            )
        }
    }
  ),
  { logAccess: true }
)
