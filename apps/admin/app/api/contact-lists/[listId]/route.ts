import { NextResponse } from "next/server"
import { createClient } from "@supabase/supabase-js"
import { withManagerContext } from "@/lib/api/with-schema-context"

/**
 * API Route: GET/PATCH/DELETE /api/contact-lists/[listId]
 * 
 * Get, update, or delete a specific contact list.
 */

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY!

// GET - Get contact list details
export const GET = withManagerContext(async (request, context, routeParams) => {
    try {
        console.log("ROUTE PARAMS IN [listId]/route.ts GET:", routeParams)
        const { listId } = routeParams?.params as { listId: string }
        const tenantId = context.tenantId
        console.log("EXTRACTED LIST ID:", listId, "TENANT ID:", tenantId)

        if (!tenantId) {
            return NextResponse.json(
                { error: "Missing tenantId parameter" },
                { status: 400 }
            )
        }

        const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)

        // Use execute_sql RPC to query tenant schema (PostgREST doesn't allow dynamic schema)
        const { data: tenantData } = await supabase
            .from("tenants")
            .select("schema_name")
            .eq("id", tenantId)
            .single()

        if (!tenantData) {
            return NextResponse.json(
                { error: "Tenant not found" },
                { status: 404 }
            )
        }

        const { data, error } = await supabase.rpc("execute_sql", {
            sql: `
                SELECT 
                    id, name, description, list_type, filter_criteria,
                    contact_count, last_sync_at, is_active,
                    created_by, created_at, updated_at
                FROM ${tenantData.schema_name}.contact_lists
                WHERE id = $1
                LIMIT 1
            `,
            params: [listId]
        })

        if (error) {
            console.error("Error fetching contact list:", error)
            return NextResponse.json(
                { error: error.message },
                { status: 500 }
            )
        }

        if (!data || data.length === 0) {
            return NextResponse.json(
                { error: "Contact list not found" },
                { status: 404 }
            )
        }

        return NextResponse.json({
            list: data[0]
        })
    } catch (error) {
        console.error("API error fetching contact list:", error)
        return NextResponse.json(
            { error: error instanceof Error ? error.message : "Internal server error" },
            { status: 500 }
        )
    }
})

// PATCH - Update contact list
export const PATCH = withManagerContext(async (request, context, routeParams) => {
    try {
        const { listId } = routeParams?.params as { listId: string }
        const body = await request.json()
        const { ...updates } = body
        const tenant_id = context.tenantId

        if (!tenant_id) {
            return NextResponse.json(
                { error: "Missing tenant_id" },
                { status: 400 }
            )
        }

        const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)

        // Get tenant schema
        const { data: tenantData } = await supabase
            .from("tenants")
            .select("schema_name")
            .eq("id", tenant_id)
            .single()

        if (!tenantData) {
            return NextResponse.json(
                { error: "Tenant not found" },
                { status: 404 }
            )
        }

        // Build update object
        const allowedFields = ["name", "description", "list_type", "filter_criteria", "is_active"]
        const updateData: Record<string, unknown> = {}

        for (const field of allowedFields) {
            if (updates[field] !== undefined) {
                updateData[field] = updates[field]
            }
        }

        if (Object.keys(updateData).length === 0) {
            return NextResponse.json(
                { error: "No valid fields to update" },
                { status: 400 }
            )
        }

        updateData.updated_at = new Date().toISOString()

        // Build SET clause for SQL
        const setClauses = Object.keys(updateData).map((key, idx) => `${key} = $${idx + 2}`).join(", ")
        const values = [listId, ...Object.values(updateData)]

        const { error } = await supabase.rpc("execute_sql", {
            sql: `UPDATE ${tenantData.schema_name}.contact_lists SET ${setClauses} WHERE id = $1`,
            params: values
        })

        if (error) {
            console.error("Error updating contact list:", error)
            return NextResponse.json(
                { error: error.message },
                { status: 500 }
            )
        }

        return NextResponse.json({
            success: true,
            message: "Contact list updated"
        })
    } catch (error) {
        console.error("API error updating contact list:", error)
        return NextResponse.json(
            { error: error instanceof Error ? error.message : "Internal server error" },
            { status: 500 }
        )
    }
})

// DELETE - Delete contact list
export const DELETE = withManagerContext(async (request, context, routeParams) => {
    try {
        const { listId } = routeParams?.params as { listId: string }
        const tenantId = context.tenantId

        if (!tenantId) {
            return NextResponse.json(
                { error: "Missing tenantId parameter" },
                { status: 400 }
            )
        }

        const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)

        // Get tenant schema
        const { data: tenantData } = await supabase
            .from("tenants")
            .select("schema_name")
            .eq("id", tenantId)
            .single()

        if (!tenantData) {
            return NextResponse.json(
                { error: "Tenant not found" },
                { status: 404 }
            )
        }

        const { error } = await supabase.rpc("execute_sql", {
            sql: `DELETE FROM ${tenantData.schema_name}.contact_lists WHERE id = $1`,
            params: [listId]
        })

        if (error) {
            console.error("Error deleting contact list:", error)
            return NextResponse.json(
                { error: error.message },
                { status: 500 }
            )
        }

        return NextResponse.json({
            success: true,
            message: "Contact list deleted"
        })
    } catch (error) {
        console.error("API error deleting contact list:", error)
        return NextResponse.json(
            { error: error instanceof Error ? error.message : "Internal server error" },
            { status: 500 }
        )
    }
})
