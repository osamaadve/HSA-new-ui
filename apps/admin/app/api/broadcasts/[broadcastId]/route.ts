import { NextResponse } from "next/server"
import { createClient } from "@supabase/supabase-js"
import { withManagerContext } from "@/lib/api/with-schema-context"

/**
 * API Route: GET/PATCH/DELETE /api/broadcasts/[broadcastId]
 * 
 * Get, update, or delete a specific broadcast.
 */

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY!

// Removed manual RouteParams interface since withManagerContext provides it

export const GET = withManagerContext(async (request, context, routeParams) => {
    try {
        const params = routeParams?.params as { broadcastId?: string } | undefined
        const broadcastId = params?.broadcastId
        
        const tenantId = context.tenantId

        if (!tenantId) {
            return NextResponse.json(
                { error: "Missing tenantId parameter" },
                { status: 400 }
            )
        }

        const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)

        const { data, error } = await supabase.rpc("get_broadcast_stats", {
            p_tenant_id: tenantId,
            p_broadcast_id: broadcastId
        })

        if (error) {
            console.error("Error fetching broadcast:", error)
            return NextResponse.json(
                { error: error.message },
                { status: 500 }
            )
        }

        if (!data?.length) {
            return NextResponse.json(
                { error: "Broadcast not found" },
                { status: 404 }
            )
        }

        return NextResponse.json({
            broadcast: data[0]
        })
    } catch (error) {
        console.error("API error fetching broadcast:", error)
        return NextResponse.json(
            { error: error instanceof Error ? error.message : "Internal server error" },
            { status: 500 }
        )
    }
})

// PATCH - Update broadcast (only allowed for draft/scheduled status)
export const PATCH = withManagerContext(async (request, context, routeParams) => {
    try {
        const params = routeParams?.params as { broadcastId?: string } | undefined
        const broadcastId = params?.broadcastId
        const body = await request.json()
        const updates = body
        const tenant_id = context.tenantId

        if (!tenant_id) {
            return NextResponse.json(
                { error: "Missing tenant_id" },
                { status: 400 }
            )
        }

        const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)

        // Get tenant schema
        const { data: tenant } = await supabase
            .from("tenants")
            .select("schema_name")
            .eq("id", tenant_id)
            .single()

        if (!tenant) {
            return NextResponse.json(
                { error: "Tenant not found" },
                { status: 404 }
            )
        }

        // Build update query dynamically
        const allowedFields = [
            "name", "description", "message_text", "subject", "channels",
            "list_id", "audience_type", "audience_filter",
            "message_template_id", "message_template_params",
            "schedule_type", "scheduled_at", "timezone",
            "messages_per_second", "respect_quiet_hours",
            "quiet_start_time", "quiet_end_time"
        ]

        const updateFields: string[] = []
        const updateValues: unknown[] = []
        let paramIndex = 1

        for (const field of allowedFields) {
            if (updates[field] !== undefined) {
                updateFields.push(`${field} = $${paramIndex}`)
                updateValues.push(updates[field])
                paramIndex++
            }
        }

        if (updateFields.length === 0) {
            return NextResponse.json(
                { error: "No valid fields to update" },
                { status: 400 }
            )
        }

        updateFields.push(`updated_at = NOW()`)
        updateValues.push(broadcastId)

        const { error } = await supabase.rpc("execute_sql", {
            sql: `
                UPDATE ${tenant.schema_name}.broadcasts
                SET ${updateFields.join(", ")}
                WHERE id = $${paramIndex}
                AND status IN ('draft', 'scheduled')
            `,
            params: updateValues
        })

        if (error) {
            console.error("Error updating broadcast:", error)
            return NextResponse.json(
                { error: error.message },
                { status: 500 }
            )
        }

        return NextResponse.json({
            success: true,
            message: "Broadcast updated"
        })
    } catch (error) {
        console.error("API error updating broadcast:", error)
        return NextResponse.json(
            { error: error instanceof Error ? error.message : "Internal server error" },
            { status: 500 }
        )
    }
})

// DELETE - Delete broadcast (only allowed for draft status)
export const DELETE = withManagerContext(async (request, context, routeParams) => {
    try {
        const params = routeParams?.params as { broadcastId?: string } | undefined
        const broadcastId = params?.broadcastId
        const tenantId = context.tenantId

        if (!tenantId) {
            return NextResponse.json(
                { error: "Missing tenantId parameter" },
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

        // Only allow deleting draft broadcasts
        const { error } = await supabase.rpc("execute_sql", {
            sql: `
                DELETE FROM ${tenant.schema_name}.broadcasts
                WHERE id = $1 AND status = 'draft'
            `,
            params: [broadcastId]
        })

        if (error) {
            console.error("Error deleting broadcast:", error)
            return NextResponse.json(
                { error: error.message },
                { status: 500 }
            )
        }

        return NextResponse.json({
            success: true,
            message: "Broadcast deleted"
        })
    } catch (error) {
        console.error("API error deleting broadcast:", error)
        return NextResponse.json(
            { error: error instanceof Error ? error.message : "Internal server error" },
            { status: 500 }
        )
    }
})
