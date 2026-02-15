import { NextRequest, NextResponse } from "next/server"
import { createClient } from "@supabase/supabase-js"

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!

export async function GET(request: NextRequest) {
    const searchParams = request.nextUrl.searchParams
    const code = searchParams.get("code")
    const state = searchParams.get("state")
    const error = searchParams.get("error")
    const errorDescription = searchParams.get("error_description")

    // Handle error from TikTok
    if (error) {
        console.error("[TikTok Callback] OAuth error:", error, errorDescription)
        return new NextResponse(
            generateCallbackHtml(false, errorDescription || error),
            {
                status: 200,
                headers: { "Content-Type": "text/html" },
            }
        )
    }

    if (!code || !state) {
        return new NextResponse(
            generateCallbackHtml(false, "Missing code or state parameter"),
            {
                status: 200,
                headers: { "Content-Type": "text/html" },
            }
        )
    }

    try {
        // Decode state to get tenant_id
        const stateData = JSON.parse(atob(state))
        const tenantId = stateData.tenant_id

        if (!tenantId) {
            throw new Error("Missing tenant_id in state")
        }

        const supabase = createClient(supabaseUrl, supabaseServiceKey)

        // Get existing config to retrieve client credentials
        const { data: configData, error: configError } = await supabase
            .rpc("get_tiktok_config", { p_tenant_id: tenantId })
            .single()

        if (configError || !configData) {
            throw new Error("TikTok configuration not found")
        }

        const config = configData as { config: Record<string, string> }
        const tiktokConfig = config.config || {}
        const clientKey = tiktokConfig.client_key
        const clientSecret = tiktokConfig.client_secret

        if (!clientKey || !clientSecret) {
            throw new Error("Missing client credentials in configuration")
        }

        // Exchange code for access token
        const redirectUri = `${request.nextUrl.origin}/api/messenger/tiktok/callback`

        const tokenResponse = await fetch(
            "https://open.tiktokapis.com/v2/oauth/token/",
            {
                method: "POST",
                headers: {
                    "Content-Type": "application/x-www-form-urlencoded",
                },
                body: new URLSearchParams({
                    client_key: clientKey,
                    client_secret: clientSecret,
                    code: code,
                    grant_type: "authorization_code",
                    redirect_uri: redirectUri,
                }),
            }
        )

        const tokenData = await tokenResponse.json()

        if (tokenData.error?.code && tokenData.error.code !== "ok") {
            console.error("[TikTok Callback] Token error:", tokenData.error)
            throw new Error(tokenData.error.message || "Failed to exchange code for token")
        }

        // Update configuration with tokens
        const { error: updateError } = await supabase.rpc("update_tiktok_config", {
            p_tenant_id: tenantId,
            p_is_enabled: true,
            p_access_token: tokenData.access_token,
            p_refresh_token: tokenData.refresh_token,
            p_token_expires_at: new Date(
                Date.now() + tokenData.expires_in * 1000
            ).toISOString(),
            p_config: {
                ...tiktokConfig,
                open_id: tokenData.open_id,
                scope: tokenData.scope,
            },
        })

        if (updateError) {
            console.error("[TikTok Callback] Update error:", updateError)
            throw new Error("Failed to save tokens")
        }

        // Success - return HTML that closes the popup
        return new NextResponse(generateCallbackHtml(true), {
            status: 200,
            headers: { "Content-Type": "text/html" },
        })
    } catch (err) {
        console.error("[TikTok Callback] Error:", err)
        return new NextResponse(
            generateCallbackHtml(false, err instanceof Error ? err.message : "Unknown error"),
            {
                status: 200,
                headers: { "Content-Type": "text/html" },
            }
        )
    }
}

function generateCallbackHtml(success: boolean, errorMessage?: string): string {
    const message = success
        ? "تم ربط حساب TikTok بنجاح! يمكنك إغلاق هذه النافذة."
        : `فشل في ربط الحساب: ${errorMessage || "خطأ غير معروف"}`

    const bgColor = success ? "#22c55e" : "#ef4444"

    return `
<!DOCTYPE html>
<html dir="rtl" lang="ar">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>${success ? "تم الربط" : "فشل الربط"}</title>
    <style>
        body {
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
            display: flex;
            align-items: center;
            justify-content: center;
            height: 100vh;
            margin: 0;
            background: linear-gradient(135deg, #1a1a2e 0%, #16213e 100%);
            color: white;
        }
        .container {
            text-align: center;
            padding: 40px;
            background: rgba(255, 255, 255, 0.1);
            border-radius: 16px;
            backdrop-filter: blur(10px);
            max-width: 400px;
        }
        .icon {
            width: 80px;
            height: 80px;
            border-radius: 50%;
            background: ${bgColor};
            display: flex;
            align-items: center;
            justify-content: center;
            margin: 0 auto 20px;
            font-size: 40px;
        }
        h1 {
            margin: 0 0 16px;
            font-size: 24px;
        }
        p {
            margin: 0 0 24px;
            opacity: 0.8;
            font-size: 16px;
        }
        button {
            background: ${bgColor};
            color: white;
            border: none;
            padding: 12px 32px;
            border-radius: 8px;
            font-size: 16px;
            cursor: pointer;
            transition: opacity 0.2s;
        }
        button:hover {
            opacity: 0.9;
        }
    </style>
</head>
<body>
    <div class="container">
        <div class="icon">${success ? "✓" : "✕"}</div>
        <h1>${success ? "تم الربط بنجاح" : "فشل في الربط"}</h1>
        <p>${message}</p>
        <button onclick="window.close()">إغلاق النافذة</button>
    </div>
    <script>
        // Notify parent window
        if (window.opener) {
            window.opener.postMessage({
                type: 'tiktok_oauth_callback',
                success: ${success},
                error: ${errorMessage ? `"${errorMessage}"` : "null"}
            }, '*');
        }
        
        // Auto-close after 3 seconds on success
        ${success ? "setTimeout(() => window.close(), 3000);" : ""}
    </script>
</body>
</html>
`
}
