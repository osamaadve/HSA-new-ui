import { NextRequest, NextResponse } from "next/server"
import { createSupabaseAdminClient } from "@/lib/supabase"
import { withPermissionCheck } from "@/lib/auth/api-permission-guard"

export const DELETE = withPermissionCheck(
    'tenant_settings.ai_credentials_edit',
    async (request: NextRequest, context) => {
        try {
            const { tenantId, credentialId } = await context.params
            const supabase = createSupabaseAdminClient()

            // Delete the credential
            const { data, error } = await supabase.rpc("delete_tenant_ai_credential", {
                p_tenant_id: tenantId,
                p_credential_id: credentialId,
            })

            if (error) {
                console.error("Error deleting AI credential:", error)
                return NextResponse.json(
                    { error: "Failed to delete AI credential" },
                    { status: 500 }
                )
            }

            if (!data?.success) {
                return NextResponse.json(
                    { error: data?.error || "Failed to delete credential" },
                    { status: 400 }
                )
            }

            return NextResponse.json(data)
        } catch (error) {
            console.error("AI credential DELETE error:", error)
            return NextResponse.json(
                { error: "Internal server error" },
                { status: 500 }
            )
        }
    }
)

export const PUT = withPermissionCheck(
    'tenant_settings.ai_credentials_edit',
    async (request: NextRequest, context) => {
        try {
            const { tenantId, credentialId } = await context.params
            const body = await request.json()
            const supabase = createSupabaseAdminClient()

            if (!body || typeof body !== "object" || Object.keys(body).length === 0) {
                return NextResponse.json(
                    { error: "Request body is required" },
                    { status: 400 }
                )
            }

            // Build update object from allowed fields only
            const allowedFields: Record<string, string> = {
                keyName: "key_name",
                priority: "priority",
                dailyLimit: "daily_request_limit",
                hourlyLimit: "hourly_request_limit",
                monthlyTokenLimit: "monthly_token_limit",
            }

            const updateData: Record<string, unknown> = {}
            for (const [uiKey, dbKey] of Object.entries(allowedFields)) {
                if (uiKey in body) {
                    updateData[dbKey] = body[uiKey]
                }
            }

            if (Object.keys(updateData).length === 0) {
                return NextResponse.json(
                    { error: "No valid fields to update" },
                    { status: 400 }
                )
            }

            const { error } = await supabase
                .from("tenant_ai_credentials")
                .update(updateData)
                .eq("id", credentialId)
                .eq("tenant_id", tenantId)

            if (error) {
                console.error("Error updating AI credential:", error)
                return NextResponse.json(
                    { error: "Failed to update AI credential" },
                    { status: 500 }
                )
            }

            return NextResponse.json({ success: true, message: "Credential updated" })
        } catch (error) {
            console.error("AI credential PUT error:", error)
            return NextResponse.json(
                { error: "Internal server error" },
                { status: 500 }
            )
        }
    }
)

export const PATCH = withPermissionCheck(
    'tenant_settings.ai_credentials_edit',
    async (request: NextRequest, context) => {
        try {
            const { tenantId, credentialId } = await context.params
            const body = await request.json()
            const supabase = createSupabaseAdminClient()

            // Toggle credential active status
            if (typeof body.isActive === "boolean") {
                const { data, error } = await supabase.rpc("toggle_tenant_ai_credential", {
                    p_tenant_id: tenantId,
                    p_credential_id: credentialId,
                    p_is_active: body.isActive,
                })

                if (error) {
                    console.error("Error toggling AI credential:", error)
                    return NextResponse.json(
                        { error: "Failed to toggle AI credential" },
                        { status: 500 }
                    )
                }

                if (!data?.success) {
                    return NextResponse.json(
                        { error: data?.error || "Failed to toggle credential" },
                        { status: 400 }
                    )
                }

                return NextResponse.json(data)
            }

            return NextResponse.json(
                { error: "Invalid request body" },
                { status: 400 }
            )
        } catch (error) {
            console.error("AI credential PATCH error:", error)
            return NextResponse.json(
                { error: "Internal server error" },
                { status: 500 }
            )
        }
    }
)
