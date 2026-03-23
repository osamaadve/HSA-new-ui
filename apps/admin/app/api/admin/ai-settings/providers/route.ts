import { NextRequest, NextResponse } from "next/server"
import { createSupabaseAdminClient } from "@/lib/supabase"
import { withPermissionCheck } from "@/lib/auth/api-permission-guard"

export const GET = withPermissionCheck(
    'ai_settings.view',
    async () => {
        try {
            const supabase = createSupabaseAdminClient()

            const { data, error } = await supabase.rpc("get_global_ai_providers")

            if (error) {
                console.error("Error fetching AI providers:", error)
                return NextResponse.json(
                    { error: "Failed to fetch AI providers" },
                    { status: 500 }
                )
            }

            return NextResponse.json({ providers: data || [] })
        } catch {
            return NextResponse.json(
                { error: "Internal server error" },
                { status: 500 }
            )
        }
    }
)

export const PUT = withPermissionCheck(
    'ai_settings.edit_providers',
    async (request: NextRequest) => {
        try {
            const body = await request.json()

            if (!body.provider) {
                return NextResponse.json(
                    { error: "Provider is required" },
                    { status: 400 }
                )
            }

            const supabase = createSupabaseAdminClient()

            const { data, error } = await supabase.rpc("update_global_ai_provider", {
                p_provider: body.provider,
                p_settings: body
            })

            if (error) {
                console.error("Error updating provider:", error)
                return NextResponse.json(
                    { error: "Failed to update provider" },
                    { status: 500 }
                )
            }

            if (!data?.success) {
                return NextResponse.json(
                    { error: data?.error || "Failed to update provider" },
                    { status: 400 }
                )
            }

            return NextResponse.json(data)
        } catch {
            return NextResponse.json(
                { error: "Internal server error" },
                { status: 500 }
            )
        }
    }
)
