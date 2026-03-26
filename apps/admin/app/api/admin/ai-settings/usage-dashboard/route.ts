import { NextResponse } from "next/server"
import { withPermissionCheck } from "@/lib/auth/api-permission-guard"

export const GET = withPermissionCheck(
    'ai_settings.view',
    async (_req, { supabase }) => {
        try {
            const { data, error } = await supabase.rpc("get_ai_usage_dashboard_stats")

            if (error) {
                console.error("Error fetching AI usage dashboard stats:", error)
                return NextResponse.json(
                    { error: "Failed to fetch AI usage dashboard stats" },
                    { status: 500 }
                )
            }

            if (data && typeof data === "object" && "error" in data) {
                return NextResponse.json(
                    { error: (data as { error: string }).error },
                    { status: 403 }
                )
            }

            return NextResponse.json({ stats: data && typeof data === "object" ? data : {} })
        } catch (error) {
            console.error("AI usage dashboard GET error:", error)
            return NextResponse.json(
                { error: "Internal server error" },
                { status: 500 }
            )
        }
    }
)
