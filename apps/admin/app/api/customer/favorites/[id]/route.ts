import { NextRequest, NextResponse } from "next/server"
import { createClient } from "@supabase/supabase-js"
import { cookies } from "next/headers"
import { createServerComponentClient } from "@supabase/auth-helpers-nextjs"

const supabaseAdmin = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
)

export async function DELETE(
    request: NextRequest,
    { params }: { params: { id: string } }
) {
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

        const { data, error } = await supabaseAdmin.rpc("remove_customer_favorite", {
            p_tenant_id: tenantId,
            p_user_id: user.id,
            p_favorite_id: params.id,
        })

        if (error) {
            console.error("Error removing favorite:", error)
            return NextResponse.json(
                { success: false, error: error.message },
                { status: 500 }
            )
        }

        return NextResponse.json({ success: true })
    } catch (error: any) {
        console.error("Error in favorites API:", error)
        return NextResponse.json(
            { success: false, error: "Internal server error" },
            { status: 500 }
        )
    }
}
