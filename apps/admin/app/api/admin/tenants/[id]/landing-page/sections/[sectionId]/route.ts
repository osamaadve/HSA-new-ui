import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseAdminClient } from '@/lib/supabase'
import { withSystemAdminContext, getRouteId, RouteParams } from '@/lib/api/with-schema-context'
import { withPermissionCheck } from '@/lib/auth/api-permission-guard'
import { landingPageSectionBaseSchema } from '@/lib/validations/landing-page'
import { z } from 'zod'

/**
 * PATCH /api/admin/tenants/[id]/landing-page/sections/[sectionId]
 * Update a landing page section
 * Requires: tenant_settings.landing_pages permission
 */
export const PATCH = withPermissionCheck(
  'tenant_settings.landing_pages',
  withSystemAdminContext(
    async (request: NextRequest, context, routeParams) => {
        const tenantId = getRouteId(routeParams)
        const sectionId = (routeParams as RouteParams)?.params?.sectionId
        const supabase = createSupabaseAdminClient()

        try {
            const body = await request.json()
            const validated = landingPageSectionBaseSchema.partial().parse(body)

            // Verify section belongs to the tenant's config before updating (§6.2)
            const { data: section, error: fetchError } = await supabase
                .from('landing_page_sections')
                .select(`
                    id,
                    config_id,
                    landing_page_configs!inner (
                        tenant_id
                    )
                `)
                .eq('id', sectionId)
                .single()

            if (fetchError || !section) {
                return NextResponse.json(
                    { error: 'Section not found' },
                    { status: 404 }
                )
            }

            // Check tenant ownership
            const sectionTenantId = (section as { landing_page_configs?: { tenant_id?: string } }).landing_page_configs?.tenant_id
            if (sectionTenantId !== tenantId) {
                console.warn(`Tenant ownership mismatch: section belongs to ${sectionTenantId}, requested by ${tenantId}`)
                return NextResponse.json(
                    { error: 'Section does not belong to this tenant' },
                    { status: 403 }
                )
            }

            // Now safe to update
            const { data, error } = await supabase
                .from('landing_page_sections')
                .update(validated)
                .eq('id', sectionId)
                .select()
                .single()

            if (error) {
                console.error('Error updating section:', error)
                return NextResponse.json(
                    { error: 'Failed to update section' },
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

            console.error('Section PATCH error:', error)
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
 * DELETE /api/admin/tenants/[id]/landing-page/sections/[sectionId]
 * Delete a landing page section
 * Requires: tenant_settings.landing_pages permission
 */
export const DELETE = withPermissionCheck(
  'tenant_settings.landing_pages',
  withSystemAdminContext(
    async (request: NextRequest, context, routeParams) => {
        const tenantId = getRouteId(routeParams)
        const sectionId = (routeParams as RouteParams)?.params?.sectionId
        const supabase = createSupabaseAdminClient()

        try {
            // Verify section belongs to the tenant's config before deleting
            const { data: section, error: fetchError } = await supabase
                .from('landing_page_sections')
                .select(`
                    id,
                    config_id,
                    landing_page_configs!inner (
                        tenant_id
                    )
                `)
                .eq('id', sectionId)
                .single()

            if (fetchError || !section) {
                return NextResponse.json(
                    { error: 'Section not found' },
                    { status: 404 }
                )
            }

            // Check tenant ownership
            const sectionTenantId = (section as { landing_page_configs?: { tenant_id?: string } }).landing_page_configs?.tenant_id
            if (sectionTenantId !== tenantId) {
                console.warn(`Tenant ownership mismatch: section belongs to ${sectionTenantId}, requested by ${tenantId}`)
                return NextResponse.json(
                    { error: 'Section does not belong to this tenant' },
                    { status: 403 }
                )
            }

            // Now safe to delete
            const { error } = await supabase
                .from('landing_page_sections')
                .delete()
                .eq('id', sectionId)

            if (error) {
                console.error('Error deleting section:', error)
                return NextResponse.json(
                    { error: 'Failed to delete section' },
                    { status: 500 }
                )
            }

            return NextResponse.json({ success: true })
        } catch (error) {
            console.error('Section DELETE error:', error)
            return NextResponse.json(
                { error: 'Internal server error' },
                { status: 500 }
            )
        }
    }
  ),
  { logAccess: true }
)
