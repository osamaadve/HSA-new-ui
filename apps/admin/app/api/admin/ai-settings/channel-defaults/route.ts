import { NextResponse } from "next/server"
import { createSupabaseAdminClient } from "@/lib/supabase"
import { withPermissionCheck } from "@/lib/auth/api-permission-guard"

export const GET = withPermissionCheck(
    'ai_settings.view',
    async () => {
        try {
            const supabase = createSupabaseAdminClient()

            const { data, error } = await supabase.rpc("get_channel_defaults")

            if (error) {
                console.error("Error fetching channel defaults:", error)
                return NextResponse.json(
                    { error: "Failed to fetch channel defaults" },
                    { status: 500 }
                )
            }

            return NextResponse.json({ channels: data || [] })
        } catch {
            return NextResponse.json(
                { error: "Internal server error" },
                { status: 500 }
            )
        }
    }
)
