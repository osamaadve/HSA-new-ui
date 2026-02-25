import { NextRequest, NextResponse } from "next/server"
import { createClient } from "@supabase/supabase-js"

const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
)

export async function GET(
    request: NextRequest,
    { params }: { params: { tenantSlug: string } }
) {
    try {
        const { tenantSlug } = params

        if (!tenantSlug) {
            return NextResponse.json(
                { error: "Tenant slug is required" },
                { status: 400 }
            )
        }

        // Get tenant by subdomain
        const { data: tenant, error: tenantError } = await supabase
            .from("tenants")
            .select("id, schema_name")
            .eq("subdomain", tenantSlug)
            .eq("status", "active")
            .single()

        if (tenantError || !tenant) {
            return NextResponse.json(
                { error: "Tenant not found" },
                { status: 404 }
            )
        }

        // Fetch messaging configs using RPCs
        const configs: Record<string, unknown> = {}

        // WhatsApp
        const { data: whatsapp } = await supabase.rpc("get_whatsapp_config", {
            p_tenant_id: tenant.id
        })
        if (whatsapp?.phone_number) {
            configs.whatsapp = {
                phone: whatsapp.phone_number,
                enabled: whatsapp.is_active !== false
            }
        }

        // Messenger
        const { data: messenger } = await supabase.rpc("get_messenger_config", {
            p_tenant_id: tenant.id
        })
        if (messenger?.page_id) {
            configs.messenger = {
                page_id: messenger.page_id,
                enabled: messenger.is_active !== false
            }
        }

        // Instagram
        const { data: instagram } = await supabase.rpc("get_instagram_config", {
            p_tenant_id: tenant.id
        })
        if (instagram?.username) {
            configs.instagram = {
                username: instagram.username,
                enabled: instagram.is_active !== false
            }
        }

        // Telegram
        const { data: telegram } = await supabase.rpc("get_telegram_config", {
            p_tenant_id: tenant.id
        })
        if (telegram?.bot_username) {
            configs.telegram = {
                bot_username: telegram.bot_username,
                enabled: telegram.is_active !== false
            }
        }

        return NextResponse.json(configs, {
            headers: {
                "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600"
            }
        })
    } catch (error: unknown) {
        console.error("Error fetching messaging configs:", error)
        return NextResponse.json(
            { error: "Internal server error" },
            { status: 500 }
        )
    }
}
