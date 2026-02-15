import { NextRequest, NextResponse } from "next/server"
import { createClient } from "@supabase/supabase-js"

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!

export async function POST(request: NextRequest) {
    try {
        const body = await request.json()
        const { tenant_id, message_type, video_id, comment_id, message, contact_id, open_id, session_id, agent_id } = body

        if (!tenant_id) {
            return NextResponse.json({ error: "Missing tenant_id" }, { status: 400 })
        }

        if (!message) {
            return NextResponse.json({ error: "Missing message" }, { status: 400 })
        }

        // For comment replies, require video_id and comment_id
        if (message_type === "comment_reply" && (!video_id || !comment_id)) {
            return NextResponse.json(
                { error: "Missing video_id or comment_id for comment reply" },
                { status: 400 }
            )
        }

        // Call the tiktok-send edge function
        const response = await fetch(`${supabaseUrl}/functions/v1/tiktok-send`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "Authorization": `Bearer ${supabaseServiceKey}`,
            },
            body: JSON.stringify({
                tenant_id,
                message_type: message_type || "comment_reply",
                video_id,
                comment_id,
                message,
                contact_id,
                open_id,
                session_id,
                agent_id,
            }),
        })

        const data = await response.json()

        if (!response.ok) {
            return NextResponse.json(
                { success: false, error: data.error || "Failed to send message" },
                { status: response.status }
            )
        }

        return NextResponse.json(data)
    } catch (error) {
        console.error("[TikTok Send API] Error:", error)
        return NextResponse.json(
            { error: "Internal server error" },
            { status: 500 }
        )
    }
}
