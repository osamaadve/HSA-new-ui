import { NextRequest, NextResponse } from "next/server"
import { withPermissionCheck } from "@/lib/auth/api-permission-guard"

export const POST = withPermissionCheck(
    'tenant_settings.ai_limits_edit',
    async (request: NextRequest, context) => {
        try {
            const { tenantId } = await context.params
            const supabase = context.supabase

            // Use RPC to clear suspension (upsert ensures row exists)
            const { data, error } = await supabase.rpc("manage_tenant_ai_limits", {
                p_tenant_id: tenantId,
                p_settings: {
                    suspendedUntil: null,
                    suspensionReason: null,
                },
                p_user_id: context.admin?.auth_user_id || null,
            })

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
                limits: data?.limits,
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
