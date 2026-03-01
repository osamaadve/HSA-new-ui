import { NextRequest, NextResponse } from "next/server"
import { createSupabaseAdminClient } from "@/lib/supabase"

export async function GET(
    request: NextRequest,
    { params }: { params: Promise<{ tier: string }> }
) {
    try {
        const { tier } = await params
        const supabase = createSupabaseAdminClient()

        // Get all tiers and filter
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

export async function PUT(
    request: NextRequest,
    { params }: { params: Promise<{ tier: string }> }
) {
    try {
        const { tier } = await params
        const body = await request.json()
        const supabase = createSupabaseAdminClient()

        // Use RPC to update tier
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
