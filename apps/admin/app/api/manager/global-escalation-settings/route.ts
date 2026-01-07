import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase'
import { withManagerContext } from '@/lib/api/with-schema-context'

// =====================================================
// Manager Global Escalation Settings API
// =====================================================
// GET /api/manager/global-escalation-settings - Get global escalation settings (read-only)
// These are the tenant-wide settings configured by the system admin
// =====================================================

export const GET = withManagerContext(async (
    request: NextRequest,
    context: any
) => {
    try {
        if (!context.tenantId) {
            return NextResponse.json(
                { error: 'Tenant context required' },
                { status: 400 }
            )
        }

        // Use server client with user's session for RPC call
        const supabase = await createSupabaseServerClient()

        // Call the PUBLIC wrapper RPC with tenant_id parameter
        // This routes to the tenant-specific get_global_escalation_settings function
        // which validates that the user is a support_manager or system_admin
        const { data, error } = await supabase.rpc('get_global_escalation_settings', {
            tenant_id_param: context.tenantId
        })

        if (error) {
            console.error('Error getting global escalation settings:', error)
            return NextResponse.json(
                { error: 'Failed to get global escalation settings', details: error.message },
                { status: 500 }
            )
        }

        if (data && !data.success) {
            const statusCode = data.error?.includes('permission') ? 403 : 400
            return NextResponse.json(
                { error: data.error || 'Failed to get global escalation settings' },
                { status: statusCode }
            )
        }

        return NextResponse.json({
            success: true,
            settings: data?.settings || {}
        })

    } catch (error) {
        console.error('Get global escalation settings API error:', error)
        return NextResponse.json(
            { error: 'Internal server error' },
            { status: 500 }
        )
    }
})
