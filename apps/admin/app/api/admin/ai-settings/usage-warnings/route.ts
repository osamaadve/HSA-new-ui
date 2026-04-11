import { NextRequest, NextResponse } from "next/server"
import { withPermissionCheck } from "@/lib/auth/api-permission-guard"

export const GET = withPermissionCheck(
    'ai_settings.view',
    async (request: NextRequest, { admin, supabase }) => {
        try {
            const { searchParams } = new URL(request.url)
            const threshold = parseInt(searchParams.get("threshold") || "80", 10)

            const { data, error } = await supabase.rpc("get_ai_usage_warnings", {
                p_threshold_pct: Math.max(1, Math.min(100, threshold)),
                p_tenant_ids: admin.assigned_tenant_ids,
            })

            if (error) {
                console.error("Error fetching AI usage warnings:", error)
                return NextResponse.json(
                    { error: "Failed to fetch AI usage warnings" },
                    { status: 500 }
                )
            }

            if (data && typeof data === "object" && "error" in data && !Array.isArray(data)) {
                return NextResponse.json(
                    { error: (data as { error: string }).error },
                    { status: 403 }
                )
            }

            return NextResponse.json({ warnings: Array.isArray(data) ? data : [] })
        } catch (error) {
            console.error("AI usage warnings GET error:", error)
            return NextResponse.json(
                { error: "Internal server error" },
                { status: 500 }
            )
        }
    }
)
