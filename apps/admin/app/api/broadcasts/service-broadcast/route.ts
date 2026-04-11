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
            announcement_text,
            message_template_id,
            message_template_params,
            respect_quiet_hours = true,
            quiet_start_time = "21:00",
            quiet_end_time = "08:00",
            messages_per_second = 10,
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

        // Server-side channel config validation
        const channelRpcMap: Record<string, string> = {
            whatsapp: "get_whatsapp_config", messenger: "get_messenger_config",
            instagram: "get_instagram_config", telegram: "get_telegram_config",
            email: "get_email_config",
        }
        const validChannels: string[] = []
        for (const ch of channels) {
            const rpc = channelRpcMap[ch]
            if (!rpc) continue
            try {
                const { data: cfgData } = await supabase.rpc(rpc, { p_tenant_id: tenant_id })
                const cfg = Array.isArray(cfgData) ? cfgData[0] : cfgData
                if (cfg?.id && cfg.is_enabled !== false) validChannels.push(ch)
            } catch { validChannels.push(ch) }
        }
        if (validChannels.length === 0) {
            return NextResponse.json({ error: "جميع القنوات المحددة غير مُهيأة أو معطلة" }, { status: 400 })
        }

        // Server-side template validation
        if (message_template_id && validChannels.includes("whatsapp")) {
            try {
                const { data: tplData } = await supabase.rpc("get_whatsapp_template_by_name", {
                    p_tenant_id: tenant_id,
                    p_name: message_template_id,
                    p_language: body.message_template_language || "ar",
                })
                const tpl = Array.isArray(tplData) ? tplData[0] : tplData
                if (!tpl) {
                    return NextResponse.json(
                        { error: `قالب واتساب "${message_template_id}" غير موجود. تأكد من مزامنة القوالب من Meta أولاً.` },
                        { status: 400 }
                    )
                }
                if (tpl.status !== "APPROVED") {
                    return NextResponse.json(
                        { error: `قالب واتساب "${message_template_id}" غير معتمد (الحالة: ${tpl.status}).` },
                        { status: 400 }
                    )
                }
            } catch { /* skip if RPC not deployed */ }
        }

        const { data, error } = await supabase.rpc("create_service_broadcast", {
            p_tenant_id: tenant_id,
            p_service_ids: service_ids,
            p_list_id: list_id,
            p_channels: validChannels,
            p_schedule_type: schedule_type,
            p_scheduled_at: scheduled_at || null,
            p_include_fees: include_fees,
            p_announcement_text: announcement_text || null,
            p_message_template_id: message_template_id || null,
            p_message_template_params: message_template_params || {},
            p_created_by: created_by || null,
            p_message_template_language: body.message_template_language || null,
            p_respect_quiet_hours: respect_quiet_hours,
            p_quiet_start_time: quiet_start_time,
            p_quiet_end_time: quiet_end_time,
            p_messages_per_second: messages_per_second,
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
