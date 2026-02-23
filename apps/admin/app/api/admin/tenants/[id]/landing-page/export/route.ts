import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseAdminClient } from '@/lib/supabase'
import { withSystemAdminContext, getRouteId } from '@/lib/api/with-schema-context'

/**
 * GET /api/admin/tenants/[id]/landing-page/export
 * Export landing page as JSON
 */
export const GET = withSystemAdminContext(
    async (request: NextRequest, context, routeParams) => {
        const tenantId = getRouteId(routeParams)
        const supabase = createSupabaseAdminClient()

        // Get config
        const { data: config, error: configError } = await supabase
            .from('landing_page_configs')
            .select('*')
            .eq('tenant_id', tenantId)
            .single()

        if (configError || !config) {
            return NextResponse.json(
                { error: 'Landing page not found' },
                { status: 404 }
            )
        }

        // Get sections
        const { data: sections } = await supabase
            .from('landing_page_sections')
            .select('*')
            .eq('config_id', config.id)
            .order('display_order')

        // Build export object (remove IDs and timestamps for clean import)
        const exportData = {
            version: '1.0',
            exported_at: new Date().toISOString(),
            config: {
                ...config,
                id: undefined,
                tenant_id: undefined,
                created_at: undefined,
                updated_at: undefined,
                published_at: undefined,
            },
            sections: (sections || []).map(section => ({
                ...section,
                id: undefined,
                config_id: undefined,
                created_at: undefined,
                updated_at: undefined,
            })),
        }

        return NextResponse.json(exportData)
    }
)
