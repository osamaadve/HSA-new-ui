import { NextRequest, NextResponse } from "next/server"
import { createSupabaseAdminClient } from "@/lib/supabase"

export async function GET(
    request: NextRequest,
    { params }: { params: Promise<{ tenantId: string }> }
) {
    try {
        const { tenantId } = await params
        const supabase = createSupabaseAdminClient()

        // Get all AI settings for this tenant
        const { data, error } = await supabase.rpc("get_tenant_ai_settings", {
            p_tenant_id: tenantId,
        })

        if (error) {
            console.error("Error fetching AI settings:", error)
            return NextResponse.json(
                { error: "Failed to fetch AI settings" },
                { status: 500 }
            )
        }

        return NextResponse.json({ settings: data || [] })
    } catch (error) {
        console.error("AI settings GET error:", error)
        return NextResponse.json(
            { error: "Internal server error" },
            { status: 500 }
        )
    }
}
