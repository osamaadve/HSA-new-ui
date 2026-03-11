import { NextResponse } from "next/server"
import { withManagerContext } from "@/lib/api/with-schema-context"

/**
 * API Route: POST /api/broadcasts/ai-enhance
 * 
 * Proxy to the broadcast-ai-enhance edge function.
 * Provides AI marketing enhancements for broadcast campaigns.
 * 
 * Actions: enhance_message, generate_product_message, generate_service_message,
 *          suggest_subject, suggest_name, analyze_audience
 */

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY!

export const POST = withManagerContext(async (request, context) => {
    try {
        if (!context.tenantId) {
            return NextResponse.json({ error: "Missing tenant context" }, { status: 400 })
        }

        const body = await request.json()

        // Forward to edge function with tenant_id injected
        const response = await fetch(`${SUPABASE_URL}/functions/v1/broadcast-ai-enhance`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "Authorization": `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
            },
            body: JSON.stringify({
                ...body,
                tenant_id: context.tenantId,
            }),
        })

        const data = await response.json()

        if (!response.ok) {
            return NextResponse.json(
                { error: data.error || "AI enhancement failed" },
                { status: response.status }
            )
        }

        return NextResponse.json(data)
    } catch (error) {
        console.error("AI enhance API error:", error)
        return NextResponse.json(
            { error: error instanceof Error ? error.message : "Internal server error" },
            { status: 500 }
        )
    }
})
