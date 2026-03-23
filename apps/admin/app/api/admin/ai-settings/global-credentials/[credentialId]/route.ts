import { NextRequest, NextResponse } from "next/server"
import { createSupabaseAdminClient } from "@/lib/supabase"
import { withPermissionCheck } from "@/lib/auth/api-permission-guard"

export const DELETE = withPermissionCheck(
    'ai_settings.edit_providers',
    async (request: NextRequest, context) => {
        try {
            const { credentialId } = await context.params
            const supabase = createSupabaseAdminClient()

            const { data, error } = await supabase.rpc("delete_global_ai_credential", {
                p_credential_id: credentialId,
            })

            if (error) {
                console.error("Error deleting global AI credential:", error)
                return NextResponse.json(
                    { error: "Failed to delete global AI credential" },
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
            console.error("Global AI credential DELETE error:", error)
            return NextResponse.json(
                { error: "Internal server error" },
                { status: 500 }
            )
        }
    }
)

export const PUT = withPermissionCheck(
    'ai_settings.edit_providers',
    async (request: NextRequest, context) => {
        try {
            const { credentialId } = await context.params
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
                .from("global_ai_credentials")
                .update(updateData)
                .eq("id", credentialId)

            if (error) {
                console.error("Error updating global AI credential:", error)
                return NextResponse.json(
                    { error: "Failed to update global AI credential" },
                    { status: 500 }
                )
            }

            return NextResponse.json({ success: true, message: "Credential updated" })
        } catch (error) {
            console.error("Global AI credential PUT error:", error)
            return NextResponse.json(
                { error: "Internal server error" },
                { status: 500 }
            )
        }
    }
)

export const PATCH = withPermissionCheck(
    'ai_settings.edit_providers',
    async (request: NextRequest, context) => {
        try {
            const { credentialId } = await context.params
            const body = await request.json()
            const supabase = createSupabaseAdminClient()

            // Toggle credential active status
            if (typeof body.isActive === "boolean") {
                const { data, error } = await supabase.rpc("toggle_global_ai_credential", {
                    p_credential_id: credentialId,
                    p_is_active: body.isActive,
                })

                if (error) {
                    console.error("Error toggling global AI credential:", error)
                    return NextResponse.json(
                        { error: "Failed to toggle global AI credential" },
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
            console.error("Global AI credential PATCH error:", error)
            return NextResponse.json(
                { error: "Internal server error" },
                { status: 500 }
            )
        }
    }
)
