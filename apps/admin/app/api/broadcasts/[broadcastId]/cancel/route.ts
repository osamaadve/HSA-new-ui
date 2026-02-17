import { NextRequest, NextResponse } from "next/server"
import { createClient } from "@supabase/supabase-js"

/**
 * API Route: POST /api/broadcasts/[broadcastId]/cancel
 * 
 * Cancel a broadcast. Marks remaining recipients as skipped.
 */

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY!

interface RouteParams {
    params: Promise<{ broadcastId: string }>
}

export async function POST(request: NextRequest, { params }: RouteParams) {
    try {
        const { broadcastId } = await params
        const body = await request.json()
        const { tenant_id } = body

        if (!tenant_id) {
            return NextResponse.json(
                { error: "Missing tenant_id" },
                { status: 400 }
            )
        }

        const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)

        const { data, error } = await supabase.rpc("cancel_broadcast", {
            p_tenant_id: tenant_id,
            p_broadcast_id: broadcastId
        })

        if (error) {
            console.error("Error cancelling broadcast:", error)
            return NextResponse.json(
                { error: error.message },
                { status: 500 }
            )
        }

        if (!data) {
            return NextResponse.json(
                { error: "Broadcast not found or already completed" },
                { status: 400 }
            )
        }

        return NextResponse.json({
            success: true,
            message: "Broadcast cancelled"
        })
    } catch (error) {
        console.error("API error cancelling broadcast:", error)
        return NextResponse.json(
            { error: error instanceof Error ? error.message : "Internal server error" },
            { status: 500 }
        )
    }
}
