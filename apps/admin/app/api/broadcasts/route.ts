import { NextResponse } from "next/server"
import { createClient } from "@supabase/supabase-js"
import { withManagerContext } from "@/lib/api/with-schema-context"

/**
 * API Route: GET/POST /api/broadcasts
 * 
 * List and create broadcasts for mass messaging.
 */

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY!

// GET - List broadcasts
export const GET = withManagerContext(async (request, context) => {
    try {
        const searchParams = new URL(request.url).searchParams
        const status = searchParams.get("status")
        const limit = parseInt(searchParams.get("limit") || "20")
        const offset = parseInt(searchParams.get("offset") || "0")

        if (!context.tenantId) {
            return NextResponse.json(
                { error: "Missing tenant context" },
                { status: 400 }
            )
        }
        
        const tenantId = context.tenantId

        const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)

        const { data, error } = await supabase.rpc("list_broadcasts", {
            p_tenant_id: tenantId,
            p_status: status || null,
            p_limit: limit,
            p_offset: offset
        })

        if (error) {
            console.error("Error fetching broadcasts:", error)
            return NextResponse.json(
                { error: error.message },
                { status: 500 }
            )
        }

        return NextResponse.json({
            broadcasts: data || [],
            pagination: {
                limit,
                offset,
                hasMore: (data?.length || 0) === limit
            }
        })
    } catch (error) {
        console.error("API error fetching broadcasts:", error)
        return NextResponse.json(
            { error: error instanceof Error ? error.message : "Internal server error" },
            { status: 500 }
        )
    }
})

// POST - Create new broadcast
export const POST = withManagerContext(async (request, context) => {
    try {
        const body = await request.json()
        const tenant_id = context.tenantId
        const created_by = context.userId
        const {
            name,
            message_text,
            channels = ["whatsapp"],
            list_id,
            audience_type = "list",
            audience_filter,
            subject,
            message_template_id,
            message_template_params,
            schedule_type = "immediate",
            scheduled_at,
            timezone = "Asia/Riyadh",
            messages_per_second = 10,
            respect_quiet_hours = true,
            quiet_start_time = "21:00",
            quiet_end_time = "08:00",
            description
        } = body

        if (!tenant_id) {
            return NextResponse.json(
                { error: "Missing tenant_id" },
                { status: 400 }
            )
        }

        if (!name?.trim()) {
            return NextResponse.json(
                { error: "Missing name" },
                { status: 400 }
            )
        }

        if (!message_text?.trim()) {
            return NextResponse.json(
                { error: "Missing message_text" },
                { status: 400 }
            )
        }

        const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)

        const { data, error } = await supabase.rpc("create_broadcast", {
            p_tenant_id: tenant_id,
            p_name: name,
            p_message_text: message_text,
            p_channels: channels,
            p_list_id: list_id || null,
            p_audience_type: audience_type,
            p_audience_filter: audience_filter || {},
            p_subject: subject || null,
            p_message_template_id: message_template_id || null,
            p_message_template_params: message_template_params || [],
            p_schedule_type: schedule_type,
            p_scheduled_at: scheduled_at || null,
            p_timezone: timezone,
            p_messages_per_second: messages_per_second,
            p_respect_quiet_hours: respect_quiet_hours,
            p_quiet_start_time: quiet_start_time,
            p_quiet_end_time: quiet_end_time,
            p_description: description || null,
            p_created_by: created_by || null
        })

        if (error) {
            console.error("Error creating broadcast:", error)
            return NextResponse.json(
                { error: error.message },
                { status: 500 }
            )
        }

        return NextResponse.json({
            success: true,
            broadcast_id: data,
            message: "Broadcast created successfully"
        }, { status: 201 })
    } catch (error) {
        console.error("API error creating broadcast:", error)
        return NextResponse.json(
            { error: error instanceof Error ? error.message : "Internal server error" },
            { status: 500 }
        )
    }
})
