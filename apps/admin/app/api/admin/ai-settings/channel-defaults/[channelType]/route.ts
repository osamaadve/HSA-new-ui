import { NextRequest, NextResponse } from "next/server"
import { createSupabaseAdminClient } from "@/lib/supabase"

export async function GET(
    request: NextRequest,
    { params }: { params: Promise<{ channelType: string }> }
) {
    try {
        const { channelType } = await params
        const supabase = createSupabaseAdminClient()

        // Get all channels and filter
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

export async function PUT(
    request: NextRequest,
    { params }: { params: Promise<{ channelType: string }> }
) {
    try {
        const { channelType } = await params
        const body = await request.json()
        const supabase = createSupabaseAdminClient()

        // Use RPC to update channel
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
