import { NextResponse } from "next/server"
import { createClient } from "@supabase/supabase-js"
import { withManagerContext } from "@/lib/api/with-schema-context"

/**
 * API Route: POST /api/contact-lists/[listId]/import-social
 * 
 * Import social media contacts into a contact list.
 * Supports two modes:
 * 1. Specific contacts: Pass array of { platform, contact_id } to import selected contacts
 * 2. Filter-based: Pass platform/filters to sync all matching contacts (legacy)
 */

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY!

export const POST = withManagerContext(async (
    request,
    context,
    routeParams
) => {
    try {
        const body = await request.json()
        const tenant_id = context.tenantId
        const params = routeParams?.params as { listId: string } | undefined
        const listId = params?.listId
        const {
            contacts,  // Array of { platform, contact_id } for specific imports
            platform,
            min_messages = 1,
            active_since,
            auth_status,
        } = body

        if (!tenant_id) {
            return NextResponse.json(
                { error: "Missing tenant_id" },
                { status: 400 }
            )
        }

        if (!listId) {
            return NextResponse.json(
                { error: "Missing listId parameter" },
                { status: 400 }
            )
        }

        const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)

        // Mode 1: Import specific selected contacts
        if (contacts && Array.isArray(contacts) && contacts.length > 0) {
            console.log("📥 Importing selected contacts:", JSON.stringify(contacts, null, 2))
            console.log("📋 List ID:", listId, "Tenant ID:", tenant_id)
            
            const { data, error } = await supabase.rpc("import_selected_social_contacts", {
                p_tenant_id: tenant_id,
                p_list_id: listId,
                p_contacts: contacts,
            })

            console.log("📊 RPC Response - data:", JSON.stringify(data), "error:", error)
            
            if (error) {
                console.error("Error importing selected contacts to list:", error)
                return NextResponse.json(
                    { error: error.message },
                    { status: 500 }
                )
            }

            const result = data?.[0] || { added_count: 0, skipped_count: 0, merged_count: 0, total_in_list: 0 }
            console.log("📊 Parsed result:", JSON.stringify(result))

            return NextResponse.json({
                success: true,
                ...result,
                message: `Added ${result.added_count} contacts${result.merged_count > 0 ? `, merged ${result.merged_count}` : ''}, skipped ${result.skipped_count} duplicates. List now has ${result.total_in_list} members.`,
            })
        }

        // Mode 2: Legacy filter-based sync (import all matching contacts)
        const { data, error } = await supabase.rpc("sync_contacts_to_list", {
            p_tenant_id: tenant_id,
            p_list_id: listId,
            p_platform: platform || null,
            p_min_messages: min_messages,
            p_active_since: active_since || null,
            p_auth_status: auth_status || null,
        })

        if (error) {
            console.error("Error syncing contacts to list:", error)
            return NextResponse.json(
                { error: error.message },
                { status: 500 }
            )
        }

        const result = data?.[0] || { added_count: 0, skipped_count: 0, merged_count: 0, total_in_list: 0 }

        return NextResponse.json({
            success: true,
            ...result,
            message: `Added ${result.added_count} contacts${result.merged_count > 0 ? `, merged ${result.merged_count}` : ''}, skipped ${result.skipped_count} duplicates. List now has ${result.total_in_list} members.`,
        })
    } catch (error) {
        console.error("API error importing social contacts:", error)
        return NextResponse.json(
            { error: error instanceof Error ? error.message : "Internal server error" },
            { status: 500 }
        )
    }
})
