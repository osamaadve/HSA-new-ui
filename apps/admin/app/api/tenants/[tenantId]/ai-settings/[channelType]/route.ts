import { NextRequest, NextResponse } from "next/server"
import { createSupabaseAdminClient } from "@/lib/supabase"
import { withPermissionCheck } from "@/lib/auth/api-permission-guard"

export const GET = withPermissionCheck(
    'tenant_settings.ai_channels',
    async (request: NextRequest, context) => {
        try {
            const { tenantId, channelType } = await context.params
            const supabase = createSupabaseAdminClient()

            // Get AI settings for specific channel
            const { data, error } = await supabase.rpc("get_ai_channel_settings", {
                p_tenant_id: tenantId,
                p_channel_type: channelType,
            })

            if (error) {
                console.error("Error fetching channel AI settings:", error)
                return NextResponse.json(
                    { error: "Failed to fetch channel AI settings" },
                    { status: 500 }
                )
            }

            return NextResponse.json({ settings: data })
        } catch (error) {
            console.error("Channel AI settings GET error:", error)
            return NextResponse.json(
                { error: "Internal server error" },
                { status: 500 }
            )
        }
    }
)

export const PUT = withPermissionCheck(
    'tenant_settings.ai_channels_edit',
    async (request: NextRequest, context) => {
        try {
            const { tenantId, channelType } = await context.params
            const body = await request.json()
            const supabase = createSupabaseAdminClient()

            // Validate channel type
            const validChannels = ["web", "whatsapp", "messenger", "instagram", "telegram", "tiktok"]
            if (!validChannels.includes(channelType)) {
                return NextResponse.json(
                    { error: "Invalid channel type" },
                    { status: 400 }
                )
            }

            // Enforce max_channels limit: check if enabling a new channel would exceed the plan limit
            const isEnablingAI = body.aiEnabled !== false // default true if not specified
            if (isEnablingAI) {
                // Get tenant's effective limits (includes max_channels from tier + override)
                const { data: limits } = await supabase.rpc("get_tenant_ai_limits", {
                    p_tenant_id: tenantId,
                })
                const maxChannels = limits?.maxChannels ?? 1

                // Count currently enabled AI channels (excluding the one being updated)
                const { count: enabledCount } = await supabase
                    .from("tenant_ai_channel_settings")
                    .select("id", { count: "exact", head: true })
                    .eq("tenant_id", tenantId)
                    .eq("ai_enabled", true)
                    .neq("channel_type", channelType)

                // Also check if this channel already has settings (update vs new)
                const { data: existing } = await supabase
                    .from("tenant_ai_channel_settings")
                    .select("id, ai_enabled")
                    .eq("tenant_id", tenantId)
                    .eq("channel_type", channelType)
                    .maybeSingle()

                const currentEnabled = enabledCount ?? 0
                const isNewChannel = !existing || !existing.ai_enabled
                if (isNewChannel && currentEnabled >= maxChannels) {
                    // Check allowed_channels too
                    const allowedChannels: string[] = limits?.allowedChannels ?? ["web"]
                    if (!allowedChannels.includes(channelType)) {
                        return NextResponse.json(
                            { error: `Channel ${channelType} is not included in your plan (${limits?.subscriptionTier}). Allowed: ${allowedChannels.join(", ")}` },
                            { status: 403 }
                        )
                    }
                    return NextResponse.json(
                        { error: `Maximum ${maxChannels} AI channel(s) allowed on your plan (${limits?.subscriptionTier}). Currently ${currentEnabled} active.` },
                        { status: 403 }
                    )
                }
            }

            // Upsert AI settings for this channel
            const { data, error } = await supabase.rpc("upsert_tenant_ai_channel_settings", {
                p_tenant_id: tenantId,
                p_channel_type: channelType,
                p_settings: body,
                p_user_id: context.admin?.auth_user_id || null,
            })

            if (error) {
                console.error("Error updating channel AI settings:", error)
                return NextResponse.json(
                    { error: "Failed to update channel AI settings" },
                    { status: 500 }
                )
            }

            return NextResponse.json(data)
        } catch (error) {
            console.error("Channel AI settings PUT error:", error)
            return NextResponse.json(
                { error: "Internal server error" },
                { status: 500 }
            )
        }
    }
)

export const DELETE = withPermissionCheck(
    'tenant_settings.ai_channels_edit',
    async (request: NextRequest, context) => {
        try {
            const { tenantId, channelType } = await context.params
            const supabase = createSupabaseAdminClient()

            // Delete tenant-specific settings (will fall back to defaults)
            const { error } = await supabase
                .from("tenant_ai_channel_settings")
                .delete()
                .eq("tenant_id", tenantId)
                .eq("channel_type", channelType)

            if (error) {
                console.error("Error deleting channel AI settings:", error)
                return NextResponse.json(
                    { error: "Failed to delete channel AI settings" },
                    { status: 500 }
                )
            }

            return NextResponse.json({ success: true })
        } catch (error) {
            console.error("Channel AI settings DELETE error:", error)
            return NextResponse.json(
                { error: "Internal server error" },
                { status: 500 }
            )
        }
    }
)
