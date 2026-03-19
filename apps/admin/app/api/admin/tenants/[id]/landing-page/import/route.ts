import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseAdminClient } from '@/lib/supabase'
import { withSystemAdminContext, getRouteId } from '@/lib/api/with-schema-context'
import { withPermissionCheck } from '@/lib/auth/api-permission-guard'
import { landingPageConfigSchema, landingPageSectionBaseSchema } from '@/lib/validations/landing-page'
import { z } from 'zod'

/**
 * POST /api/admin/tenants/[id]/landing-page/import
 * Import landing page from JSON
 * Requires: tenant_settings.landing_pages permission
 */
export const POST = withPermissionCheck(
  'tenant_settings.landing_pages',
  withSystemAdminContext(
    async (request: NextRequest, context, routeParams) => {
        const tenantId = getRouteId(routeParams)
        const importData = await request.json()
        const supabase = createSupabaseAdminClient()

        // Validate import structure
        if (!importData.config) {
            return NextResponse.json(
                { error: 'Invalid import format - missing config' },
                { status: 400 }
            )
        }

        // Validate config against schema (§2.4)
        try {
            landingPageConfigSchema.partial().parse(importData.config)
        } catch (validationError) {
            if (validationError instanceof z.ZodError) {
                return NextResponse.json(
                    { error: 'Invalid config data', details: validationError.errors },
                    { status: 400 }
                )
            }
        }

        // Validate sections if present (§2.4)
        if (importData.sections && Array.isArray(importData.sections)) {
            try {
                importData.sections.forEach((section: unknown) => {
                    landingPageSectionBaseSchema.partial().parse(section)
                })
            } catch (validationError) {
                if (validationError instanceof z.ZodError) {
                    return NextResponse.json(
                        { error: 'Invalid section data', details: validationError.errors },
                        { status: 400 }
                    )
                }
            }
        }

        // Get existing config
        const { data: existingConfig } = await supabase
            .from('landing_page_configs')
            .select('id')
            .eq('tenant_id', tenantId)
            .single()

        if (existingConfig) {
            // Update existing config
            const { error: configError } = await supabase
                .from('landing_page_configs')
                .update({
                    ...importData.config,
                    id: existingConfig.id,
                    tenant_id: tenantId,
                    status: 'draft',
                    updated_at: new Date().toISOString(),
                })
                .eq('id', existingConfig.id)

            if (configError) {
                console.error('Error updating config:', configError)
                return NextResponse.json(
                    { error: 'Failed to import config' },
                    { status: 500 }
                )
            }

            // Delete existing sections
            await supabase
                .from('landing_page_sections')
                .delete()
                .eq('config_id', existingConfig.id)

            // Import sections
            if (importData.sections && importData.sections.length > 0) {
                const sectionsToInsert = importData.sections.map((section: Record<string, unknown>, index: number) => ({
                    ...section,
                    config_id: existingConfig.id,
                    display_order: index + 1, // 1-based, not 0-based (DB constraint requires > 0)
                }))

                await supabase
                    .from('landing_page_sections')
                    .insert(sectionsToInsert)
            }

            return NextResponse.json({ success: true, configId: existingConfig.id })
        } else {
            // Create new config
            const { data: newConfig, error: configError } = await supabase
                .from('landing_page_configs')
                .insert({
                    ...importData.config,
                    tenant_id: tenantId,
                    status: 'draft',
                })
                .select('id')
                .single()

            if (configError || !newConfig) {
                console.error('Error creating config:', configError)
                return NextResponse.json(
                    { error: 'Failed to import config' },
                    { status: 500 }
                )
            }

            // Import sections
            if (importData.sections && importData.sections.length > 0) {
                const sectionsToInsert = importData.sections.map((section: Record<string, unknown>, index: number) => ({
                    ...section,
                    config_id: newConfig.id,
                    display_order: index + 1, // 1-based, not 0-based (DB constraint requires > 0)
                }))

                await supabase
                    .from('landing_page_sections')
                    .insert(sectionsToInsert)
            }

            return NextResponse.json({ success: true, configId: newConfig.id })
        }
    }
  ),
  { logAccess: true }
)
