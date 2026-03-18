import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseAdminClient } from '@/lib/supabase'
import { withSystemAdminContext, getRouteId, RouteParams } from '@/lib/api/with-schema-context'
import { withPermissionCheck } from '@/lib/auth/api-permission-guard'

/**
 * DELETE /api/admin/tenants/[id]/landing-page/versions/[versionId]
 * Delete a specific version
 * Requires: tenant_settings.landing_pages permission
 */
export const DELETE = withPermissionCheck(
  'tenant_settings.landing_pages',
  withSystemAdminContext(
    async (request: NextRequest, context, routeParams) => {
        const tenantId = getRouteId(routeParams)
        const versionId = (routeParams as RouteParams)?.params?.versionId
        const supabase = createSupabaseAdminClient()

        // Verify version belongs to the tenant's config before deleting (§3.6)
        const { data: version, error: fetchError } = await supabase
            .from('landing_page_versions')
            .select(`
                id,
                config_id,
                landing_page_configs!inner (
                    tenant_id
                )
            `)
            .eq('id', versionId)
            .single()

        if (fetchError || !version) {
            return NextResponse.json(
                { error: 'Version not found' },
                { status: 404 }
            )
        }

        // Check tenant ownership
        const versionTenantId = (version as { landing_page_configs?: { tenant_id?: string } }).landing_page_configs?.tenant_id
        if (versionTenantId !== tenantId) {
            console.warn(`Tenant ownership mismatch: version belongs to ${versionTenantId}, requested by ${tenantId}`)
            return NextResponse.json(
                { error: 'Version does not belong to this tenant' },
                { status: 403 }
            )
        }

        // Now safe to delete
        const { error } = await supabase
            .from('landing_page_versions')
            .delete()
            .eq('id', versionId)

        if (error) {
            console.error('Error deleting version:', error)
            return NextResponse.json(
                { error: 'Failed to delete version' },
                { status: 500 }
            )
        }

        return NextResponse.json({ success: true })
    }
  ),
  { logAccess: true }
)
