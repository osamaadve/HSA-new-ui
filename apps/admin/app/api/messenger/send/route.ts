import { NextRequest, NextResponse } from "next/server"
import { createClient } from "@supabase/supabase-js"

/**
 * API Route: POST /api/messenger/send
 * 
 * Sends a message via Messenger by calling the messenger-send Edge Function.
 * Used by agents and the system to send messages to customers.
 */

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!
const SUPABASE_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!

export async function POST(request: NextRequest) {
    try {
        const body = await request.json()
        const { tenant_id, recipient_id, message, message_type, quick_replies, buttons, session_id } = body

        // Validate required fields
        if (!tenant_id || !recipient_id || !message) {
            return NextResponse.json(
                { error: "Missing required fields: tenant_id, recipient_id, message" },
                { status: 400 }
            )
        }

        // Get user from auth header
        const authHeader = request.headers.get("authorization")
        const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
            global: {
                headers: authHeader ? { Authorization: authHeader } : {},
            },
        })

        // Get current user for agent_id
        const { data: { user } } = await supabase.auth.getUser()
        const agentId = user?.id || null

        // Call the messenger-send Edge Function
        const response = await fetch(`${SUPABASE_URL}/functions/v1/messenger-send`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "Authorization": `Bearer ${SUPABASE_ANON_KEY}`,
            },
            body: JSON.stringify({
                tenant_id,
                recipient_id,
                message,
                message_type: message_type || "text",
                quick_replies,
                buttons,
                session_id,
                agent_id: agentId,
            }),
        })

        const result = await response.json()

        if (!response.ok) {
            return NextResponse.json(
                { error: result.error || "Failed to send message" },
                { status: response.status }
            )
        }

        return NextResponse.json(result)
    } catch (error) {
        console.error("API error sending Messenger message:", error)
        return NextResponse.json(
            { error: error instanceof Error ? error.message : "Internal server error" },
            { status: 500 }
        )
    }
}
