import { NextRequest, NextResponse } from "next/server"
import { createSupabaseAdminClient } from "@/lib/supabase"
import { withPermissionCheck } from "@/lib/auth/api-permission-guard"

export const GET = withPermissionCheck(
    'ai_settings.view',
    async (request: NextRequest, context) => {
        try {
            const { tier } = await context.params
            const supabase = createSupabaseAdminClient()

            const { data, error } = await supabase.rpc("get_subscription_tiers")

            if (error) {
                console.error("Error fetching tier:", error)
                return NextResponse.json(
                    { error: "Failed to fetch tier" },
                    { status: 500 }
                )
            }

            const tierData = (data || []).find((t: { tier: string }) => t.tier === tier)
            if (!tierData) {
                return NextResponse.json(
                    { error: "Tier not found" },
                    { status: 404 }
                )
            }

            return NextResponse.json({ tier: tierData })
        } catch {
            return NextResponse.json(
                { error: "Internal server error" },
                { status: 500 }
            )
        }
    }
)

export const PUT = withPermissionCheck(
    'ai_settings.edit_tiers',
    async (request: NextRequest, context) => {
        try {
            const { tier } = await context.params
            
            const body = await request.json()
            if (!body || typeof body !== "object" || Object.keys(body).length === 0) {
                return NextResponse.json({ error: "Settings body required" }, { status: 400 })
            }

            const supabase = createSupabaseAdminClient()

            const { data, error } = await supabase.rpc("update_subscription_tier", {
                p_tier: tier,
                p_settings: body
            })

            if (error) {
                console.error("Error updating tier:", error)
                return NextResponse.json(
                    { error: "Failed to update tier" },
                    { status: 500 }
                )
            }

            if (!data?.success) {
                return NextResponse.json(
                    { error: data?.error || "Failed to update tier" },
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
