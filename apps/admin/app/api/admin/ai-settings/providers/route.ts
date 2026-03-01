import { NextResponse } from "next/server"
import { createSupabaseAdminClient } from "@/lib/supabase"

export async function GET() {
    try {
        const supabase = createSupabaseAdminClient()

        const { data, error } = await supabase.rpc("get_global_ai_providers")

        if (error) {
            console.error("Error fetching AI providers:", error)
            return NextResponse.json(
                { error: "Failed to fetch AI providers" },
                { status: 500 }
            )
        }

        return NextResponse.json({ providers: data || [] })
    } catch {
        return NextResponse.json(
            { error: "Internal server error" },
            { status: 500 }
        )
    }
}
