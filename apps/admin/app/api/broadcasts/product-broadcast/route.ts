import { NextResponse } from "next/server"
import { createClient } from "@supabase/supabase-js"
import { withManagerContext } from "@/lib/api/with-schema-context"

/**
 * API Route: POST /api/broadcasts/product-broadcast
 * 
 * Create a broadcast from product selection.
 * Auto-generates the message text from product catalog data.
 */

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY!

export const POST = withManagerContext(async (request, context) => {
    try {
        const body = await request.json()
        const tenant_id = context.tenantId
        const created_by = context.userId
        const {
            product_ids,
            list_id,
            channels = ["whatsapp"],
            schedule_type = "immediate",
            scheduled_at,
            include_prices = true,
            promo_text
        } = body

        if (!tenant_id) {
            return NextResponse.json({ error: "Missing tenant_id" }, { status: 400 })
        }
        if (!product_ids?.length) {
            return NextResponse.json({ error: "Missing product_ids" }, { status: 400 })
        }
        if (!list_id) {
            return NextResponse.json({ error: "Missing list_id" }, { status: 400 })
        }

        const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)

        const { data, error } = await supabase.rpc("create_product_broadcast", {
            p_tenant_id: tenant_id,
            p_product_ids: product_ids,
            p_list_id: list_id,
            p_channels: channels,
            p_schedule_type: schedule_type,
            p_scheduled_at: scheduled_at || null,
            p_include_prices: include_prices,
            p_promo_text: promo_text || null,
            p_created_by: created_by || null,
        })

        if (error) {
            console.error("Error creating product broadcast:", error)
            return NextResponse.json({ error: error.message }, { status: 500 })
        }

        return NextResponse.json({
            success: true,
            broadcast_id: data,
            message: "Product broadcast created successfully",
        }, { status: 201 })
    } catch (error) {
        console.error("API error creating product broadcast:", error)
        return NextResponse.json(
            { error: error instanceof Error ? error.message : "Internal server error" },
            { status: 500 }
        )
    }
})
