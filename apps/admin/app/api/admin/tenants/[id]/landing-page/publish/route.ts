import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseAdminClient } from '@/lib/supabase'
import { withSystemAdminContext, getRouteId } from '@/lib/api/with-schema-context'
import { withPermissionCheck } from '@/lib/auth/api-permission-guard'

/**
 * POST /api/admin/tenants/[id]/landing-page/publish
 * Publish landing page (draft → published)
 * Requires: tenant_settings.landing_pages_publish permission
 */
export const POST = withPermissionCheck(
  'tenant_settings.landing_pages_publish',
  withSystemAdminContext(
    async (request: NextRequest, context, routeParams) => {
        const tenantId = getRouteId(routeParams)
        const supabase = createSupabaseAdminClient()

        try {
            // Auto-create version snapshot before publishing (§5.4)
            try {
                const { data: config } = await supabase
                    .from('landing_page_configs')
                    .select('*')
                    .eq('tenant_id', tenantId)
                    .single()

                if (config) {
                    const { data: sections } = await supabase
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
                            name: `نشر تلقائي - ${new Date().toLocaleDateString('ar-SA')}`,
                            description: 'نسخة احتياطية تلقائية قبل النشر',
                            config_snapshot: config,
                            sections_snapshot: sections || [],
                        })
                }
            } catch (snapshotErr) {
                console.warn('Auto-snapshot before publish failed (non-blocking):', snapshotErr)
            }

            const { data, error } = await supabase.rpc('publish_landing_page', {
                p_tenant_id: tenantId
            })

            if (error) {
                console.error('Error publishing landing page:', error)
                return NextResponse.json(
                    { error: 'Failed to publish landing page' },
                    { status: 500 }
                )
            }

            // TODO: Invalidate cache if using Redis/Vercel KV
            // await cache.delete(`landing-page:${tenantId}:published`)

            return NextResponse.json(data)
        } catch (error) {
            console.error('Publish error:', error)
            return NextResponse.json(
                { error: 'Internal server error' },
                { status: 500 }
            )
        }
    }
  ),
  { logAccess: true }
)
