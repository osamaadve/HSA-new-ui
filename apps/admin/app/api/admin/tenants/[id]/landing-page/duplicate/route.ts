import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseAdminClient } from '@/lib/supabase'
import { withSystemAdminContext, getRouteId } from '@/lib/api/with-schema-context'
import { withPermissionCheck } from '@/lib/auth/api-permission-guard'

/**
 * POST /api/admin/tenants/[id]/landing-page/duplicate
 * Duplicate landing page configuration
 * Requires: tenant_settings.landing_pages permission
 */
export const POST = withPermissionCheck(
  'tenant_settings.landing_pages',
  withSystemAdminContext(
    async (request: NextRequest, context, routeParams) => {
        const tenantId = getRouteId(routeParams)
        const body = await request.json()
        const supabase = createSupabaseAdminClient()

        const targetTenantId = body.target_tenant_id || tenantId

        // Prevent creating a second config for the same tenant (§12.15)
        // Duplicate to same tenant is only allowed if the target tenant has no config
        if (targetTenantId !== tenantId) {
            // Cross-tenant duplicate: verify target tenant exists
            const { data: targetTenant } = await supabase
                .from('tenants')
                .select('id')
                .eq('id', targetTenantId)
                .single()

            if (!targetTenant) {
                return NextResponse.json(
                    { error: 'Target tenant not found' },
                    { status: 404 }
                )
            }
        }

        // Check if target tenant already has a config
        const { data: targetExisting } = await supabase
            .from('landing_page_configs')
            .select('id')
            .eq('tenant_id', targetTenantId)
            .single()

        if (targetExisting) {
            return NextResponse.json(
                { error: 'Target tenant already has a landing page configuration. Delete it first or use import to overwrite.' },
                { status: 409 }
            )
        }

        // Get source config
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

        // Get source sections
        const { data: existingSections } = await supabase
            .from('landing_page_sections')
            .select('*')
            .eq('config_id', existingConfig.id)
            .order('display_order')

        // Create new config (copy) — explicitly set tenant_id to target
        // eslint-disable-next-line @typescript-eslint/no-unused-vars
        const { id: _id, created_at: _ca, updated_at: _ua, published_at: _pa, tenant_id: _tid, ...configData } = existingConfig
        const { data: newConfig, error: createError } = await supabase
            .from('landing_page_configs')
            .insert({
                ...configData,
                tenant_id: targetTenantId,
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
  ),
  { logAccess: true }
)
