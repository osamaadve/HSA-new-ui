import { NextResponse } from "next/server"
import { createSupabaseAdminClient } from "@/lib/supabase"
import { withPermissionCheck } from "@/lib/auth/api-permission-guard"

export const GET = withPermissionCheck(
    'ai_settings.view',
    async () => {
        try {
            const supabase = createSupabaseAdminClient()

            const { data, error } = await supabase.rpc("get_subscription_tiers")

            if (error) {
                console.error("Error fetching subscription tiers:", error)
                return NextResponse.json(
                    { error: "Failed to fetch subscription tiers" },
                    { status: 500 }
                )
            }

            return NextResponse.json({ tiers: data || [] })
        } catch {
            return NextResponse.json(
                { error: "Internal server error" },
                { status: 500 }
            )
        }
    }
)
