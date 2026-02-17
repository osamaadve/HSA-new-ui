import { NextRequest, NextResponse } from "next/server"
import { createClient } from "@supabase/supabase-js"

/**
 * API Route: GET/PATCH/DELETE /api/contact-lists/[listId]
 * 
 * Get, update, or delete a specific contact list.
 */

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY!

interface RouteParams {
    params: Promise<{ listId: string }>
}

// GET - Get contact list details
export async function GET(request: NextRequest, { params }: RouteParams) {
    try {
        const { listId } = await params
        const searchParams = request.nextUrl.searchParams
        const tenantId = searchParams.get("tenantId")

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

        const { data, error } = await supabase.rpc("execute_sql", {
            sql: `
                SELECT 
                    id, name, description, list_type, filter_criteria,
                    contact_count, last_sync_at, is_active,
                    created_by, created_at, updated_at
                FROM ${tenant.schema_name}.contact_lists
                WHERE id = $1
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

        if (!data?.length) {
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
}

// PATCH - Update contact list
export async function PATCH(request: NextRequest, { params }: RouteParams) {
    try {
        const { listId } = await params
        const body = await request.json()
        const { tenant_id, ...updates } = body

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

        // Build update query
        const allowedFields = ["name", "description", "list_type", "filter_criteria", "is_active"]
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
        updateValues.push(listId)

        const { error } = await supabase.rpc("execute_sql", {
            sql: `
                UPDATE ${tenant.schema_name}.contact_lists
                SET ${updateFields.join(", ")}
                WHERE id = $${paramIndex}
            `,
            params: updateValues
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
}

// DELETE - Delete contact list
export async function DELETE(request: NextRequest, { params }: RouteParams) {
    try {
        const { listId } = await params
        const searchParams = request.nextUrl.searchParams
        const tenantId = searchParams.get("tenantId")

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

        const { error } = await supabase.rpc("execute_sql", {
            sql: `DELETE FROM ${tenant.schema_name}.contact_lists WHERE id = $1`,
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
}
