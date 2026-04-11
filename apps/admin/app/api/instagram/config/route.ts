import { NextRequest, NextResponse } from "next/server"
import { createClient } from "@supabase/supabase-js"

/**
 * API Route: GET/PUT /api/instagram/config
 * 
 * Manages Instagram configuration for a tenant.
 */

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY!

// GET - Fetch configuration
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

        const { data, error } = await supabase.rpc("get_instagram_config", {
            p_tenant_id: tenantId
        })

        if (error) {
            console.error("Error fetching Instagram config:", error)
            return NextResponse.json(
                { error: error.message },
                { status: 500 }
            )
        }

        return NextResponse.json({
            config: data?.[0] || null
        })
    } catch (error) {
        console.error("API error fetching Instagram config:", error)
        return NextResponse.json(
            { error: error instanceof Error ? error.message : "Internal server error" },
            { status: 500 }
        )
    }
}

// PUT - Update configuration
export async function PUT(request: NextRequest) {
    try {
        const body = await request.json()
        const { tenant_id, is_enabled, config, auth_settings, rate_limits } = body

        if (!tenant_id) {
            return NextResponse.json(
                { error: "Missing tenant_id" },
                { status: 400 }
            )
        }

        const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)

        const { error } = await supabase.rpc("update_instagram_config", {
            p_tenant_id: tenant_id,
            p_is_enabled: is_enabled ?? false,
            p_config: config || {},
            p_auth_settings: auth_settings || null,
            p_rate_limits: rate_limits || null
        })

        if (error) {
            console.error("Error updating Instagram config:", error)
            return NextResponse.json(
                { error: error.message },
                { status: 500 }
            )
        }

        return NextResponse.json({
            success: true,
            message: "Instagram configuration updated"
        })
    } catch (error) {
        console.error("API error updating Instagram config:", error)
        return NextResponse.json(
            { error: error instanceof Error ? error.message : "Internal server error" },
            { status: 500 }
        )
    }
}
