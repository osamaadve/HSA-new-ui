import { NextRequest, NextResponse } from "next/server"
import { createSupabaseAdminClient } from "@/lib/supabase"
import { withPermissionCheck } from "@/lib/auth/api-permission-guard"

const validChannels = ["web", "whatsapp", "messenger", "instagram", "telegram", "tiktok"]

export const GET = withPermissionCheck(
    'ai_settings.view',
    async (request: NextRequest, context) => {
        try {
            const { channelType } = await context.params
            const supabase = createSupabaseAdminClient()

            const { data, error } = await supabase.rpc("get_channel_defaults")

            if (error) {
                console.error("Error fetching channel defaults:", error)
                return NextResponse.json(
                    { error: "Failed to fetch channel" },
                    { status: 500 }
                )
            }

            const channelData = (data || []).find((c: { channel_type: string }) => c.channel_type === channelType)
            if (!channelData) {
                return NextResponse.json(
                    { error: "Channel not found" },
                    { status: 404 }
                )
            }

            return NextResponse.json({ channel: channelData })
        } catch {
            return NextResponse.json(
                { error: "Internal server error" },
                { status: 500 }
            )
        }
    }
)

export const PUT = withPermissionCheck(
    'ai_settings.edit_channels',
    async (request: NextRequest, context) => {
        try {
            const { channelType } = await context.params

            if (!validChannels.includes(channelType)) {
                return NextResponse.json({ error: "Invalid channel type" }, { status: 400 })
            }

            const body = await request.json()
            if (!body || typeof body !== "object" || Object.keys(body).length === 0) {
                return NextResponse.json({ error: "Settings body required" }, { status: 400 })
            }

            const supabase = createSupabaseAdminClient()

            const { data, error } = await supabase.rpc("update_channel_default", {
                p_channel_type: channelType,
                p_settings: body
            })

            if (error) {
                console.error("Error updating channel defaults:", error)
                return NextResponse.json(
                    { error: "Failed to update channel defaults" },
                    { status: 500 }
                )
            }

            if (!data?.success) {
                return NextResponse.json(
                    { error: data?.error || "Failed to update channel" },
                    { status: 400 }
                )
            }

            return NextResponse.json(data)
        } catch {
            return NextResponse.json(
                { error: "Internal server error" },
                { status: 500 }
            )
        }
    }
)
