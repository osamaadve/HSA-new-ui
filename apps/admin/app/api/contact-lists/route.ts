import { NextRequest, NextResponse } from "next/server"
import { createClient } from "@supabase/supabase-js"

/**
 * API Route: GET/POST /api/contact-lists
 * 
 * List and create contact lists for broadcast targeting.
 */

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY!

// GET - List contact lists
export async function GET(request: NextRequest) {
    try {
        const searchParams = request.nextUrl.searchParams
        const tenantId = searchParams.get("tenantId")
        const includeInactive = searchParams.get("includeInactive") === "true"

        if (!tenantId) {
            return NextResponse.json(
                { error: "Missing tenantId parameter" },
                { status: 400 }
            )
        }

        const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)

        const { data, error } = await supabase.rpc("get_contact_lists", {
            p_tenant_id: tenantId,
            p_include_inactive: includeInactive
        })

        if (error) {
            console.error("Error fetching contact lists:", error)
            return NextResponse.json(
                { error: error.message },
                { status: 500 }
            )
        }

        return NextResponse.json({
            lists: data || []
        })
    } catch (error) {
        console.error("API error fetching contact lists:", error)
        return NextResponse.json(
            { error: error instanceof Error ? error.message : "Internal server error" },
            { status: 500 }
        )
    }
}

// POST - Create new contact list
export async function POST(request: NextRequest) {
    try {
        const body = await request.json()
        const {
            tenant_id,
            name,
            description,
            list_type = "manual",
            filter_criteria,
            created_by
        } = body

        if (!tenant_id) {
            return NextResponse.json(
                { error: "Missing tenant_id" },
                { status: 400 }
            )
        }

        if (!name?.trim()) {
            return NextResponse.json(
                { error: "Missing name" },
                { status: 400 }
            )
        }

        const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)

        const { data, error } = await supabase.rpc("create_contact_list", {
            p_tenant_id: tenant_id,
            p_name: name,
            p_description: description || null,
            p_list_type: list_type,
            p_filter_criteria: filter_criteria || {},
            p_created_by: created_by || null
        })

        if (error) {
            console.error("Error creating contact list:", error)
            return NextResponse.json(
                { error: error.message },
                { status: 500 }
            )
        }

        return NextResponse.json({
            success: true,
            list_id: data,
            message: "Contact list created successfully"
        }, { status: 201 })
    } catch (error) {
        console.error("API error creating contact list:", error)
        return NextResponse.json(
            { error: error instanceof Error ? error.message : "Internal server error" },
            { status: 500 }
        )
    }
}
