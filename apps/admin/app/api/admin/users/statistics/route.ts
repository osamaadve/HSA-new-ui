// =====================================================
// HSA USER STATISTICS API
// =====================================================
// API route for user management statistics and metrics
// =====================================================

import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseAdminClient } from '@/lib/supabase'
import { withManagerContext } from '@/lib/api/with-schema-context'

/**
 * GET /api/admin/users/statistics
 * Get comprehensive user statistics for tenant (managers and above)
 */
export const GET = withManagerContext(async (request, context) => {
  try {
    // Manager context automatically validated
    
    const { searchParams } = new URL(request.url)
    const tenantId = searchParams.get('tenantId') || context.tenantId

    // System admins can view statistics across tenants
    if (context.userRole !== 'system_admin' && tenantId !== context.tenantId) {
      return NextResponse.json(
        { error: 'Cannot view statistics for other tenants' },
        { status: 403 }
      )
    }

    const supabase = createSupabaseAdminClient()
    
    const { data: stats, error } = await supabase.rpc('get_tenant_user_statistics', {
      tenant_id_param: tenantId,
      requesting_user_id: context.userId
    })

    if (error) {
      console.error('Failed to get user statistics:', error)
      return NextResponse.json(
        { error: 'Failed to retrieve statistics', details: error.message },
        { status: 500 }
      )
    }

    const result = stats[0]
    
    return NextResponse.json({
      success: true,
      data: {
        totalUsers: parseInt(result.total_users),
        activeUsers: parseInt(result.active_users),
        inactiveUsers: parseInt(result.inactive_users),
        usersByRole: result.users_by_role || {},
        recentRegistrations: parseInt(result.recent_registrations),
        pendingInvitations: parseInt(result.pending_invitations),
        tenantId: tenantId,
        generatedAt: new Date().toISOString()
      }
    })

  } catch (error) {
    console.error('User statistics error:', error)
    return NextResponse.json(
      { error: 'Failed to retrieve user statistics' },
      { status: 500 }
    )
  }
})
