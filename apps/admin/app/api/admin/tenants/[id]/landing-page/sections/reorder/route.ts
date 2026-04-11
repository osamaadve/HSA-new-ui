import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseAdminClient } from '@/lib/supabase'
import { withSystemAdminContext } from '@/lib/api/with-schema-context'
import { withPermissionCheck } from '@/lib/auth/api-permission-guard'
import { sectionReorderSchema } from '@/lib/validations/landing-page'
import { z } from 'zod'

/**
 * POST /api/admin/tenants/[id]/landing-page/sections/reorder
 * Reorder landing page sections (drag & drop)
 * Requires: tenant_settings.landing_pages permission
 */
export const POST = withPermissionCheck(
  'tenant_settings.landing_pages',
  withSystemAdminContext(
    async (request: NextRequest) => {
        const supabase = createSupabaseAdminClient()

        try {
            const body = await request.json()
            const { sections } = sectionReorderSchema.parse(body)

            // Use RPC for atomic transaction
            const { error } = await supabase.rpc('reorder_landing_page_sections', {
                p_sections: sections
            })

            if (error) {
                console.error('Error reordering sections:', error)
                return NextResponse.json(
                    { error: 'Failed to reorder sections' },
                    { status: 500 }
                )
            }

            return NextResponse.json({ success: true })
        } catch (error) {
            if (error instanceof z.ZodError) {
                return NextResponse.json(
                    { error: 'Validation failed', details: error.errors },
                    { status: 400 }
                )
            }

            console.error('Reorder error:', error)
            return NextResponse.json(
                { error: 'Internal server error' },
                { status: 500 }
            )
        }
    }
  ),
  { logAccess: true }
)
