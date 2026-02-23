import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseAdminClient } from '@/lib/supabase'
import { withSystemAdminContext, RouteParams } from '@/lib/api/with-schema-context'

/**
 * DELETE /api/admin/tenants/[id]/landing-page/versions/[versionId]
 * Delete a specific version
 */
export const DELETE = withSystemAdminContext(
    async (request: NextRequest, context, routeParams) => {
        const versionId = (routeParams as RouteParams)?.params?.versionId
        const supabase = createSupabaseAdminClient()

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
)
