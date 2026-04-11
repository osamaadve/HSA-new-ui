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
            message_template_language,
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

        if (!Array.isArray(channels) || channels.length === 0) {
            return NextResponse.json(
                { error: "يرجى اختيار قناة واحدة على الأقل" },
                { status: 400 }
            )
        }

        const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)

        // Server-side channel configuration validation
        const channelRpcMap: Record<string, string> = {
            whatsapp: "get_whatsapp_config",
            messenger: "get_messenger_config",
            instagram: "get_instagram_config",
            telegram: "get_telegram_config",
            email: "get_email_config",
        }
        const channelLabels: Record<string, string> = {
            whatsapp: "واتساب",
            messenger: "ماسنجر",
            instagram: "انستجرام",
            telegram: "تليجرام",
            email: "بريد إلكتروني",
        }
        const invalidChannels: string[] = []
        for (const ch of channels) {
            const rpc = channelRpcMap[ch]
            if (!rpc) {
                invalidChannels.push(ch)
                continue
            }
            try {
                const { data: cfgData } = await supabase.rpc(rpc, { p_tenant_id: tenant_id })
                const cfg = Array.isArray(cfgData) ? cfgData[0] : cfgData
                if (!cfg?.id) {
                    invalidChannels.push(ch)
                } else if (cfg.is_enabled === false) {
                    invalidChannels.push(ch)
                }
            } catch {
                // If RPC fails, skip validation for this channel
            }
        }
        if (invalidChannels.length === channels.length) {
            return NextResponse.json(
                { error: `جميع القنوات المحددة غير مُهيأة أو معطلة: ${invalidChannels.map(c => channelLabels[c] || c).join("، ")}` },
                { status: 400 }
            )
        }
        // Filter to only valid channels (warn but don't block partial)
        const validChannels = invalidChannels.length > 0
            ? channels.filter((c: string) => !invalidChannels.includes(c))
            : channels

        // Validate contact list has subscribers
        if (list_id) {
            try {
                const { data: listData } = await supabase.rpc("get_contact_lists_with_channels", {
                    p_tenant_id: tenant_id,
                    p_include_inactive: false,
                })
                
                if (listData) {
                    const list = (Array.isArray(listData) ? listData : []).find(
                        (l: { id: string }) => l.id === list_id
                    )
                    if (list && list.contact_count === 0) {
                        return NextResponse.json(
                            { error: "القائمة المحددة لا تحتوي على جهات اتصال مشتركة" },
                            { status: 400 }
                        )
                    }
                }
            } catch {
                // RPC may not be deployed yet — skip validation
            }
        }

        // F05: Server-side template validation — ensure template exists and is APPROVED
        if (message_template_id && validChannels.includes("whatsapp")) {
            try {
                const { data: tplData } = await supabase.rpc("get_whatsapp_template_by_name", {
                    p_tenant_id: tenant_id,
                    p_name: message_template_id,
                    p_language: message_template_language || "ar",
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
                        { error: `قالب واتساب "${message_template_id}" غير معتمد (الحالة: ${tpl.status}). يجب اعتماده من Meta أولاً.` },
                        { status: 400 }
                    )
                }
            } catch {
                // Template validation RPC may not exist yet — skip gracefully
            }
        }

        const { data, error } = await supabase.rpc("create_broadcast", {
            p_tenant_id: tenant_id,
            p_name: name,
            p_message_text: message_text,
            p_channels: validChannels,
            p_list_id: list_id || null,
            p_audience_type: audience_type,
            p_audience_filter: audience_filter || {},
            p_subject: subject || null,
            p_message_template_id: message_template_id || null,
            p_message_template_params: message_template_params || {},
            p_schedule_type: schedule_type,
            p_scheduled_at: scheduled_at || null,
            p_timezone: timezone,
            p_messages_per_second: messages_per_second,
            p_respect_quiet_hours: respect_quiet_hours,
            p_quiet_start_time: quiet_start_time,
            p_quiet_end_time: quiet_end_time,
            p_description: description || null,
            p_created_by: created_by || null,
            p_message_template_language: message_template_language || null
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
