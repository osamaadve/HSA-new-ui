import { NextRequest, NextResponse } from "next/server"
import { createSupabaseAdminClient } from "@/lib/supabase"
import { withPermissionCheck } from "@/lib/auth/api-permission-guard"

export const GET = withPermissionCheck(
    'tenant_settings.ai_channels',
    async (request: NextRequest, context) => {
        try {
            const { tenantId } = await context.params
            const supabase = createSupabaseAdminClient()

            // Get all AI settings for this tenant
            const { data, error } = await supabase.rpc("get_tenant_ai_settings", {
                p_tenant_id: tenantId,
            })

            if (error) {
                console.error("Error fetching AI settings:", error)
                return NextResponse.json(
                    { error: "Failed to fetch AI settings" },
                    { status: 500 }
                )
            }

            return NextResponse.json({ settings: data || [] })
        } catch (error) {
            console.error("AI settings GET error:", error)
            return NextResponse.json(
                { error: "Internal server error" },
                { status: 500 }
            )
        }
    }
)
