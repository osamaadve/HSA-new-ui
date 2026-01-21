import { NextRequest, NextResponse } from "next/server"
import { createClient } from "@supabase/supabase-js"

/**
 * POST /api/agent/whatsapp/session/restart
 * 
 * Restarts the WAHA session (stop + start).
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
        const webhookSecret = channel.webhook_secret

        if (!wahaUrl || !wahaApiKey) {
            return NextResponse.json({
                success: false,
                error: "WAHA configuration incomplete"
            }, { status: 400 })
        }

        // Step 1: Stop the session
        await fetch(`${wahaUrl}/api/sessions/${sessionName}/stop`, {
            method: "POST",
            headers: {
                "X-Api-Key": wahaApiKey,
            },
        })

        // Small delay to ensure session is fully stopped
        await new Promise(resolve => setTimeout(resolve, 1000))

        // Step 2: Start the session
        const webhookUrl = `${supabaseUrl}/functions/v1/whatsapp-webhook`
        const webhookConfig = {
            url: webhookUrl,
            events: ["message", "message.ack", "session.status"],
            ...(webhookSecret && { hmac: { key: webhookSecret } }),
            customHeaders: [
                {
                    name: "Authorization",
                    value: `Bearer ${process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY}`
                }
            ],
            retries: {
                attempts: 3,
                delaySeconds: 5
            }
        }

        const startResponse = await fetch(`${wahaUrl}/api/sessions/start`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "X-Api-Key": wahaApiKey,
            },
            body: JSON.stringify({
                name: sessionName,
                config: {
                    webhooks: [webhookConfig]
                }
            }),
        })

        if (!startResponse.ok) {
            const errorText = await startResponse.text()
            console.error("WAHA session restart failed:", errorText)
            return NextResponse.json({
                success: false,
                error: `Failed to restart session: ${startResponse.status}`
            }, { status: startResponse.status })
        }

        const sessionData = await startResponse.json()

        // Update session status in database
        await supabase
            .from("messaging_channels")
            .update({ 
                session_status: sessionData.status?.toLowerCase() || "starting",
                updated_at: new Date().toISOString()
            })
            .eq("id", channel.id)

        return NextResponse.json({
            success: true,
            status: sessionData.status,
            message: "Session restarted successfully"
        })
    } catch (error) {
        console.error("Error restarting session:", error)
        return NextResponse.json({
            success: false,
            error: "Failed to restart session"
        }, { status: 500 })
    }
}
