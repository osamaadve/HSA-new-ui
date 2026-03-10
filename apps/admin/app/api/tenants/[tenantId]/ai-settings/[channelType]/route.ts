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
