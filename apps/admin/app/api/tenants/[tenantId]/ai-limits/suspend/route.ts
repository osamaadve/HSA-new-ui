import { NextRequest, NextResponse } from "next/server"
import { withPermissionCheck } from "@/lib/auth/api-permission-guard"

export const POST = withPermissionCheck(
    'tenant_settings.ai_limits_edit',
    async (request: NextRequest, context) => {
        try {
            const { tenantId } = await context.params
            const body = await request.json()
            const supabase = context.supabase

            if (!body.suspendedUntil) {
                return NextResponse.json(
                    { error: "suspendedUntil date is required" },
                    { status: 400 }
                )
            }

            const suspendDate = new Date(body.suspendedUntil)
            if (isNaN(suspendDate.getTime()) || suspendDate <= new Date()) {
                return NextResponse.json(
                    { error: "suspendedUntil must be a valid future date" },
                    { status: 400 }
                )
            }

            // Use RPC to ensure row is created if it doesn't exist (upsert)
            const { data, error } = await supabase.rpc("manage_tenant_ai_limits", {
                p_tenant_id: tenantId,
                p_settings: {
                    suspendedUntil: body.suspendedUntil,
                    suspensionReason: body.reason || null,
                },
                p_user_id: context.admin?.auth_user_id || null,
            })

            if (error) {
                console.error("Error suspending AI:", error)
                return NextResponse.json(
                    { error: "Failed to suspend AI" },
                    { status: 500 }
                )
            }

            return NextResponse.json({
                success: true,
                message: `AI suspended until ${body.suspendedUntil}`,
                limits: data?.limits,
            })
        } catch (error) {
            console.error("AI suspend error:", error)
            return NextResponse.json(
                { error: "Internal server error" },
                { status: 500 }
            )
        }
    }
)
