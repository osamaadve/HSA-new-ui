import { NextResponse } from "next/server"
import { createClient } from "@supabase/supabase-js"
import { withManagerContext } from "@/lib/api/with-schema-context"

/**
 * API Route: POST /api/broadcasts/service-broadcast
 * 
 * Create a broadcast from service catalog selection.
 * Auto-generates the message text from service catalog data.
 */

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY!

export const POST = withManagerContext(async (request, context) => {
    try {
        const body = await request.json()
        const tenant_id = context.tenantId
        const created_by = context.userId
        const {
            service_ids,
            list_id,
            channels = ["whatsapp"],
            schedule_type = "immediate",
            scheduled_at,
            include_fees = true,
            announcement_text
        } = body

        if (!tenant_id) {
            return NextResponse.json({ error: "Missing tenant_id" }, { status: 400 })
        }
        if (!service_ids?.length) {
            return NextResponse.json({ error: "Missing service_ids" }, { status: 400 })
        }
        if (!list_id) {
            return NextResponse.json({ error: "Missing list_id" }, { status: 400 })
        }

        const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)

        const { data, error } = await supabase.rpc("create_service_broadcast", {
            p_tenant_id: tenant_id,
            p_service_ids: service_ids,
            p_list_id: list_id,
            p_channels: channels,
            p_schedule_type: schedule_type,
            p_scheduled_at: scheduled_at || null,
            p_include_fees: include_fees,
            p_announcement_text: announcement_text || null,
            p_created_by: created_by || null,
        })

        if (error) {
            console.error("Error creating service broadcast:", error)
            return NextResponse.json({ error: error.message }, { status: 500 })
        }

        return NextResponse.json({
            success: true,
            broadcast_id: data,
            message: "Service broadcast created successfully",
        }, { status: 201 })
    } catch (error) {
        console.error("API error creating service broadcast:", error)
        return NextResponse.json(
            { error: error instanceof Error ? error.message : "Internal server error" },
            { status: 500 }
        )
    }
})
