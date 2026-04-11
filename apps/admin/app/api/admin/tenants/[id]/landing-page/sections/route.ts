import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseAdminClient } from '@/lib/supabase'
import { withSystemAdminContext, getRouteId } from '@/lib/api/with-schema-context'
import { withPermissionCheck } from '@/lib/auth/api-permission-guard'
import { landingPageSectionSchema } from '@/lib/validations/landing-page'
import { z } from 'zod'

/**
 * POST /api/admin/tenants/[id]/landing-page/sections
 * Create a new landing page section
 * Requires: tenant_settings.landing_pages permission
 */
export const POST = withPermissionCheck(
  'tenant_settings.landing_pages',
  withSystemAdminContext(
    async (request: NextRequest, context, routeParams) => {
        const tenantId = getRouteId(routeParams)
        const supabase = createSupabaseAdminClient()

        try {
            const body = await request.json()
            const validated = landingPageSectionSchema.parse(body)

            // Get config_id for this tenant
            const { data: config, error: configError } = await supabase
                .from('landing_page_configs')
                .select('id')
                .eq('tenant_id', tenantId)
                .single()

            if (configError || !config) {
                return NextResponse.json(
                    { error: 'Landing page configuration not found. Please initialize the landing page first.' },
                    { status: 400 }
                )
            }

            // Create section
            const { data, error } = await supabase
                .from('landing_page_sections')
                .insert({
                    config_id: config.id,
                    ...validated
                })
                .select()
                .single()

            if (error) {
                console.error('Error creating section:', error)
                return NextResponse.json(
                    { error: 'Failed to create section' },
                    { status: 500 }
                )
            }

            return NextResponse.json(data)
        } catch (error) {
            if (error instanceof z.ZodError) {
                return NextResponse.json(
                    { error: 'Validation failed', details: error.errors },
                    { status: 400 }
                )
            }

            console.error('Section POST error:', error)
            return NextResponse.json(
                { error: 'Internal server error' },
                { status: 500 }
            )
        }
    }
  ),
  { logAccess: true }
)
