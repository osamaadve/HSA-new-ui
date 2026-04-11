import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseAdminClient } from '@/lib/supabase'
import { withPermissionCheck, assertTenantAccess } from '@/lib/auth/api-permission-guard'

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
 * 
 * Requires: global_users.view permission
 */
export const GET = withPermissionCheck(
    'global_users.view',
    async (request: NextRequest, { admin, supabase }) => {
        try {
            // Handle Tenant Filter (System Admin only)
            const { searchParams } = new URL(request.url)
            const tenantId = searchParams.get('tenantId')
            let targetSchema = null

            if (tenantId) {
                // Tenant scoping: verify admin has access to this tenant
                const accessDenied = assertTenantAccess(admin, tenantId)
                if (accessDenied) return accessDenied

                // resolve tenantId to schema_name using admin client
                const adminClient = createSupabaseAdminClient()
                const { data: tenant, error: tenantError } = await adminClient
                    .from('tenants')
                    .select('schema_name')
                    .eq('id', tenantId)
                    .single()

                if (tenantError) {
                    console.error('Error resolving tenant:', tenantError)
                } else if (tenant) {
                    targetSchema = tenant.schema_name
                }
            }

            // Call the RPC function to get users with details
            const { data, error } = await supabase
                .rpc('get_users_with_details', { p_target_schema: targetSchema })

            if (error) {
                console.error('Failed to fetch users with details:', error)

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
    },
    { logAccess: true }
)
