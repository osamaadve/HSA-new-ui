// =====================================================
// SYSTEM ROLES API
// =====================================================
// Endpoint for retrieving system roles
// Protected: Requires authenticated admin
// =====================================================

import { NextResponse } from 'next/server'
import { createSupabaseAdminClient } from '@/lib/supabase'
import { withSuperAdminContext } from '@/lib/api/with-schema-context'
import { errorResponse } from '@/lib/security/api-helpers'

/**
 * GET /api/admin/roles
 * Get all system roles
 */
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export const GET = withSuperAdminContext(async (request, _context) => {
  try {
    const supabase = createSupabaseAdminClient()

    // Get query parameters
    const { searchParams } = new URL(request.url)
    const includeInactive = searchParams.get('include_inactive') === 'true'

    // Get system roles using the RPC function
    const { data: roles, error } = await supabase
      .rpc('get_system_roles', {
        include_inactive: includeInactive
      })

    if (error) {
      console.error('Error fetching system roles:', error)
      return errorResponse(error, 500)
    }

    return NextResponse.json({
      success: true,
      data: roles || []
    })

  } catch (error) {
    console.error('Get system roles error:', error)
    return errorResponse(error, 500)
  }
})
