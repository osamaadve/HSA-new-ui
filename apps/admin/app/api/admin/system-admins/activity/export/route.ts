// =====================================================
// SYSTEM ADMIN ACTIVITY LOG EXPORT API
// =====================================================
// Endpoint for exporting activity logs as CSV/JSON
// Protected: Requires super_admin role
// =====================================================

import { NextResponse } from 'next/server'
import { createSupabaseAdminClient } from '@/lib/supabase'
import { withSuperAdminContext } from '@/lib/api/with-schema-context'
import { errorResponse } from '@/lib/security/api-helpers'

/**
 * GET /api/admin/system-admins/activity/export
 * Export activity logs as CSV or JSON
 */
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export const GET = withSuperAdminContext(async (request, _context) => {
  try {
    const supabase = createSupabaseAdminClient()

    // Get query parameters
    const { searchParams } = new URL(request.url)
    const adminId = searchParams.get('admin_id') || undefined
    const action = searchParams.get('action') || undefined
    const fromDate = searchParams.get('from_date') || undefined
    const toDate = searchParams.get('to_date') || undefined
    const format = searchParams.get('format') || 'json' // json or csv
    const limit = Math.min(parseInt(searchParams.get('limit') || '1000', 10), 5000)

    // Get activity log
    const { data: activities, error } = await supabase
      .rpc('get_admin_activity_log', {
        admin_id_param: adminId || null,
        action_filter: action || null,
        from_date_param: fromDate || null,
        to_date_param: toDate || null,
        limit_param: limit,
        offset_param: 0
      })

    if (error) {
      console.error('Error fetching activity log for export:', error)
      return errorResponse(error, 500)
    }

    if (format === 'csv') {
      // Convert to CSV
      const headers = [
        'ID',
        'Admin ID',
        'Admin Name',
        'Admin Email',
        'Action',
        'Resource Type',
        'Resource ID',
        'Success',
        'Error Message',
        'Created At'
      ]

      const rows = (activities || []).map((activity: {
        id: string
        admin_id: string
        admin_name: string
        admin_email: string
        action: string
        resource_type: string | null
        resource_id: string | null
        success: boolean
        error_message: string | null
        created_at: string
      }) => [
        activity.id,
        activity.admin_id,
        activity.admin_name || '',
        activity.admin_email || '',
        activity.action,
        activity.resource_type || '',
        activity.resource_id || '',
        activity.success ? 'Yes' : 'No',
        activity.error_message || '',
        activity.created_at
      ])

      const csvContent = [
        headers.join(','),
        ...rows.map((row: string[]) => row.map((cell: string) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
      ].join('\n')

      return new NextResponse(csvContent, {
        headers: {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': `attachment; filename="activity_log_${new Date().toISOString().split('T')[0]}.csv"`
        }
      })
    }

    // Return JSON
    return new NextResponse(JSON.stringify(activities || [], null, 2), {
      headers: {
        'Content-Type': 'application/json',
        'Content-Disposition': `attachment; filename="activity_log_${new Date().toISOString().split('T')[0]}.json"`
      }
    })

  } catch (error) {
    console.error('Export activity log error:', error)
    return errorResponse(error, 500)
  }
})
