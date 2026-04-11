import { NextRequest, NextResponse } from "next/server"
import { createClient } from "@supabase/supabase-js"

/**
 * API Route: POST /api/messenger/exchange-token
 * 
 * Exchanges a System User Access Token for a Page Access Token via Meta Graph API.
 * This is required for NPE (New Pages Experience) pages that cannot use System User tokens directly.
 * 
 * @see https://developers.facebook.com/docs/facebook-login/guides/access-tokens/get-long-lived
 */

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY!
const GRAPH_API_VERSION = "v19.0"

interface ExchangeTokenRequest {
    tenant_id: string
    page_id: string
    system_user_access_token: string
}

interface GraphAPIResponse {
    access_token?: string
    error?: {
        message: string
        type: string
        code: number
        fbtrace_id?: string
    }
}

export async function POST(request: NextRequest) {
    try {
        const body: ExchangeTokenRequest = await request.json()
        const { tenant_id, page_id, system_user_access_token } = body

        // Validate required fields
        if (!tenant_id || !page_id || !system_user_access_token) {
            return NextResponse.json(
                { error: "Missing required fields: tenant_id, page_id, system_user_access_token" },
                { status: 400 }
            )
        }

        // Call Meta Graph API to get Page Access Token
        const graphUrl = `https://graph.facebook.com/${GRAPH_API_VERSION}/${page_id}?fields=access_token&access_token=${encodeURIComponent(system_user_access_token)}`
        
        console.log("[exchange-token] Calling Graph API for page:", page_id)
        
        const graphResponse = await fetch(graphUrl, {
            method: "GET",
            headers: {
                "Accept": "application/json",
            },
        })

        const graphData: GraphAPIResponse = await graphResponse.json()

        if (!graphResponse.ok || graphData.error) {
            const errorMessage = graphData.error?.message || `Graph API returned ${graphResponse.status}`
            const errorCode = graphData.error?.code
            
            console.error("[exchange-token] Graph API error:", {
                code: errorCode,
                message: errorMessage,
                fbtrace_id: graphData.error?.fbtrace_id,
            })

            // Provide user-friendly error messages
            let userMessage = errorMessage
            if (errorCode === 190) {
                userMessage = "System User Access Token غير صالح أو منتهي الصلاحية. يرجى الحصول على توكن جديد من Meta Business Suite."
            } else if (errorCode === 100) {
                userMessage = "Page ID غير صحيح أو ليس لديك صلاحية الوصول إلى هذه الصفحة."
            } else if (errorCode === 200) {
                userMessage = "صلاحيات غير كافية. تأكد من أن System User لديه صلاحيات pages_messaging و pages_manage_metadata."
            }

            return NextResponse.json(
                { 
                    error: userMessage,
                    error_code: errorCode,
                    original_error: errorMessage,
                },
                { status: 400 }
            )
        }

        const pageAccessToken = graphData.access_token

        if (!pageAccessToken) {
            return NextResponse.json(
                { error: "لم يتم إرجاع Page Access Token من Meta. تأكد من صلاحيات System User." },
                { status: 400 }
            )
        }

        console.log("[exchange-token] Successfully obtained Page Access Token for page:", page_id)

        // Update the tenant's Messenger config with the new page_access_token
        const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)

        const { error: updateError } = await supabase.rpc("update_messenger_config", {
            p_tenant_id: tenant_id,
            p_page_access_token: pageAccessToken,
            p_config: null,
            p_is_enabled: null,
            p_page_id: null,
            p_page_name: null,
            p_auth_settings: null,
            p_rate_limits: null,
        })

        if (updateError) {
            console.error("[exchange-token] Failed to save Page Access Token:", updateError)
            return NextResponse.json(
                { error: "تم الحصول على التوكن لكن فشل الحفظ في قاعدة البيانات." },
                { status: 500 }
            )
        }

        return NextResponse.json({
            success: true,
            message: "تم توليد Page Access Token وحفظه بنجاح",
            page_access_token_generated: true,
        })

    } catch (error) {
        console.error("[exchange-token] Error:", error)
        return NextResponse.json(
            { error: error instanceof Error ? error.message : "Internal server error" },
            { status: 500 }
        )
    }
}
