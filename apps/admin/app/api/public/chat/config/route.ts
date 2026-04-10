import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

/**
 * GET /api/public/chat/config?tenant_id=xxx
 * 
 * Public endpoint to get web chat configuration for a tenant.
 * Used by landing page chat widget to check if chat is enabled
 * and retrieve display settings. No auth required.
 */
export async function GET(request: NextRequest) {
    const tenantId = request.nextUrl.searchParams.get('tenant_id')

    if (!tenantId) {
        return NextResponse.json(
            { error: 'tenant_id is required' },
            { status: 400 }
        )
    }

    const supabase = createClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.SUPABASE_SERVICE_ROLE_KEY!
    )

    try {
        const { data, error } = await supabase.rpc('get_web_chat_config', {
            p_tenant_id: tenantId,
        })

        if (error) {
            console.error('Web chat config error:', error)
            return NextResponse.json(
                { error: 'Failed to fetch chat config' },
                { status: 500 }
            )
        }

        return NextResponse.json(data || { enabled: false })
    } catch (error) {
        console.error('Public chat config error:', error)
        return NextResponse.json(
            { error: 'Internal server error' },
            { status: 500 }
        )
    }
}
