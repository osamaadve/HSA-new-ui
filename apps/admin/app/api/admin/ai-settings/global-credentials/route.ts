import { NextRequest, NextResponse } from "next/server"
import { createSupabaseAdminClient } from "@/lib/supabase"
import { withPermissionCheck } from "@/lib/auth/api-permission-guard"

export const GET = withPermissionCheck(
    'ai_settings.view',
    async () => {
        try {
            const supabase = createSupabaseAdminClient()

            const { data, error } = await supabase.rpc("get_global_ai_credentials")

            if (error) {
                console.error("Error fetching global AI credentials:", error)
                return NextResponse.json(
                    { error: "Failed to fetch global AI credentials" },
                    { status: 500 }
                )
            }

            return NextResponse.json({ credentials: data || [] })
        } catch (error) {
            console.error("Global AI credentials GET error:", error)
            return NextResponse.json(
                { error: "Internal server error" },
                { status: 500 }
            )
        }
    }
)

export const POST = withPermissionCheck(
    'ai_settings.edit_providers',
    async (request: NextRequest) => {
        try {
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
            const { data, error } = await supabase.rpc("upsert_global_ai_credential", {
                p_provider: body.provider,
                p_api_key: body.apiKey,
                p_key_name: body.keyName || null,
                p_priority: body.priority || 1,
                p_allowed_models: body.allowedModels || null,
                p_daily_limit: body.dailyLimit || null,
                p_hourly_limit: body.hourlyLimit || null,
                p_monthly_token_limit: body.monthlyTokenLimit || null,
            })

            if (error) {
                console.error("Error creating global AI credential:", error)
                return NextResponse.json(
                    { error: "Failed to create global AI credential" },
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
            console.error("Global AI credentials POST error:", error)
            return NextResponse.json(
                { error: "Internal server error" },
                { status: 500 }
            )
        }
    }
)
