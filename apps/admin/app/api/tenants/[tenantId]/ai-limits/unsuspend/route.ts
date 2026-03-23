import { NextRequest, NextResponse } from "next/server"
import { createSupabaseAdminClient } from "@/lib/supabase"
import { withPermissionCheck } from "@/lib/auth/api-permission-guard"

export const POST = withPermissionCheck(
    'tenant_settings.ai_limits_edit',
    async (request: NextRequest, context) => {
        try {
            const { tenantId } = await context.params
            const supabase = createSupabaseAdminClient()

            const { error } = await supabase
                .from("tenant_ai_limits")
                .update({
                    suspended_until: null,
                    suspension_reason: null,
                })
                .eq("tenant_id", tenantId)

            if (error) {
                console.error("Error unsuspending AI:", error)
                return NextResponse.json(
                    { error: "Failed to unsuspend AI" },
                    { status: 500 }
                )
            }

            return NextResponse.json({
                success: true,
                message: "AI unsuspended successfully",
            })
        } catch (error) {
            console.error("AI unsuspend error:", error)
            return NextResponse.json(
                { error: "Internal server error" },
                { status: 500 }
            )
        }
    }
)
