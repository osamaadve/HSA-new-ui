import { NextRequest, NextResponse } from "next/server"
import { createClient } from "@supabase/supabase-js"

/**
 * GET /api/agent/whatsapp/session-status
 * 
 * Gets the current WhatsApp session status from WAHA.
 * Returns connection status, phone number (if connected), and QR code need.
 */
export async function GET(req: NextRequest) {
    try {
        const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!
        const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
        const supabase = createClient(supabaseUrl, supabaseKey)

        const tenantId = req.nextUrl.searchParams.get("tenantId")
        
        if (!tenantId) {
            return NextResponse.json({ error: "Tenant ID required" }, { status: 400 })
        }

        // Fetch the WhatsApp channel configuration
        const { data: channelData, error: channelError } = await supabase.rpc(
            "get_whatsapp_config",
            { p_tenant_id: tenantId }
        )

        if (channelError || !channelData || channelData.length === 0) {
            return NextResponse.json({
                status: "not_configured",
                isConnected: false,
                needsQrScan: false,
                message: "WhatsApp channel not configured"
            })
        }

        const channel = channelData[0]
        const providerType = channel.provider_type || 'waha'
        const config = channel.config as { waha_server_url?: string; waha_api_key?: string }
        
        // Meta Cloud is always connected - no session management needed
        if (providerType === 'meta_cloud') {
            return NextResponse.json({
                status: 'connected',
                providerType: 'meta_cloud',
                isConnected: true,
                needsQrScan: false,
                message: 'Meta Cloud API is active'
            })
        }
        
        const wahaUrl = config.waha_server_url
        const wahaApiKey = config.waha_api_key
        const sessionName = channel.session_name || "default"

        if (!wahaUrl || !wahaApiKey) {
            return NextResponse.json({
                status: "incomplete_config",
                providerType: 'waha',
                isConnected: false,
                needsQrScan: false,
                message: "WAHA configuration incomplete"
            })
        }

        // Fetch session status from WAHA
        const statusResponse = await fetch(`${wahaUrl}/api/sessions/${sessionName}`, {
            method: "GET",
            headers: {
                "X-Api-Key": wahaApiKey,
            },
        })

        if (!statusResponse.ok) {
            if (statusResponse.status === 404) {
                return NextResponse.json({
                    status: "not_found",
                    providerType: 'waha',
                    isConnected: false,
                    needsQrScan: true,
                    message: "Session not found - needs to be started"
                })
            }
            return NextResponse.json({
                status: "error",
                providerType: 'waha',
                isConnected: false,
                needsQrScan: false,
                message: `WAHA error: ${statusResponse.status}`
            })
        }

        const sessionData = await statusResponse.json()
        
        // WAHA status values: STARTING, SCAN_QR_CODE, WORKING, STOPPED, FAILED
        const wahaStatus = sessionData.status || sessionData.engine?.state
        const isConnected = wahaStatus === "WORKING"
        const needsQrScan = wahaStatus === "SCAN_QR_CODE"
        
        // Get phone number if connected
        let phoneNumber = null
        if (isConnected && sessionData.me) {
            phoneNumber = sessionData.me.id?.replace("@c.us", "") || sessionData.me.pushName
        }

        return NextResponse.json({
            status: wahaStatus?.toLowerCase() || "unknown",
            providerType: 'waha',
            isConnected,
            needsQrScan,
            phoneNumber,
            sessionName,
            message: isConnected 
                ? `Connected as ${phoneNumber || "Unknown"}` 
                : needsQrScan 
                    ? "Scan QR code to connect" 
                    : `Session status: ${wahaStatus}`
        })
    } catch (error) {
        console.error("Error fetching session status:", error)
        return NextResponse.json({
            status: "error",
            isConnected: false,
            needsQrScan: false,
            message: "Failed to fetch session status"
        }, { status: 500 })
    }
}
