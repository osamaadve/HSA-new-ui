import { NextRequest, NextResponse } from "next/server"
import { createSupabaseAdminClient } from "@/lib/supabase"
import { withPermissionCheck } from "@/lib/auth/api-permission-guard"

export const GET = withPermissionCheck(
    'ai_settings.view',
    async (request: NextRequest) => {
        try {
            const { searchParams } = new URL(request.url)
            const threshold = parseInt(searchParams.get("threshold") || "80", 10)

            const supabase = createSupabaseAdminClient()

            const { data, error } = await supabase.rpc("get_ai_usage_warnings", {
                p_threshold_pct: Math.max(1, Math.min(100, threshold)),
            })

            if (error) {
                console.error("Error fetching AI usage warnings:", error)
                return NextResponse.json(
                    { error: "Failed to fetch AI usage warnings" },
                    { status: 500 }
                )
            }

            return NextResponse.json({ warnings: data || [] })
        } catch (error) {
            console.error("AI usage warnings GET error:", error)
            return NextResponse.json(
                { error: "Internal server error" },
                { status: 500 }
            )
        }
    }
)
