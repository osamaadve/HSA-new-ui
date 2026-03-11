import { NextResponse } from "next/server"
import { createClient } from "@supabase/supabase-js"
import { withManagerContext } from "@/lib/api/with-schema-context"

/**
 * API Route: GET /api/broadcasts/preview-recipients
 * 
 * Preview broadcast recipients with messaging window state.
 * Shows which contacts need paid templates vs free messages.
 * 
 * Query params:
 *   - list_id: UUID of the contact list
 *   - channels: comma-separated channel names (default: "whatsapp")
 */

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY!

export const GET = withManagerContext(async (request, context) => {
    try {
        const searchParams = new URL(request.url).searchParams
        const listId = searchParams.get("list_id")
        const channelsParam = searchParams.get("channels") || "whatsapp"
        const channels = channelsParam.split(",").map(c => c.trim()).filter(Boolean)

        if (!context.tenantId) {
            return NextResponse.json({ error: "Missing tenant context" }, { status: 400 })
        }

        if (!listId) {
            return NextResponse.json({ error: "Missing list_id parameter" }, { status: 400 })
        }

        const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)

        const { data, error } = await supabase.rpc("preview_broadcast_recipients", {
            p_tenant_id: context.tenantId,
            p_list_id: listId,
            p_channels: channels,
        })

        if (error) {
            console.error("Error previewing broadcast recipients:", error)
            return NextResponse.json({ error: error.message }, { status: 500 })
        }

        const recipients = data || []

        // Compute summary stats
        const summary = {
            total_recipients: recipients.length,
            window_open: recipients.filter((r: { window_open: boolean }) => r.window_open).length,
            window_closed: recipients.filter((r: { window_open: boolean }) => !r.window_open).length,
            requires_template: recipients.filter((r: { requires_template: boolean }) => r.requires_template).length,
            free_messages: recipients.filter((r: { requires_template: boolean }) => !r.requires_template).length,
            by_channel: {} as Record<string, { total: number; window_open: number; requires_template: number }>,
        }

        for (const r of recipients) {
            const ch = (r as { channel: string }).channel
            if (!summary.by_channel[ch]) {
                summary.by_channel[ch] = { total: 0, window_open: 0, requires_template: 0 }
            }
            summary.by_channel[ch].total++
            if ((r as { window_open: boolean }).window_open) summary.by_channel[ch].window_open++
            if ((r as { requires_template: boolean }).requires_template) summary.by_channel[ch].requires_template++
        }

        return NextResponse.json({
            recipients,
            summary,
        })
    } catch (error) {
        console.error("API error previewing broadcast recipients:", error)
        return NextResponse.json(
            { error: error instanceof Error ? error.message : "Internal server error" },
            { status: 500 }
        )
    }
})
