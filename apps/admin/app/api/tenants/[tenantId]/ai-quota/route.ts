import { NextRequest, NextResponse } from "next/server"
import { createSupabaseAdminClient } from "@/lib/supabase"

export async function GET(
    request: NextRequest,
    { params }: { params: Promise<{ tenantId: string }> }
) {
    try {
        const { tenantId } = await params
        const supabase = createSupabaseAdminClient()

        // Check if tenant can send AI message (quota check)
        const { data, error } = await supabase.rpc("check_ai_quota", {
            p_tenant_id: tenantId,
        })

        if (error) {
            console.error("Error checking AI quota:", error)
            return NextResponse.json(
                { error: "Failed to check AI quota" },
                { status: 500 }
            )
        }

        return NextResponse.json({ quota: data })
    } catch (error) {
        console.error("AI quota GET error:", error)
        return NextResponse.json(
            { error: "Internal server error" },
            { status: 500 }
        )
    }
}
