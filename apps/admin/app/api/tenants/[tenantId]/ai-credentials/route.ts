import { NextRequest, NextResponse } from "next/server"
import { createSupabaseAdminClient } from "@/lib/supabase"

export async function GET(
    request: NextRequest,
    { params }: { params: Promise<{ tenantId: string }> }
) {
    try {
        const { tenantId } = await params
        const supabase = createSupabaseAdminClient()

        // Get all credentials for this tenant (keys are masked)
        const { data, error } = await supabase.rpc("get_tenant_ai_credentials", {
            p_tenant_id: tenantId,
        })

        if (error) {
            console.error("Error fetching AI credentials:", error)
            return NextResponse.json(
                { error: "Failed to fetch AI credentials" },
                { status: 500 }
            )
        }

        return NextResponse.json({ credentials: data || [] })
    } catch (error) {
        console.error("AI credentials GET error:", error)
        return NextResponse.json(
            { error: "Internal server error" },
            { status: 500 }
        )
    }
}

export async function POST(
    request: NextRequest,
    { params }: { params: Promise<{ tenantId: string }> }
) {
    try {
        const { tenantId } = await params
        const body = await request.json()
        const supabase = createSupabaseAdminClient()

        // Validate required fields
        if (!body.provider || !body.apiKey) {
            return NextResponse.json(
                { error: "Provider and API key are required" },
                { status: 400 }
            )
        }

        // Validate provider
        const validProviders = ["gemini", "groq", "openai", "anthropic", "embedding"]
        if (!validProviders.includes(body.provider)) {
            return NextResponse.json(
                { error: "Invalid provider" },
                { status: 400 }
            )
        }

        // Upsert credential
        const { data, error } = await supabase.rpc("upsert_tenant_ai_credential", {
            p_tenant_id: tenantId,
            p_provider: body.provider,
            p_api_key: body.apiKey,
            p_key_name: body.keyName || null,
            p_priority: body.priority || 1,
            p_allowed_models: body.allowedModels || null,
            p_daily_limit: body.dailyLimit || null,
            p_hourly_limit: body.hourlyLimit || null,
            p_monthly_token_limit: body.monthlyTokenLimit || null,
            p_user_id: null, // TODO: Get from auth context
        })

        if (error) {
            console.error("Error creating AI credential:", error)
            return NextResponse.json(
                { error: "Failed to create AI credential" },
                { status: 500 }
            )
        }

        if (!data?.success) {
            return NextResponse.json(
                { error: data?.error || "Failed to create credential" },
                { status: 400 }
            )
        }

        return NextResponse.json(data)
    } catch (error) {
        console.error("AI credentials POST error:", error)
        return NextResponse.json(
            { error: "Internal server error" },
            { status: 500 }
        )
    }
}
