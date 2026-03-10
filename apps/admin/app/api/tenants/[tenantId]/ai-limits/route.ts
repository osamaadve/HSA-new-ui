import { NextRequest, NextResponse } from "next/server"
import { createSupabaseAdminClient } from "@/lib/supabase"
import { withPermissionCheck } from "@/lib/auth/api-permission-guard"

export const GET = withPermissionCheck(
    'tenant_settings.ai_limits',
    async (request: NextRequest, context) => {
        try {
            const { tenantId } = await context.params
            const supabase = createSupabaseAdminClient()

            // Get effective AI limits for tenant (merged tier + overrides)
            const { data, error } = await supabase.rpc("get_tenant_ai_limits", {
                p_tenant_id: tenantId,
            })

            if (error) {
                console.error("Error fetching AI limits:", error)
                return NextResponse.json(
                    { error: "Failed to fetch AI limits" },
                    { status: 500 }
                )
            }

            return NextResponse.json({ limits: data })
        } catch (error) {
            console.error("AI limits GET error:", error)
            return NextResponse.json(
                { error: "Internal server error" },
                { status: 500 }
            )
        }
    }
)

export const PUT = withPermissionCheck(
    'tenant_settings.ai_limits_edit',
    async (request: NextRequest, context) => {
        try {
            const { tenantId } = await context.params
            const body = await request.json()
            const supabase = createSupabaseAdminClient()

            // Upsert AI limits for this tenant
            const { data, error } = await supabase.rpc("upsert_tenant_ai_limits", {
                p_tenant_id: tenantId,
                p_settings: body,
                p_user_id: context.admin?.auth_user_id || null,
            })

            if (error) {
                console.error("Error updating AI limits:", error)
                return NextResponse.json(
                    { error: "Failed to update AI limits" },
                    { status: 500 }
                )
            }

            return NextResponse.json(data)
        } catch (error) {
            console.error("AI limits PUT error:", error)
            return NextResponse.json(
                { error: "Internal server error" },
                { status: 500 }
            )
        }
    }
)

export const DELETE = withPermissionCheck(
    'tenant_settings.ai_limits_edit',
    async (request: NextRequest, context) => {
        try {
            const { tenantId } = await context.params
            const supabase = createSupabaseAdminClient()

            // Delete tenant-specific limits (will fall back to tier defaults)
            const { error } = await supabase
                .from("tenant_ai_limits")
                .delete()
                .eq("tenant_id", tenantId)

            if (error) {
                console.error("Error deleting AI limits:", error)
                return NextResponse.json(
                    { error: "Failed to reset AI limits" },
                    { status: 500 }
                )
            }

            return NextResponse.json({ success: true, message: "Reset to tier defaults" })
        } catch (error) {
            console.error("AI limits DELETE error:", error)
            return NextResponse.json(
                { error: "Internal server error" },
                { status: 500 }
            )
        }
    }
)
