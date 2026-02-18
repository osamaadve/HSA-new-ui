import { NextRequest, NextResponse } from "next/server"
import { createClient } from "@supabase/supabase-js"
import { cookies } from "next/headers"
import { createServerComponentClient } from "@supabase/auth-helpers-nextjs"

const supabaseAdmin = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
)

// GET - List user's favorites
export async function GET(request: NextRequest) {
    try {
        const cookieStore = cookies()
        const supabase = createServerComponentClient({ cookies: () => cookieStore })
        
        const { data: { user }, error: authError } = await supabase.auth.getUser()
        if (authError || !user) {
            return NextResponse.json(
                { success: false, error: "Unauthorized" },
                { status: 401 }
            )
        }

        // Get user's tenant from metadata
        const tenantId = user.user_metadata?.tenant_id
        if (!tenantId) {
            return NextResponse.json(
                { success: false, error: "No tenant associated with user" },
                { status: 400 }
            )
        }

        const { data, error } = await supabaseAdmin.rpc("get_customer_favorites", {
            p_tenant_id: tenantId,
            p_user_id: user.id,
        })

        if (error) {
            console.error("Error fetching favorites:", error)
            return NextResponse.json(
                { success: false, error: error.message },
                { status: 500 }
            )
        }

        return NextResponse.json({
            success: true,
            data: data || [],
        })
    } catch (error: any) {
        console.error("Error in favorites API:", error)
        return NextResponse.json(
            { success: false, error: "Internal server error" },
            { status: 500 }
        )
    }
}

// POST - Add to favorites
export async function POST(request: NextRequest) {
    try {
        const cookieStore = cookies()
        const supabase = createServerComponentClient({ cookies: () => cookieStore })
        
        const { data: { user }, error: authError } = await supabase.auth.getUser()
        if (authError || !user) {
            return NextResponse.json(
                { success: false, error: "Unauthorized" },
                { status: 401 }
            )
        }

        const tenantId = user.user_metadata?.tenant_id
        if (!tenantId) {
            return NextResponse.json(
                { success: false, error: "No tenant associated with user" },
                { status: 400 }
            )
        }

        const body = await request.json()
        const { item_type, item_id } = body

        if (!item_type || !item_id) {
            return NextResponse.json(
                { success: false, error: "item_type and item_id are required" },
                { status: 400 }
            )
        }

        if (!["service", "product"].includes(item_type)) {
            return NextResponse.json(
                { success: false, error: "item_type must be 'service' or 'product'" },
                { status: 400 }
            )
        }

        const { data, error } = await supabaseAdmin.rpc("add_customer_favorite", {
            p_tenant_id: tenantId,
            p_user_id: user.id,
            p_item_type: item_type,
            p_item_id: item_id,
        })

        if (error) {
            console.error("Error adding favorite:", error)
            return NextResponse.json(
                { success: false, error: error.message },
                { status: 500 }
            )
        }

        return NextResponse.json({
            success: true,
            data: data,
        })
    } catch (error: any) {
        console.error("Error in favorites API:", error)
        return NextResponse.json(
            { success: false, error: "Internal server error" },
            { status: 500 }
        )
    }
}
