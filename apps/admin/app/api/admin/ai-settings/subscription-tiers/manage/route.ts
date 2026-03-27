import { NextRequest, NextResponse } from "next/server"
import { createSupabaseAdminClient } from "@/lib/supabase"
import { withPermissionCheck } from "@/lib/auth/api-permission-guard"

// GET: List all tier metadata (for dropdowns, management UI)
export const GET = withPermissionCheck(
    'ai_settings.view',
    async (req, { admin }) => {
        try {
            const supabase = createSupabaseAdminClient()

            // Get admin's assigned tenant IDs for scoping
            const tenantIds = admin.assigned_tenant_ids

            const { data, error } = await supabase.rpc("get_subscription_tier_list", {
                p_tenant_ids: tenantIds
            })

            if (error) {
                console.error("Error fetching subscription tier list:", error)
                return NextResponse.json(
                    { error: "Failed to fetch subscription tier list" },
                    { status: 500 }
                )
            }

            return NextResponse.json({ tiers: data || [] })
        } catch (error) {
            console.error("Subscription tier list GET error:", error)
            return NextResponse.json(
                { error: "Internal server error" },
                { status: 500 }
            )
        }
    }
)

// POST: Create a new tier (clones AI limits from existing tier)
export const POST = withPermissionCheck(
    'ai_settings.edit_tiers',
    async (request: NextRequest) => {
        try {
            const body = await request.json()
            const supabase = createSupabaseAdminClient()

            if (!body.tier || !body.displayName || !body.displayNameAr) {
                return NextResponse.json(
                    { error: "tier, displayName, and displayNameAr are required" },
                    { status: 400 }
                )
            }

            // Validate tier key format
            if (!/^[a-z][a-z0-9_]*$/.test(body.tier)) {
                return NextResponse.json(
                    { error: "Tier key must be lowercase alphanumeric with underscores, starting with a letter" },
                    { status: 400 }
                )
            }

            const { data, error } = await supabase.rpc("create_subscription_tier", {
                p_tier: body.tier,
                p_display_name: body.displayName,
                p_display_name_ar: body.displayNameAr,
                p_clone_from: body.cloneFrom || "basic",
                p_description: body.description || null,
                p_description_ar: body.descriptionAr || null,
                p_icon: body.icon || "star",
                p_color: body.color || "blue",
                p_sort_order: body.sortOrder || null,
                p_is_default: body.isDefault || false,
            })

            if (error) {
                console.error("Error creating subscription tier:", error)
                return NextResponse.json(
                    { error: "Failed to create subscription tier" },
                    { status: 500 }
                )
            }

            if (!data?.success) {
                return NextResponse.json(
                    { error: data?.error || "Failed to create tier" },
                    { status: 400 }
                )
            }

            return NextResponse.json(data)
        } catch (error) {
            console.error("Subscription tier POST error:", error)
            return NextResponse.json(
                { error: "Internal server error" },
                { status: 500 }
            )
        }
    }
)

// PUT: Update tier metadata (display name, icon, color, sort_order)
export const PUT = withPermissionCheck(
    'ai_settings.edit_tiers',
    async (request: NextRequest) => {
        try {
            const body = await request.json()
            const supabase = createSupabaseAdminClient()

            if (!body.tier) {
                return NextResponse.json(
                    { error: "tier is required" },
                    { status: 400 }
                )
            }

            const { data, error } = await supabase.rpc("update_subscription_tier_metadata", {
                p_tier: body.tier,
                p_settings: body,
            })

            if (error) {
                console.error("Error updating subscription tier metadata:", error)
                return NextResponse.json(
                    { error: "Failed to update subscription tier metadata" },
                    { status: 500 }
                )
            }

            if (!data?.success) {
                return NextResponse.json(
                    { error: data?.error || "Failed to update tier" },
                    { status: 400 }
                )
            }

            return NextResponse.json(data)
        } catch (error) {
            console.error("Subscription tier PUT error:", error)
            return NextResponse.json(
                { error: "Internal server error" },
                { status: 500 }
            )
        }
    }
)

// DELETE: Delete a tier (with optional tenant migration)
export const DELETE = withPermissionCheck(
    'ai_settings.edit_tiers',
    async (request: NextRequest) => {
        try {
            const body = await request.json()
            const supabase = createSupabaseAdminClient()

            if (!body.tier) {
                return NextResponse.json(
                    { error: "tier is required" },
                    { status: 400 }
                )
            }

            const { data, error } = await supabase.rpc("delete_subscription_tier", {
                p_tier: body.tier,
                p_migrate_to: body.migrateTo || null,
            })

            if (error) {
                console.error("Error deleting subscription tier:", error)
                return NextResponse.json(
                    { error: "Failed to delete subscription tier" },
                    { status: 500 }
                )
            }

            if (!data?.success) {
                return NextResponse.json(
                    { error: data?.error || "Failed to delete tier", tenantCount: data?.tenantCount },
                    { status: 400 }
                )
            }

            return NextResponse.json(data)
        } catch (error) {
            console.error("Subscription tier DELETE error:", error)
            return NextResponse.json(
                { error: "Internal server error" },
                { status: 500 }
            )
        }
    }
)
