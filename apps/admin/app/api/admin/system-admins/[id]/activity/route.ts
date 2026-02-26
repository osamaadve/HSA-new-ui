// =====================================================
// SYSTEM ADMIN ACTIVITY LOG API (Individual)
// =====================================================
// Endpoints for viewing individual admin activity
// Protected: Requires super_admin role
// =====================================================

import { NextResponse } from 'next/server'
import { createSupabaseAdminClient } from '@/lib/supabase'
import { withSuperAdminContext } from '@/lib/api/with-schema-context'
import { errorResponse } from '@/lib/security/api-helpers'

/**
 * GET /api/admin/system-admins/[id]/activity
 * Get activity log for a specific admin
 */
export const GET = withSuperAdminContext(async (request, context, params) => {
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

    // Get query parameters
    const { searchParams } = new URL(request.url)
    const action = searchParams.get('action') || undefined
    const fromDate = searchParams.get('from_date') || undefined
    const toDate = searchParams.get('to_date') || undefined
    const limit = parseInt(searchParams.get('limit') || '50', 10)
    const offset = parseInt(searchParams.get('offset') || '0', 10)

    // Verify admin exists
    const { data: adminExists, error: adminError } = await supabase
      .from('system_admins')
      .select('id')
      .eq('id', adminId)
      .is('deleted_at', null)
      .single()

    if (adminError || !adminExists) {
      return NextResponse.json(
        { error: 'System admin not found' },
        { status: 404 }
      )
    }

    // Get activity log
    const { data: activities, error } = await supabase
      .rpc('get_admin_activity_log', {
        admin_id_param: adminId,
        action_filter: action || null,
        from_date_param: fromDate || null,
        to_date_param: toDate || null,
        limit_param: limit,
        offset_param: offset
      })
      .returns<Array<{
        id: string
        admin_id: string
        admin_name: string
        admin_email: string
        action: string
        resource_type: string | null
        resource_id: string | null
        details: Record<string, unknown>
        ip_address: string | null
        success: boolean
        error_message: string | null
        created_at: string
      }>>()

    if (error) {
      console.error('Error fetching admin activity:', error)
      return errorResponse(error, 500)
    }

    // Get total count for pagination
    const { data: totalCount, error: countError } = await supabase
      .rpc('get_admin_activity_count', {
        admin_id_param: adminId,
        action_filter: action || null,
        from_date_param: fromDate || null,
        to_date_param: toDate || null
      })

    if (countError) {
      console.error('Error fetching activity count:', countError)
    }

    return NextResponse.json({
      success: true,
      data: activities || [],
      pagination: {
        total: totalCount || 0,
        limit,
        offset,
        hasMore: (offset + limit) < (totalCount || 0)
      }
    })

  } catch (error) {
    console.error('Get admin activity error:', error)
    return errorResponse(error, 500)
  }
})
