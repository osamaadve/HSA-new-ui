import { NextRequest, NextResponse } from "next/server"
import { createClient } from "@supabase/supabase-js"

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!

export async function GET(request: NextRequest) {
    const tenantId = request.nextUrl.searchParams.get("tenantId")
    if (!tenantId) {
        return NextResponse.json({ error: "Missing tenantId parameter" }, { status: 400 })
    }
    return handleStatusCheck(tenantId)
}

export async function POST(request: NextRequest) {
    try {
        const body = await request.json()
        const tenant_id = body.tenant_id

        if (!tenant_id) {
            return NextResponse.json({ error: "Missing tenant_id" }, { status: 400 })
        }
        return handleStatusCheck(tenant_id)
    } catch (error) {
        console.error("[TikTok Status] Error:", error)
        return NextResponse.json(
            { healthy: false, error: "Internal server error" },
            { status: 500 }
        )
    }
}

async function handleStatusCheck(tenant_id: string) {
    try {
        const supabase = createClient(supabaseUrl, supabaseServiceKey)

        // Get TikTok config
        const { data: configData, error: configError } = await supabase
            .rpc("get_tiktok_config", { p_tenant_id: tenant_id })
            .single()

        if (configError || !configData) {
            return NextResponse.json({
                healthy: false,
                isConfigured: false,
                isEnabled: false,
                error: "TikTok not configured",
            })
        }

        const config = configData as {
            is_enabled: boolean
            config: Record<string, string>
        }

        if (!config.is_enabled) {
            return NextResponse.json({
                healthy: false,
                isConfigured: true,
                isEnabled: false,
                error: "TikTok channel is disabled",
            })
        }

        const tiktokConfig = config.config || {}

        if (!tiktokConfig.access_token) {
            return NextResponse.json({
                healthy: false,
                isConfigured: true,
                isEnabled: true,
                error: "No access token configured",
            })
        }

        // Try to fetch user info to verify the token
        try {
            const fields = "open_id,display_name,avatar_url,username"
            const userInfoResponse = await fetch(
                `https://open.tiktokapis.com/v2/user/info/?fields=${fields}`,
                {
                    method: "GET",
                    headers: {
                        "Authorization": `Bearer ${tiktokConfig.access_token}`,
                    },
                }
            )

            const userInfoData = await userInfoResponse.json()

            if (userInfoData.error?.code && userInfoData.error.code !== "ok") {
                // Token might be expired, try to refresh
                if (tiktokConfig.refresh_token && tiktokConfig.client_key && tiktokConfig.client_secret) {
                    const refreshResponse = await fetch(
                        "https://open.tiktokapis.com/v2/oauth/token/",
                        {
                            method: "POST",
                            headers: {
                                "Content-Type": "application/x-www-form-urlencoded",
                            },
                            body: new URLSearchParams({
                                client_key: tiktokConfig.client_key,
                                client_secret: tiktokConfig.client_secret,
                                grant_type: "refresh_token",
                                refresh_token: tiktokConfig.refresh_token,
                            }),
                        }
                    )

                    const refreshData = await refreshResponse.json()

                    if (refreshData.access_token) {
                        // Update the config with new tokens
                        await supabase.rpc("update_tiktok_config", {
                            p_tenant_id: tenant_id,
                            p_access_token: refreshData.access_token,
                            p_refresh_token: refreshData.refresh_token,
                            p_token_expires_at: new Date(
                                Date.now() + refreshData.expires_in * 1000
                            ).toISOString(),
                        })

                        return NextResponse.json({
                            healthy: true,
                            isConfigured: true,
                            isEnabled: true,
                            message: "Token refreshed successfully",
                        })
                    }
                }

                return NextResponse.json({
                    healthy: false,
                    isConfigured: true,
                    isEnabled: true,
                    error: userInfoData.error.message || "Token validation failed",
                })
            }

            const user = userInfoData.data?.user

            return NextResponse.json({
                healthy: true,
                isConfigured: true,
                isEnabled: true,
                username: user?.username,
                displayName: user?.display_name,
                avatarUrl: user?.avatar_url,
                openId: user?.open_id,
            })
        } catch (apiError) {
            console.error("[TikTok Status] API error:", apiError)
            return NextResponse.json({
                healthy: false,
                isConfigured: true,
                isEnabled: true,
                error: "Failed to connect to TikTok API",
            })
        }
    } catch (error) {
        console.error("[TikTok Status] Error:", error)
        return NextResponse.json(
            { healthy: false, error: "Internal server error" },
            { status: 500 }
        )
    }
}
