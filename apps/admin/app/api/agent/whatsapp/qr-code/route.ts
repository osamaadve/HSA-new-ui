import { NextRequest, NextResponse } from "next/server"
import { createClient } from "@supabase/supabase-js"

/**
 * GET /api/agent/whatsapp/qr-code
 * 
 * Fetches the QR code for WhatsApp session connection from WAHA.
 * Returns the QR code as base64 image data.
 */
export async function GET(req: NextRequest) {
    try {
        // Get the tenant's WAHA configuration from the database
        const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!
        const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
        const supabase = createClient(supabaseUrl, supabaseKey)

        // Get tenant ID from query params or header
        const tenantId = req.nextUrl.searchParams.get("tenantId")
        
        if (!tenantId) {
            return NextResponse.json({ error: "Tenant ID required" }, { status: 400 })
        }

        // Fetch the WhatsApp channel configuration
        const { data: channelData, error: channelError } = await supabase.rpc(
            "get_whatsapp_channel_by_session",
            { p_session_name: "default" }
        )

        if (channelError || !channelData || channelData.length === 0) {
            return NextResponse.json(
                { error: "WhatsApp channel not configured" },
                { status: 404 }
            )
        }

        const channel = channelData[0]
        const config = channel.config as { waha_server_url?: string; waha_api_key?: string }
        
        const wahaUrl = config.waha_server_url
        const wahaApiKey = config.waha_api_key
        const sessionName = channel.session_name || "default"

        if (!wahaUrl || !wahaApiKey) {
            return NextResponse.json(
                { error: "WAHA configuration incomplete" },
                { status: 400 }
            )
        }

        // Fetch QR code from WAHA
        const qrResponse = await fetch(`${wahaUrl}/api/${sessionName}/auth/qr`, {
            method: "GET",
            headers: {
                "X-Api-Key": wahaApiKey,
            },
        })

        if (!qrResponse.ok) {
            // Session might be connected already, no QR needed
            if (qrResponse.status === 404 || qrResponse.status === 422) {
                return NextResponse.json({ 
                    qrCode: null, 
                    message: "Session already connected or no QR available" 
                })
            }
            return NextResponse.json(
                { error: `WAHA error: ${qrResponse.status}` },
                { status: qrResponse.status }
            )
        }

        // Check content type - QR can be image or JSON
        const contentType = qrResponse.headers.get("content-type")
        
        if (contentType?.includes("image")) {
            // Convert image to base64
            const buffer = await qrResponse.arrayBuffer()
            const base64 = Buffer.from(buffer).toString("base64")
            const dataUrl = `data:${contentType};base64,${base64}`
            
            return NextResponse.json({ qrCode: dataUrl })
        } else {
            // JSON response with QR data
            const data = await qrResponse.json()
            return NextResponse.json({ qrCode: data.qr || data.value || null })
        }
    } catch (error) {
        console.error("Error fetching QR code:", error)
        return NextResponse.json(
            { error: "Failed to fetch QR code" },
            { status: 500 }
        )
    }
}
