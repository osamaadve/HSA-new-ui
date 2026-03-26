import { NextRequest, NextResponse } from "next/server"
import { withPermissionCheck } from "@/lib/auth/api-permission-guard"

export const GET = withPermissionCheck(
    'tenant_settings.ai_limits',
    async (request: NextRequest, context) => {
        try {
            const { tenantId } = await context.params
            const supabase = context.supabase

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
            const supabase = context.supabase

            // Manage AI limits for this tenant (supports upsert, reset, clear_fields)
            const { data, error } = await supabase.rpc("manage_tenant_ai_limits", {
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
            const body = await request.json().catch(() => ({}))
            const supabase = context.supabase

            // Reset tenant-specific limits to tier defaults
            // Respects _resetType and _resetUsage from the request body
            const { data, error } = await supabase.rpc("manage_tenant_ai_limits", {
                p_tenant_id: tenantId,
                p_settings: {
                    _operation: "reset",
                    _resetType: body._resetType || "overrides_only",
                    _resetUsage: body._resetUsage || false,
                },
                p_user_id: context.admin?.auth_user_id || null,
            })

            if (error) {
                console.error("Error resetting AI limits:", error)
                return NextResponse.json(
                    { error: "Failed to reset AI limits" },
                    { status: 500 }
                )
            }

            return NextResponse.json(data)
        } catch (error) {
            console.error("AI limits DELETE error:", error)
            return NextResponse.json(
                { error: "Internal server error" },
                { status: 500 }
            )
        }
    }
)
