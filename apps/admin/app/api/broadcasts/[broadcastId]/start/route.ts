import { NextResponse } from "next/server"
import { createClient } from "@supabase/supabase-js"
import { withManagerContext } from "@/lib/api/with-schema-context"

/**
 * API Route: POST /api/broadcasts/[broadcastId]/start
 * 
 * Start sending a broadcast. Populates recipients and sets status to 'sending'.
 */

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY!

// Removed manual RouteParams interface since withManagerContext provides it

export const POST = withManagerContext(async (request, context, routeParams) => {
    try {
        const params = routeParams?.params as { broadcastId?: string } | undefined
        const broadcastId = params?.broadcastId
        const tenant_id = context.tenantId

        if (!tenant_id) {
            return NextResponse.json(
                { error: "Missing tenant_id" },
                { status: 400 }
            )
        }

        const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)

        // Start the broadcast using RPC
        const { data, error } = await supabase.rpc("start_broadcast", {
            p_tenant_id: tenant_id,
            p_broadcast_id: broadcastId
        })

        if (error) {
            console.error("Error starting broadcast:", error)
            return NextResponse.json(
                { error: error.message },
                { status: 500 }
            )
        }

        const result = data?.[0]

        if (!result?.success) {
            return NextResponse.json(
                { error: result?.message || "Failed to start broadcast" },
                { status: 400 }
            )
        }

        // Optionally trigger the broadcast-sender edge function immediately
        try {
            await fetch(`${SUPABASE_URL}/functions/v1/broadcast-sender`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    "Authorization": `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`
                },
                body: JSON.stringify({
                    tenant_id,
                    broadcast_id: broadcastId
                })
            })
        } catch (triggerError) {
            // Don't fail if trigger fails - cron will pick it up
            console.warn("Failed to trigger broadcast-sender:", triggerError)
        }

        return NextResponse.json({
            success: true,
            message: result.message,
            recipient_count: result.recipient_count
        })
    } catch (error) {
        console.error("API error starting broadcast:", error)
        return NextResponse.json(
            { error: error instanceof Error ? error.message : "Internal server error" },
            { status: 500 }
        )
    }
})
