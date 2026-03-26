import { NextRequest, NextResponse } from "next/server"
import { createSupabaseAdminClient } from "@/lib/supabase"
import { withPermissionCheck } from "@/lib/auth/api-permission-guard"

export const GET = withPermissionCheck(
    'tenant_settings.ai_limits',
    async (request: NextRequest, context) => {
        try {
            const { tenantId } = await context.params
            const supabase = createSupabaseAdminClient()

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
)
