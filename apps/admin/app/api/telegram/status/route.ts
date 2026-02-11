import { NextRequest, NextResponse } from "next/server"
import { createClient } from "@supabase/supabase-js"

/**
 * API Route: GET /api/telegram/status
 * 
 * Returns the configuration status of Telegram for a tenant.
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

        const { data, error } = await supabase.rpc("get_telegram_config", {
            p_tenant_id: tenantId
        })

        if (error) {
            console.error("Error fetching Telegram config:", error)
            return NextResponse.json({
                isConfigured: false,
                isEnabled: false,
                error: error.message,
            })
        }

        const config = data?.[0]
        const isConfigured = !!(config?.config?.bot_token)
        const isEnabled = config?.is_enabled || false

        return NextResponse.json({
            isConfigured,
            isEnabled,
            botUsername: config?.config?.bot_username || null,
        })
    } catch (error) {
        console.error("API error fetching Telegram status:", error)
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
