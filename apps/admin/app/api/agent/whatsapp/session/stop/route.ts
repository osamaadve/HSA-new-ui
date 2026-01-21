import { NextRequest, NextResponse } from "next/server"
import { createClient } from "@supabase/supabase-js"

/**
 * POST /api/agent/whatsapp/session/stop
 * 
 * Stops the running WAHA session (preserves session, can restart without QR).
 */
export async function POST(req: NextRequest) {
    try {
        const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!
        const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
        const supabase = createClient(supabaseUrl, supabaseKey)

        const body = await req.json()
        const tenantId = body.tenantId

        if (!tenantId) {
            return NextResponse.json({ success: false, error: "Tenant ID required" }, { status: 400 })
        }

        // Fetch the WhatsApp channel configuration
        const { data: channelData, error: channelError } = await supabase.rpc(
            "get_whatsapp_channel_by_session",
            { p_session_name: "default" }
        )

        if (channelError || !channelData || channelData.length === 0) {
            return NextResponse.json({
                success: false,
                error: "WhatsApp channel not configured"
            }, { status: 404 })
        }

        const channel = channelData[0]
        const config = channel.config as { 
            waha_server_url?: string
            waha_api_key?: string 
        }
        
        const wahaUrl = config.waha_server_url
        const wahaApiKey = config.waha_api_key
        const sessionName = channel.session_name || "default"

        if (!wahaUrl || !wahaApiKey) {
            return NextResponse.json({
                success: false,
                error: "WAHA configuration incomplete"
            }, { status: 400 })
        }

        // Stop session via WAHA API
        const stopResponse = await fetch(`${wahaUrl}/api/sessions/${sessionName}/stop`, {
            method: "POST",
            headers: {
                "X-Api-Key": wahaApiKey,
            },
        })

        if (!stopResponse.ok && stopResponse.status !== 404) {
            const errorText = await stopResponse.text()
            console.error("WAHA session stop failed:", errorText)
            return NextResponse.json({
                success: false,
                error: `Failed to stop session: ${stopResponse.status}`
            }, { status: stopResponse.status })
        }

        // Update session status in database
        await supabase
            .from("messaging_channels")
            .update({ 
                session_status: "disconnected",
                updated_at: new Date().toISOString()
            })
            .eq("id", channel.id)

        return NextResponse.json({
            success: true,
            message: "Session stopped successfully"
        })
    } catch (error) {
        console.error("Error stopping session:", error)
        return NextResponse.json({
            success: false,
            error: "Failed to stop session"
        }, { status: 500 })
    }
}
