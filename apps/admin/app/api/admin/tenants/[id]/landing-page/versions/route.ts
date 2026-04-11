import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseAdminClient } from '@/lib/supabase'
import { withSystemAdminContext, getRouteId } from '@/lib/api/with-schema-context'
import { withPermissionCheck } from '@/lib/auth/api-permission-guard'

/**
 * GET /api/admin/tenants/[id]/landing-page/versions
 * List all versions for the tenant's landing page
 * Requires: tenant_settings.landing_pages permission
 */
export const GET = withPermissionCheck(
  'tenant_settings.landing_pages',
  withSystemAdminContext(
    async (request: NextRequest, context, routeParams) => {
        const tenantId = getRouteId(routeParams)
        const supabase = createSupabaseAdminClient()

        // Get config ID for this tenant
        const { data: config } = await supabase
            .from('landing_page_configs')
            .select('id')
            .eq('tenant_id', tenantId)
            .single()

        if (!config) {
            return NextResponse.json({ versions: [] })
        }

        // Get versions
        const { data: versions, error } = await supabase
            .from('landing_page_versions')
            .select('id, version_number, name, description, created_at, created_by')
            .eq('config_id', config.id)
            .order('version_number', { ascending: false })
            .limit(50)

        if (error) {
            console.error('Error fetching versions:', error)
            return NextResponse.json({ versions: [] })
        }

        return NextResponse.json({ versions: versions || [] })
    }
  ),
  { logAccess: true }
)

/**
 * POST /api/admin/tenants/[id]/landing-page/versions
 * Create a new version snapshot
 * Requires: tenant_settings.landing_pages permission
 */
export const POST = withPermissionCheck(
  'tenant_settings.landing_pages',
  withSystemAdminContext(
    async (request: NextRequest, context, routeParams) => {
        const tenantId = getRouteId(routeParams)
        const body = await request.json()
        const supabase = createSupabaseAdminClient()

        // Get config ID for this tenant
        const { data: config } = await supabase
            .from('landing_page_configs')
            .select('id')
            .eq('tenant_id', tenantId)
            .single()

        if (!config) {
            return NextResponse.json(
                { error: 'Landing page config not found' },
                { status: 404 }
            )
        }

        // Get current max version number
        const { data: maxVersion } = await supabase
            .from('landing_page_versions')
            .select('version_number')
            .eq('config_id', config.id)
            .order('version_number', { ascending: false })
            .limit(1)
            .single()

        const newVersionNumber = (maxVersion?.version_number || 0) + 1

        // Create version
        const { data: version, error } = await supabase
            .from('landing_page_versions')
            .insert({
                config_id: config.id,
                version_number: newVersionNumber,
                name: body.name || `Version ${newVersionNumber}`,
                description: body.description,
                config_snapshot: body.config,
                sections_snapshot: body.sections || [],
                created_by: context.userId,
            })
            .select()
            .single()

        if (error) {
            console.error('Error creating version:', error)
            return NextResponse.json(
                { error: 'Failed to create version' },
                { status: 500 }
            )
        }

        // Cleanup: enforce max 20 versions per config (§5.5, §7.6)
        const MAX_VERSIONS = 20
        try {
            const { data: allVersions } = await supabase
                .from('landing_page_versions')
                .select('id')
                .eq('config_id', config.id)
                .order('version_number', { ascending: false })

            if (allVersions && allVersions.length > MAX_VERSIONS) {
                const idsToDelete = allVersions.slice(MAX_VERSIONS).map(v => v.id)
                await supabase
                    .from('landing_page_versions')
                    .delete()
                    .in('id', idsToDelete)
            }
        } catch (cleanupErr) {
            console.warn('Version cleanup failed (non-blocking):', cleanupErr)
        }

        return NextResponse.json({ success: true, version })
    }
  ),
  { logAccess: true }
)
