import { NextRequest, NextResponse } from "next/server"
import { createSupabaseAdminClient } from "@/lib/supabase"

export async function GET(
    request: NextRequest,
    { params }: { params: Promise<{ tenantId: string }> }
) {
    try {
        const { tenantId } = await params
        const supabase = createSupabaseAdminClient()

        // Get usage stats from tenant_ai_limits
        const { data, error } = await supabase
            .from("tenant_ai_limits")
            .select(`
                messages_today,
                messages_this_month,
                tokens_this_month,
                last_daily_reset,
                last_monthly_reset,
                total_messages_all_time,
                total_tokens_all_time,
                total_sessions_all_time,
                total_tickets_created,
                total_escalations
            `)
            .eq("tenant_id", tenantId)
            .single()

        if (error && error.code !== "PGRST116") {
            console.error("Error fetching AI usage:", error)
            return NextResponse.json(
                { error: "Failed to fetch AI usage" },
                { status: 500 }
            )
        }

        // Return default values if no data
        const usage = data || {
            messages_today: 0,
            messages_this_month: 0,
            tokens_this_month: 0,
            last_daily_reset: new Date().toISOString(),
            last_monthly_reset: new Date().toISOString(),
            total_messages_all_time: 0,
            total_tokens_all_time: 0,
            total_sessions_all_time: 0,
            total_tickets_created: 0,
            total_escalations: 0
        }

        return NextResponse.json({ usage })
    } catch (error) {
        console.error("AI usage GET error:", error)
        return NextResponse.json(
            { error: "Internal server error" },
            { status: 500 }
        )
    }
}

export async function POST(
    request: NextRequest,
    { params }: { params: Promise<{ tenantId: string }> }
) {
    try {
        const { tenantId } = await params
        const { action } = await request.json()
        const supabase = createSupabaseAdminClient()

        if (action === "reset_daily") {
            const { error } = await supabase
                .from("tenant_ai_limits")
                .update({
                    messages_today: 0,
                    last_daily_reset: new Date().toISOString()
                })
                .eq("tenant_id", tenantId)

            if (error) {
                return NextResponse.json(
                    { error: "Failed to reset daily usage" },
                    { status: 500 }
                )
            }

            return NextResponse.json({ success: true, message: "Daily usage reset" })
        }

        if (action === "reset_monthly") {
            const { error } = await supabase
                .from("tenant_ai_limits")
                .update({
                    messages_this_month: 0,
                    tokens_this_month: 0,
                    last_monthly_reset: new Date().toISOString()
                })
                .eq("tenant_id", tenantId)

            if (error) {
                return NextResponse.json(
                    { error: "Failed to reset monthly usage" },
                    { status: 500 }
                )
            }

            return NextResponse.json({ success: true, message: "Monthly usage reset" })
        }

        return NextResponse.json(
            { error: "Invalid action" },
            { status: 400 }
        )
    } catch (error) {
        console.error("AI usage POST error:", error)
        return NextResponse.json(
            { error: "Internal server error" },
            { status: 500 }
        )
    }
}
