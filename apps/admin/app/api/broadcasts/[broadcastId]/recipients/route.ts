import { NextResponse } from "next/server"
import { createClient } from "@supabase/supabase-js"
import { withManagerContext } from "@/lib/api/with-schema-context"

/**
 * API Route: GET /api/broadcasts/[broadcastId]/recipients
 * 
 * Get recipient list with delivery status for a broadcast.
 */

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY!

// Removed manual RouteParams interface since withManagerContext provides it

export const GET = withManagerContext(async (request, context, routeParams) => {
    try {
        const params = routeParams?.params as { broadcastId?: string } | undefined
        const broadcastId = params?.broadcastId
        const searchParams = new URL(request.url).searchParams
        
        const tenantId = context.tenantId
        const status = searchParams.get("status")
        const limit = parseInt(searchParams.get("limit") || "50")
        const offset = parseInt(searchParams.get("offset") || "0")

        if (!tenantId) {
            return NextResponse.json(
                { error: "Missing tenant context" },
                { status: 400 }
            )
        }

        const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)

        // Get tenant schema
        const { data: tenant } = await supabase
            .from("tenants")
            .select("schema_name")
            .eq("id", tenantId)
            .single()

        if (!tenant) {
            return NextResponse.json(
                { error: "Tenant not found" },
                { status: 404 }
            )
        }

        // Build query with optional status filter
        let statusFilter = ""
        const queryParams: unknown[] = [broadcastId, limit, offset]

        if (status) {
            statusFilter = "AND status = $4"
            queryParams.push(status)
        }

        const { data, error } = await supabase.rpc("execute_sql", {
            sql: `
                SELECT 
                    id,
                    phone_number,
                    email,
                    display_name,
                    status,
                    channel_status,
                    sent_at,
                    delivered_at,
                    read_at,
                    failed_at,
                    error_message,
                    retry_count
                FROM ${tenant.schema_name}.broadcast_recipients
                WHERE broadcast_id = $1 ${statusFilter}
                ORDER BY created_at
                LIMIT $2 OFFSET $3
            `,
            params: queryParams
        })

        if (error) {
            console.error("Error fetching recipients:", error)
            return NextResponse.json(
                { error: error.message },
                { status: 500 }
            )
        }

        // Get total count
        const countStatusFilter = status ? "AND status = $2" : ""
        const { data: countData } = await supabase.rpc("execute_sql", {
            sql: `
                SELECT COUNT(*) as total
                FROM ${tenant.schema_name}.broadcast_recipients
                WHERE broadcast_id = $1 ${countStatusFilter}
            `,
            params: status ? [broadcastId, status] : [broadcastId]
        })

        const total = countData?.[0]?.total || 0

        return NextResponse.json({
            recipients: data || [],
            pagination: {
                total,
                limit,
                offset,
                hasMore: offset + limit < total
            }
        })
    } catch (error) {
        console.error("API error fetching recipients:", error)
        return NextResponse.json(
            { error: error instanceof Error ? error.message : "Internal server error" },
            { status: 500 }
        )
    }
})
