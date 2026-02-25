import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseAdminClient } from '@/lib/supabase'
import { withSystemAdminContext, getRouteId } from '@/lib/api/with-schema-context'

/**
 * POST /api/admin/tenants/[id]/landing-page/duplicate
 * Duplicate landing page configuration
 */
export const POST = withSystemAdminContext(
    async (request: NextRequest, context, routeParams) => {
        const tenantId = getRouteId(routeParams)
        const body = await request.json()
        const supabase = createSupabaseAdminClient()

        // Get existing config
        const { data: existingConfig, error: configError } = await supabase
            .from('landing_page_configs')
            .select('*')
            .eq('tenant_id', tenantId)
            .single()

        if (configError || !existingConfig) {
            return NextResponse.json(
                { error: 'Landing page not found' },
                { status: 404 }
            )
        }

        // Get existing sections
        const { data: existingSections } = await supabase
            .from('landing_page_sections')
            .select('*')
            .eq('config_id', existingConfig.id)
            .order('display_order')

        // Create new config (copy)
        // eslint-disable-next-line @typescript-eslint/no-unused-vars
        const { id: _id, created_at: _ca, updated_at: _ua, published_at: _pa, ...configData } = existingConfig
        const { data: newConfig, error: createError } = await supabase
            .from('landing_page_configs')
            .insert({
                ...configData,
                page_title: `${existingConfig.page_title || 'صفحة مقصودة'} - ${body.name || 'نسخة'}`,
                status: 'draft',
            })
            .select()
            .single()

        if (createError || !newConfig) {
            console.error('Error duplicating config:', createError)
            return NextResponse.json(
                { error: 'Failed to duplicate landing page' },
                { status: 500 }
            )
        }

        // Copy sections
        if (existingSections && existingSections.length > 0) {
            const newSections = existingSections.map(section => {
                // eslint-disable-next-line @typescript-eslint/no-unused-vars
                const { id: _1, config_id: _2, created_at: _3, updated_at: _4, ...sectionData } = section
                return {
                    ...sectionData,
                    config_id: newConfig.id,
                }
            })

            const { error: sectionsError } = await supabase
                .from('landing_page_sections')
                .insert(newSections)

            if (sectionsError) {
                console.error('Error duplicating sections:', sectionsError)
            }
        }

        return NextResponse.json({ success: true, config: newConfig })
    }
)
