import { NextRequest, NextResponse } from "next/server"
import { createSupabaseAdminClient } from "@/lib/supabase"
import { withPermissionCheck } from "@/lib/auth/api-permission-guard"

export const POST = withPermissionCheck(
    'tenant_settings.ai_limits_edit',
    async (request: NextRequest, context) => {
        try {
            const { tenantId } = await context.params
            const body = await request.json()
            const supabase = createSupabaseAdminClient()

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

            const { error } = await supabase
                .from("tenant_ai_limits")
                .update({
                    suspended_until: body.suspendedUntil,
                    suspension_reason: body.reason || null,
                })
                .eq("tenant_id", tenantId)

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
