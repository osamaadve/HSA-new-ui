import { NextResponse } from "next/server"
import { createClient } from "@supabase/supabase-js"
import { withManagerContext } from "@/lib/api/with-schema-context"

/**
 * API Route: GET/POST/DELETE /api/contact-lists/[listId]/members
 * 
 * Manage members of a contact list.
 */

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY!

// GET - Get list members
export const GET = withManagerContext(async (request, context, routeParams) => {
    try {
        const { listId } = routeParams?.params as { listId: string }
        const searchParams = request.nextUrl.searchParams
        const tenantId = context.tenantId
        const limit = parseInt(searchParams.get("limit") || "100")
        const offset = parseInt(searchParams.get("offset") || "0")
        const subscribedOnly = searchParams.get("subscribedOnly") !== "false"

        if (!tenantId) {
            return NextResponse.json(
                { error: "Missing tenantId parameter" },
                { status: 400 }
            )
        }

        const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)

        const { data, error } = await supabase.rpc("get_list_members", {
            p_tenant_id: tenantId,
            p_list_id: listId,
            p_limit: limit,
            p_offset: offset,
            p_subscribed_only: subscribedOnly
        })

        if (error) {
            console.error("Error fetching list members:", error)
            return NextResponse.json(
                { error: error.message },
                { status: 500 }
            )
        }

        return NextResponse.json({
            members: data || [],
            pagination: {
                limit,
                offset,
                hasMore: (data?.length || 0) === limit
            }
        })
    } catch (error) {
        console.error("API error fetching list members:", error)
        return NextResponse.json(
            { error: error instanceof Error ? error.message : "Internal server error" },
            { status: 500 }
        )
    }
})

// POST - Add members to list
export const POST = withManagerContext(async (request, context, routeParams) => {
    try {
        const { listId } = routeParams?.params as { listId: string }
        const body = await request.json()
        const { members } = body
        const tenant_id = context.tenantId

        if (!tenant_id) {
            return NextResponse.json(
                { error: "Missing tenant_id" },
                { status: 400 }
            )
        }

        if (!Array.isArray(members) || members.length === 0) {
            return NextResponse.json(
                { error: "members array is required" },
                { status: 400 }
            )
        }

        // Validate each member has at least phone_number or email
        for (const member of members) {
            if (!member.phone_number && !member.email && !member.user_id) {
                return NextResponse.json(
                    { error: "Each member must have phone_number, email, or user_id" },
                    { status: 400 }
                )
            }
        }

        const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)

        const { data, error } = await supabase.rpc("add_list_members", {
            p_tenant_id: tenant_id,
            p_list_id: listId,
            p_members: members
        })

        if (error) {
            console.error("Error adding list members:", error)
            return NextResponse.json(
                { error: error.message },
                { status: 500 }
            )
        }

        const result = data?.[0] || { added_count: 0, skipped_count: 0 }

        return NextResponse.json({
            success: true,
            added_count: result.added_count,
            skipped_count: result.skipped_count,
            message: `Added ${result.added_count} members, skipped ${result.skipped_count} duplicates`
        })
    } catch (error) {
        console.error("API error adding list members:", error)
        return NextResponse.json(
            { error: error instanceof Error ? error.message : "Internal server error" },
            { status: 500 }
        )
    }
})

// DELETE - Remove members from list
export const DELETE = withManagerContext(async (request, context, routeParams) => {
    try {
        const { listId } = routeParams?.params as { listId: string }
        const body = await request.json()
        const { member_ids } = body
        const tenant_id = context.tenantId

        if (!tenant_id) {
            return NextResponse.json(
                { error: "Missing tenant_id" },
                { status: 400 }
            )
        }

        if (!Array.isArray(member_ids) || member_ids.length === 0) {
            return NextResponse.json(
                { error: "member_ids array is required" },
                { status: 400 }
            )
        }

        const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)

        const { data, error } = await supabase.rpc("remove_list_members", {
            p_tenant_id: tenant_id,
            p_list_id: listId,
            p_member_ids: member_ids
        })

        if (error) {
            console.error("Error removing list members:", error)
            return NextResponse.json(
                { error: error.message },
                { status: 500 }
            )
        }

        return NextResponse.json({
            success: true,
            removed_count: data || 0,
            message: `Removed ${data || 0} members`
        })
    } catch (error) {
        console.error("API error removing list members:", error)
        return NextResponse.json(
            { error: error instanceof Error ? error.message : "Internal server error" },
            { status: 500 }
        )
    }
})
