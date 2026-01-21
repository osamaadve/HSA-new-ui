import { NextRequest, NextResponse } from "next/server"
import { createClient } from "@supabase/supabase-js"

/**
 * DELETE /api/agent/whatsapp/session/delete
 * 
 * Deletes the WAHA session completely. Requires QR re-scan to reconnect.
 */
export async function DELETE(req: NextRequest) {
    try {
        const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!
        const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
        const supabase = createClient(supabaseUrl, supabaseKey)

        const tenantId = req.nextUrl.searchParams.get("tenantId")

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

        // Delete session via WAHA API
        const deleteResponse = await fetch(`${wahaUrl}/api/sessions/${sessionName}`, {
            method: "DELETE",
            headers: {
                "X-Api-Key": wahaApiKey,
            },
        })

        if (!deleteResponse.ok && deleteResponse.status !== 404) {
            const errorText = await deleteResponse.text()
            console.error("WAHA session delete failed:", errorText)
            return NextResponse.json({
                success: false,
                error: `Failed to delete session: ${deleteResponse.status}`
            }, { status: deleteResponse.status })
        }

        // Update session status in database
        await supabase
            .from("messaging_channels")
            .update({ 
                session_status: "disconnected",
                phone_number: null,
                last_connected_at: null,
                updated_at: new Date().toISOString()
            })
            .eq("id", channel.id)

        return NextResponse.json({
            success: true,
            message: "Session deleted successfully. QR scan required to reconnect."
        })
    } catch (error) {
        console.error("Error deleting session:", error)
        return NextResponse.json({
            success: false,
            error: "Failed to delete session"
        }, { status: 500 })
    }
}
