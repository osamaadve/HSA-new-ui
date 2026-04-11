import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseAdminClient } from '@/lib/supabase'
import { withSystemAdminContext, getRouteId } from '@/lib/api/with-schema-context'
import { withPermissionCheck } from '@/lib/auth/api-permission-guard'

/**
 * GET /api/admin/tenants/[id]/landing-page/export
 * Export landing page as JSON
 * Requires: tenant_settings.landing_pages permission
 */
export const GET = withPermissionCheck(
  'tenant_settings.landing_pages',
  withSystemAdminContext(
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

        // Build export object - use destructuring to exclude fields cleanly (§6.4)
        // eslint-disable-next-line @typescript-eslint/no-unused-vars
        const { id: _cid, tenant_id: _tid, created_at: _cca, updated_at: _cua, published_at: _pa, ...cleanConfig } = config

        const cleanSections = (sections || []).map(section => {
            // eslint-disable-next-line @typescript-eslint/no-unused-vars
            const { id: _sid, config_id: _scid, created_at: _sca, updated_at: _sua, ...cleanSection } = section
            return cleanSection
        })

        const exportData = {
            version: '1.0',
            exported_at: new Date().toISOString(),
            config: cleanConfig,
            sections: cleanSections,
        }

        return NextResponse.json(exportData)
    }
  ),
  { logAccess: true }
)
