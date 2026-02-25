import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseServerClient, createSupabaseAdminClient } from '@/lib/supabase'

/**
 * GET /api/admin/users/details
 * Fetch all users with enhanced details including:
 * - User basic information
 * - Team relationships
 * - Activity metrics (tickets created/assigned/resolved)
 * - Notification preferences
 * 
 * Query Params:
 * - tenantId (optional): Filter by specific tenant (System Admin only)
 */
export async function GET(request: NextRequest) {
    try {
        const supabase = await createSupabaseServerClient()

        // Verify authentication
        const { data: { user }, error: authError } = await supabase.auth.getUser()

        if (authError || !user) {
            return NextResponse.json(
                { error: 'Unauthorized' },
                { status: 401 }
            )
        }

        // Handle Tenant Filter (System Admin only)
        const { searchParams } = new URL(request.url)
        const tenantId = searchParams.get('tenantId')
        let targetSchema = null

        if (tenantId) {
            // resolve tenantId to schema_name using admin client
            const adminClient = createSupabaseAdminClient()
            const { data: tenant, error: tenantError } = await adminClient
                .from('tenants')
                .select('schema_name')
                .eq('id', tenantId)
                .single()

            if (tenantError) {
                console.error('Error resolving tenant:', tenantError)
                // Continue without target schema (will use default) or error? 
                // Better to clear it so it doesn't fail RPC if we pass random string
            } else if (tenant) {
                targetSchema = tenant.schema_name
            }
        }

        // Call the RPC function to get users with details
        // Note: public.get_users_with_details accepts optional p_target_schema
        const { data, error } = await supabase
            .rpc('get_users_with_details', { p_target_schema: targetSchema })

        if (error) {
            console.error('Failed to fetch users with details:', error)

            // Handle permission denied error
            if (error.message.includes('Permission denied')) {
                return NextResponse.json(
                    { error: 'Insufficient permissions. Only admins and managers can view user details.' },
                    { status: 403 }
                )
            }

            return NextResponse.json(
                { error: 'Failed to retrieve user details', details: error.message },
                { status: 500 }
            )
        }

        // Calculate summary statistics
        const totalCount = data?.length || 0
        const activeCount = data?.filter((u: { is_active: boolean }) => u.is_active).length || 0
        const inactiveCount = totalCount - activeCount

        // Group by role for additional stats
        const roleDistribution = data?.reduce((acc: Record<string, number>, user: { role: string }) => {
            acc[user.role] = (acc[user.role] || 0) + 1
            return acc
        }, {})

        return NextResponse.json({
            data: data || [],
            metadata: {
                totalCount,
                activeCount,
                inactiveCount,
                roleDistribution: roleDistribution || {}
            }
        })

    } catch (error) {
        console.error('User details API error:', error)
        return NextResponse.json(
            { error: 'Internal server error' },
            { status: 500 }
        )
    }
}
