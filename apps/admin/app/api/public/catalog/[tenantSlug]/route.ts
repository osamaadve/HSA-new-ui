import { NextRequest, NextResponse } from "next/server"
import { createClient } from "@supabase/supabase-js"

export async function GET(
    request: NextRequest,
    { params }: { params: { tenantSlug: string } }
) {
    try {
        // Create Supabase client inside handler, not module-level (§12.20)
        const supabase = createClient(
            process.env.NEXT_PUBLIC_SUPABASE_URL!,
            process.env.SUPABASE_SERVICE_ROLE_KEY!
        )
        const { searchParams } = new URL(request.url)
        const catalogType = searchParams.get("type") || "services"
        const sectionCode = searchParams.get("section_code")
        const categoryId = searchParams.get("category_id")
        const featuredOnly = searchParams.get("featured_only") === "true"
        const limit = Math.min(parseInt(searchParams.get("limit") || "20"), 50)

        const { data, error } = await supabase.rpc("get_tenant_public_catalog", {
            p_tenant_subdomain: params.tenantSlug,
            p_catalog_type: catalogType,
            p_section_code: sectionCode || null,
            p_category_id: categoryId || null,
            p_featured_only: featuredOnly,
            p_max_items: limit,
        })

        if (error) {
            console.error("Error fetching public catalog:", error)
            return NextResponse.json(
                { success: false, error: error.message },
                { status: 500 }
            )
        }

        return NextResponse.json({
            success: true,
            data: data?.items || [],
            sections: data?.sections || [],
            categories: data?.categories || [],
        }, {
            headers: {
                'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600',
            },
        })
    } catch (error: unknown) {
        console.error("Error in public catalog API:", error)
        return NextResponse.json(
            { success: false, error: "Internal server error" },
            { status: 500 }
        )
    }
}
