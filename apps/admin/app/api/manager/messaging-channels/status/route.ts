import { NextResponse } from "next/server"
import { createClient } from "@supabase/supabase-js"
import { withManagerContext } from "@/lib/api/with-schema-context"

/**
 * API Route: GET /api/manager/messaging-channels/status
 * 
 * Returns the configuration and enablement status of all messaging channels
 * for the current tenant. Used by broadcast creation UI to show which
 * channels are available for sending.
 */

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY!

export interface ChannelStatus {
    channel: string
    is_configured: boolean
    is_enabled: boolean
    provider_type: string | null
    label_ar: string
}

const CHANNEL_LABELS_AR: Record<string, string> = {
    whatsapp: "واتساب",
    messenger: "ماسنجر",
    instagram: "انستجرام",
    telegram: "تليجرام",
    email: "بريد إلكتروني",
}

export const GET = withManagerContext(async (request, context) => {
    try {
        if (!context.tenantId) {
            return NextResponse.json(
                { error: "Missing tenant context" },
                { status: 400 }
            )
        }

        const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)
        const tenantId = context.tenantId
        const channels: ChannelStatus[] = []

        // WhatsApp
        try {
            const { data: waData } = await supabase.rpc("get_whatsapp_config", {
                p_tenant_id: tenantId,
            })
            const wa = Array.isArray(waData) ? waData[0] : waData
            channels.push({
                channel: "whatsapp",
                is_configured: !!wa?.id,
                is_enabled: wa?.is_enabled ?? false,
                provider_type: wa?.provider_type || null,
                label_ar: CHANNEL_LABELS_AR.whatsapp,
            })
        } catch {
            channels.push({
                channel: "whatsapp",
                is_configured: false,
                is_enabled: false,
                provider_type: null,
                label_ar: CHANNEL_LABELS_AR.whatsapp,
            })
        }

        // Messenger
        try {
            const { data: msgData } = await supabase.rpc("get_messenger_config", {
                p_tenant_id: tenantId,
            })
            const msg = Array.isArray(msgData) ? msgData[0] : msgData
            channels.push({
                channel: "messenger",
                is_configured: !!msg?.id,
                is_enabled: msg?.is_enabled ?? false,
                provider_type: msg?.provider_type || null,
                label_ar: CHANNEL_LABELS_AR.messenger,
            })
        } catch {
            channels.push({
                channel: "messenger",
                is_configured: false,
                is_enabled: false,
                provider_type: null,
                label_ar: CHANNEL_LABELS_AR.messenger,
            })
        }

        // Instagram
        try {
            const { data: igData } = await supabase.rpc("get_instagram_config", {
                p_tenant_id: tenantId,
            })
            const ig = Array.isArray(igData) ? igData[0] : igData
            channels.push({
                channel: "instagram",
                is_configured: !!ig?.id,
                is_enabled: ig?.is_enabled ?? false,
                provider_type: ig?.provider_type || null,
                label_ar: CHANNEL_LABELS_AR.instagram,
            })
        } catch {
            channels.push({
                channel: "instagram",
                is_configured: false,
                is_enabled: false,
                provider_type: null,
                label_ar: CHANNEL_LABELS_AR.instagram,
            })
        }

        // Telegram
        try {
            const { data: tgData } = await supabase.rpc("get_telegram_config", {
                p_tenant_id: tenantId,
            })
            const tg = Array.isArray(tgData) ? tgData[0] : tgData
            channels.push({
                channel: "telegram",
                is_configured: !!tg?.id,
                is_enabled: tg?.is_enabled ?? false,
                provider_type: tg?.provider_type || null,
                label_ar: CHANNEL_LABELS_AR.telegram,
            })
        } catch {
            channels.push({
                channel: "telegram",
                is_configured: false,
                is_enabled: false,
                provider_type: null,
                label_ar: CHANNEL_LABELS_AR.telegram,
            })
        }

        // Email
        try {
            const { data: emailData } = await supabase.rpc("get_email_config", {
                p_tenant_id: tenantId,
            })
            const email = Array.isArray(emailData) ? emailData[0] : emailData
            channels.push({
                channel: "email",
                is_configured: !!email?.id,
                is_enabled: email?.is_enabled ?? false,
                provider_type: email?.provider || null,
                label_ar: CHANNEL_LABELS_AR.email,
            })
        } catch {
            channels.push({
                channel: "email",
                is_configured: false,
                is_enabled: false,
                provider_type: null,
                label_ar: CHANNEL_LABELS_AR.email,
            })
        }

        return NextResponse.json({ channels })
    } catch (error) {
        console.error("Error fetching messaging channel status:", error)
        return NextResponse.json(
            { error: error instanceof Error ? error.message : "Internal server error" },
            { status: 500 }
        )
    }
})
