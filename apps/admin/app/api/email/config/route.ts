import { NextRequest, NextResponse } from "next/server"
import { createClient } from "@supabase/supabase-js"

/**
 * API Route: GET/PUT /api/email/config
 * 
 * Manages email configuration for a tenant (SendGrid, Resend, etc.).
 */

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY!

// GET - Fetch email configuration
export async function GET(request: NextRequest) {
    try {
        const searchParams = request.nextUrl.searchParams
        const tenantId = searchParams.get("tenantId")

        if (!tenantId) {
            return NextResponse.json(
                { error: "Missing tenantId parameter" },
                { status: 400 }
            )
        }

        const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)

        const { data, error } = await supabase.rpc("get_email_config", {
            p_tenant_id: tenantId
        })

        if (error) {
            console.error("Error fetching email config:", error)
            return NextResponse.json(
                { error: error.message },
                { status: 500 }
            )
        }

        // Mask sensitive data
        const config = data?.[0]
        if (config?.config?.api_key) {
            config.config.api_key = maskApiKey(config.config.api_key)
        }

        return NextResponse.json({
            config: config || null
        })
    } catch (error) {
        console.error("API error fetching email config:", error)
        return NextResponse.json(
            { error: error instanceof Error ? error.message : "Internal server error" },
            { status: 500 }
        )
    }
}

// PUT - Update email configuration
export async function PUT(request: NextRequest) {
    try {
        const body = await request.json()
        const {
            tenant_id,
            provider,
            config,
            from_email,
            from_name,
            reply_to,
            is_enabled,
            daily_limit,
            rate_limit_per_second
        } = body

        if (!tenant_id) {
            return NextResponse.json(
                { error: "Missing tenant_id" },
                { status: 400 }
            )
        }

        // Validate provider if provided
        const validProviders = ["sendgrid", "resend", "mailgun", "ses", "smtp"]
        if (provider && !validProviders.includes(provider)) {
            return NextResponse.json(
                { error: `Invalid provider. Must be one of: ${validProviders.join(", ")}` },
                { status: 400 }
            )
        }

        // Validate from_email format if provided
        if (from_email && !isValidEmail(from_email)) {
            return NextResponse.json(
                { error: "Invalid from_email format" },
                { status: 400 }
            )
        }

        const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)

        // Don't update API key if it's masked
        let configToUpdate = config
        if (config?.api_key && config.api_key.includes("***")) {
            // Remove masked API key from update
            const { api_key, ...restConfig } = config
            configToUpdate = Object.keys(restConfig).length > 0 ? restConfig : null
        }

        const { error } = await supabase.rpc("update_email_config", {
            p_tenant_id: tenant_id,
            p_provider: provider || null,
            p_config: configToUpdate,
            p_from_email: from_email || null,
            p_from_name: from_name || null,
            p_reply_to: reply_to || null,
            p_is_enabled: is_enabled ?? null,
            p_daily_limit: daily_limit || null,
            p_rate_limit_per_second: rate_limit_per_second || null
        })

        if (error) {
            console.error("Error updating email config:", error)
            return NextResponse.json(
                { error: error.message },
                { status: 500 }
            )
        }

        return NextResponse.json({
            success: true,
            message: "Email configuration updated"
        })
    } catch (error) {
        console.error("API error updating email config:", error)
        return NextResponse.json(
            { error: error instanceof Error ? error.message : "Internal server error" },
            { status: 500 }
        )
    }
}

function isValidEmail(email: string): boolean {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
    return emailRegex.test(email)
}

function maskApiKey(key: string): string {
    if (!key || key.length < 8) return "***"
    return key.substring(0, 4) + "***" + key.substring(key.length - 4)
}
