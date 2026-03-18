import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseAdminClient } from '@/lib/supabase'
import { withSystemAdminContext, getRouteId, RouteParams } from '@/lib/api/with-schema-context'
import { withPermissionCheck } from '@/lib/auth/api-permission-guard'

/**
 * POST /api/admin/tenants/[id]/landing-page/versions/[versionId]/restore
 * Restore a specific version
 * Requires: tenant_settings.landing_pages permission
 */
export const POST = withPermissionCheck(
  'tenant_settings.landing_pages',
  withSystemAdminContext(
    async (request: NextRequest, context, routeParams) => {
        const tenantId = getRouteId(routeParams)
        const versionId = (routeParams as RouteParams)?.params?.versionId
        const supabase = createSupabaseAdminClient()

        // Get the version to restore
        const { data: version, error: versionError } = await supabase
            .from('landing_page_versions')
            .select('*')
            .eq('id', versionId)
            .single()

        if (versionError || !version) {
            return NextResponse.json(
                { error: 'Version not found' },
                { status: 404 }
            )
        }

        // Get current config (full data for auto-snapshot)
        const { data: config } = await supabase
            .from('landing_page_configs')
            .select('*')
            .eq('tenant_id', tenantId)
            .single()

        if (!config) {
            return NextResponse.json(
                { error: 'Landing page config not found' },
                { status: 404 }
            )
        }

        // Auto-create snapshot of current state before restore (§4.5)
        try {
            const { data: currentSections } = await supabase
                .from('landing_page_sections')
                .select('*')
                .eq('config_id', config.id)
                .order('display_order')

            const { data: maxVer } = await supabase
                .from('landing_page_versions')
                .select('version_number')
                .eq('config_id', config.id)
                .order('version_number', { ascending: false })
                .limit(1)
                .single()

            await supabase
                .from('landing_page_versions')
                .insert({
                    config_id: config.id,
                    version_number: (maxVer?.version_number || 0) + 1,
                    name: `قبل الاستعادة - ${new Date().toLocaleDateString('ar-SA')}`,
                    description: 'نسخة احتياطية تلقائية قبل استعادة نسخة سابقة',
                    config_snapshot: config,
                    sections_snapshot: currentSections || [],
                })
        } catch (snapshotErr) {
            console.warn('Auto-snapshot before restore failed (non-blocking):', snapshotErr)
        }

        // Restore config from snapshot (preserve id, tenant_id, created_at)
        const configSnapshot = version.config_snapshot as Record<string, unknown>
        // Exclude fields that shouldn't be restored
        // eslint-disable-next-line @typescript-eslint/no-unused-vars
        const { id: _id, tenant_id: _tenantId, created_at: _createdAt, ...configData } = configSnapshot
        
        const { error: configError } = await supabase
            .from('landing_page_configs')
            .update({
                ...configData,
                status: 'draft', // Reset to draft after restore
                updated_at: new Date().toISOString(),
            })
            .eq('id', config.id)

        if (configError) {
            console.error('Error restoring config:', configError)
            return NextResponse.json(
                { error: 'Failed to restore config' },
                { status: 500 }
            )
        }

        // Delete current sections
        await supabase
            .from('landing_page_sections')
            .delete()
            .eq('config_id', config.id)

        // Restore sections from snapshot
        const sectionsSnapshot = version.sections_snapshot as Record<string, unknown>[]
        if (sectionsSnapshot && sectionsSnapshot.length > 0) {
            const sectionsToInsert = sectionsSnapshot.map((section, index) => {
                // Destructure to exclude id, created_at, updated_at - let DB generate them
                // eslint-disable-next-line @typescript-eslint/no-unused-vars
                const { id: _a, created_at: _b, updated_at: _c, config_id: _d, display_order: _e, ...sectionData } = section as Record<string, unknown>
                return {
                    ...sectionData,
                    config_id: config.id,
                    display_order: index + 1, // 1-indexed (positive_display_order constraint)
                }
            })

            const { error: sectionsError } = await supabase
                .from('landing_page_sections')
                .insert(sectionsToInsert)

            if (sectionsError) {
                console.error('Error restoring sections:', sectionsError)
                return NextResponse.json(
                    { error: 'Failed to restore sections' },
                    { status: 500 }
                )
            }
        }

        return NextResponse.json({ success: true })
    }
  ),
  { logAccess: true }
)
