import { NextRequest, NextResponse } from "next/server"
import { withPermissionCheck } from "@/lib/auth/api-permission-guard"

export const GET = withPermissionCheck(
    'ai_settings.view',
    async (request: NextRequest, { admin, supabase }) => {
        try {
            const { searchParams } = new URL(request.url)

            const sortBy = searchParams.get("sortBy") || "messages_today"
            const sortDir = searchParams.get("sortDir") || "desc"
            const filterTier = searchParams.get("tier") || null
            const filterStatus = searchParams.get("status") || null
            const search = searchParams.get("search") || null
            const limit = Math.min(parseInt(searchParams.get("limit") || "50", 10), 100)
            const offset = parseInt(searchParams.get("offset") || "0", 10)

            // Validate sort fields
            const validSortFields = ["messages_today", "messages_month", "tokens_month", "total_messages", "name", "tier"]
            const validSortDirs = ["asc", "desc"]
            const validStatuses = ["active", "suspended", "ai_disabled", "own_keys"]

            if (!validSortFields.includes(sortBy)) {
                return NextResponse.json(
                    { error: "Invalid sort field" },
                    { status: 400 }
                )
            }

            if (!validSortDirs.includes(sortDir)) {
                return NextResponse.json(
                    { error: "Invalid sort direction" },
                    { status: 400 }
                )
            }

            if (filterStatus && !validStatuses.includes(filterStatus)) {
                return NextResponse.json(
                    { error: "Invalid status filter" },
                    { status: 400 }
                )
            }

            const { data, error } = await supabase.rpc("get_ai_tenant_usage_list", {
                p_sort_by: sortBy,
                p_sort_dir: sortDir,
                p_filter_tier: filterTier,
                p_filter_status: filterStatus,
                p_search: search,
                p_limit: limit,
                p_offset: offset,
                p_tenant_ids: admin.assigned_tenant_ids,
            })

            if (error) {
                console.error("Error fetching tenant usage list:", error)
                return NextResponse.json(
                    { error: "Failed to fetch tenant usage list" },
                    { status: 500 }
                )
            }

            if (data && typeof data === "object" && "error" in data) {
                return NextResponse.json(
                    { error: (data as { error: string }).error },
                    { status: 403 }
                )
            }

            return NextResponse.json(data || { total: 0, tenants: [], limit, offset })
        } catch (error) {
            console.error("Tenant usage GET error:", error)
            return NextResponse.json(
                { error: "Internal server error" },
                { status: 500 }
            )
        }
    }
)
