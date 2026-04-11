// =====================================================
// SYSTEM ADMIN PERMISSION SUMMARY API
// =====================================================
// Endpoint for getting detailed permission summary
// Protected: Requires super_admin role
// =====================================================

import { NextResponse } from 'next/server'
import { createSupabaseAdminClient } from '@/lib/supabase'
import { withSuperAdminContext } from '@/lib/api/with-schema-context'
import { errorResponse } from '@/lib/security/api-helpers'

/**
 * GET /api/admin/system-admins/[id]/permissions/summary
 * Get detailed permission summary including role-based and custom permissions
 */
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export const GET = withSuperAdminContext(async (request, _context, params) => {
  try {
    const supabase = createSupabaseAdminClient()
    const routeParams = params as { params?: { id?: string }; id?: string }
    const adminId = routeParams?.params?.id || routeParams?.id

    if (!adminId) {
      return NextResponse.json(
        { error: 'Admin ID is required' },
        { status: 400 }
      )
    }

    // Get permission summary using the RPC function
    const { data: summary, error } = await supabase
      .rpc('get_permission_summary', {
        admin_id_param: adminId
      })
      .single()

    if (error) {
      console.error('Error fetching permission summary:', error)
      return errorResponse(error, 500)
    }

    if (!summary) {
      return NextResponse.json(
        { error: 'Admin not found' },
        { status: 404 }
      )
    }

    return NextResponse.json({
      success: true,
      data: summary
    })

  } catch (error) {
    console.error('Get permission summary error:', error)
    return errorResponse(error, 500)
  }
})
