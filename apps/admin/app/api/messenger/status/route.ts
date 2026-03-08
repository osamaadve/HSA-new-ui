import { NextRequest, NextResponse } from "next/server"
import { createClient } from "@supabase/supabase-js"

/**
 * API Route: GET /api/messenger/status
 * 
 * Returns the configuration status of Messenger for a tenant.
 */

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY!

export async function GET(request: NextRequest) {
    try {
        const searchParams = request.nextUrl.searchParams
        const tenantId = searchParams.get("tenantId")

        if (!tenantId) {
            return NextResponse.json(
                { error: "Missing tenantId parameter" },
                { status: 400 }
            )
        }

        // Use service role to fetch config
        const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)

        const { data, error } = await supabase.rpc("get_messenger_config", {
            p_tenant_id: tenantId
        })

        if (error) {
            console.error("Error fetching Messenger config:", error)
            return NextResponse.json({
                isConfigured: false,
                isEnabled: false,
                error: error.message,
            })
        }

        const config = data?.[0]
        // Config is valid if we have page_id AND (page_access_token OR system_user_access_token)
        const hasValidToken = !!(config?.config?.page_access_token || config?.config?.system_user_access_token)
        const isConfigured = !!(config?.config?.page_id && hasValidToken)
        const isEnabled = config?.is_enabled || false

        return NextResponse.json({
            isConfigured,
            isEnabled,
            pageId: config?.config?.page_id || null,
            pageName: config?.config?.page_name || null,
            hasPageAccessToken: !!config?.config?.page_access_token,
            hasSystemUserToken: !!config?.config?.system_user_access_token,
        })
    } catch (error) {
        console.error("API error fetching Messenger status:", error)
        return NextResponse.json(
            {
                isConfigured: false,
                isEnabled: false,
                error: error instanceof Error ? error.message : "Internal server error"
            },
            { status: 500 }
        )
    }
}
