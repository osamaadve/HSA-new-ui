import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseRouteHandlerClient } from '@/lib/supabase'

/**
 * POST /api/analytics/export
 * Generates and returns analytics data in specified format (CSV/JSON)
 * 
 * Request Body:
 * - report_type: 'tickets' | 'agents' | 'sla' | 'satisfaction'
 * - format: 'csv' | 'json'
 * - start_date (optional): ISO date string
 * - end_date (optional): ISO date string
 * - tenant_id (optional): Tenant UUID
 */
export async function POST(request: NextRequest) {
    try {
        // Create Supabase client
        const supabase = createSupabaseRouteHandlerClient()

        // Check authentication
        const { data: { session }, error: authError } = await supabase.auth.getSession()

        if (authError || !session) {
            return NextResponse.json(
                { error: 'Unauthorized' },
                { status: 401 }
            )
        }

        // Get user info
        const user = session.user
        const userRole = user.app_metadata?.tenant_role || user.user_metadata?.role
        const userTenantId = user.app_metadata?.tenant_id || user.user_metadata?.tenant_id

        // Only system_admin and support_manager can export analytics
        if (!['system_admin', 'support_manager'].includes(userRole)) {
            return NextResponse.json(
                { error: 'Forbidden: Insufficient permissions' },
                { status: 403 }
            )
        }

        // Parse request body
        const body = await request.json()
        const {
            report_type,
            format = 'json',
            start_date = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString(),
            end_date = new Date().toISOString(),
            tenant_id = userTenantId
        } = body

        // Validate required parameters
        if (!report_type) {
            return NextResponse.json(
                { error: 'report_type is required' },
                { status: 400 }
            )
        }

        const validReportTypes = ['tickets', 'agents', 'sla', 'satisfaction', 'category_matrix']
        if (!validReportTypes.includes(report_type)) {
            return NextResponse.json(
                { error: `Invalid report_type. Must be one of: ${validReportTypes.join(', ')}` },
                { status: 400 }
            )
        }

        const validFormats = ['csv', 'json']
        if (!validFormats.includes(format)) {
            return NextResponse.json(
                { error: `Invalid format. Must be one of: ${validFormats.join(', ')}` },
                { status: 400 }
            )
        }

        if (!tenant_id) {
            return NextResponse.json(
                { error: 'Tenant ID is required' },
                { status: 400 }
            )
        }

        // Fetch data based on report type
        let data: unknown
        let error: { message: string } | null = null

        switch (report_type) {
            case 'tickets':
                ({ data, error } = await supabase.rpc('get_ticket_analytics', {
                    p_tenant_id: tenant_id,
                    p_start_date: start_date,
                    p_end_date: end_date
                }))
                break

            case 'agents':
                ({ data, error } = await supabase.rpc('get_agent_performance_report', {
                    p_tenant_id: tenant_id,
                    p_start_date: start_date,
                    p_end_date: end_date
                }))
                break

            case 'sla':
                ({ data, error } = await supabase.rpc('get_sla_compliance_report', {
                    p_tenant_id: tenant_id,
                    p_start_date: start_date,
                    p_end_date: end_date
                }))
                break

            case 'satisfaction':
                ({ data, error } = await supabase.rpc('get_customer_satisfaction_metrics', {
                    p_tenant_id: tenant_id,
                    p_start_date: start_date,
                    p_end_date: end_date
                }))
                break

            case 'category_matrix':
                ({ data, error } = await supabase.rpc('get_category_priority_matrix', {
                    p_tenant_id: tenant_id,
                    p_days_back: Math.ceil((new Date(end_date).getTime() - new Date(start_date).getTime()) / (1000 * 60 * 60 * 24))
                }))
                break
        }

        if (error) {
            console.error('Database error:', error)
            return NextResponse.json(
                { error: 'Failed to generate report', details: error.message },
                { status: 500 }
            )
        }

        // Return based on format
        if (format === 'csv') {
            const csv = convertToCSV(data, report_type)
            return new NextResponse(csv, {
                headers: {
                    'Content-Type': 'text/csv',
                    'Content-Disposition': `attachment; filename="${report_type}_report_${new Date().toISOString().split('T')[0]}.csv"`
                }
            })
        }

        return NextResponse.json({
            success: true,
            data,
            meta: {
                report_type,
                format,
                start_date,
                end_date,
                tenant_id,
                generated_at: new Date().toISOString()
            }
        })

    } catch (error) {
        console.error('Unexpected error in /api/analytics/export:', error)
        return NextResponse.json(
            { error: 'Internal server error' },
            { status: 500 }
        )
    }
}

/**
 * Convert data to CSV format
 */
function convertToCSV(data: unknown, reportType: string): string {
    if (!data) return ''

    // Handle different report types
    if (reportType === 'agents' && Array.isArray(data)) {
        // Agent performance report
        const headers = [
            'Agent Name',
            'Email',
            'Tickets Handled',
            'Tickets Resolved',
            'Tickets Active',
            'Avg Response (min)',
            'Avg Resolution (hrs)',
            'SLA Compliance %',
            'Current Workload'
        ]

        const rows = (data as Array<Record<string, unknown>>).map((agent) => [
            agent.agent_name || '',
            agent.email || '',
            agent.tickets_handled || 0,
            agent.tickets_resolved || 0,
            agent.tickets_active || 0,
            agent.avg_response_minutes || 0,
            agent.avg_resolution_hours || 0,
            agent.sla_compliance_percentage || 0,
            agent.current_workload || 0
        ])

        return [headers.join(','), ...rows.map(row => row.join(','))].join('\n')
    }

    if (reportType === 'category_matrix' && Array.isArray(data)) {
        // Category-priority matrix
        const headers = ['Category', 'Priority', 'Count']
        const rows = (data as Array<Record<string, unknown>>).map((item) => [
            item.category || '',
            item.priority || '',
            item.count || 0
        ])
        return [headers.join(','), ...rows.map(row => row.join(','))].join('\n')
    }

    // For object data (tickets, sla, satisfaction), flatten to key-value pairs
    if (typeof data === 'object' && !Array.isArray(data) && data !== null) {
        const rows: string[] = ['Metric,Value']
        flattenObject(data as Record<string, unknown>, '', rows)
        return rows.join('\n')
    }

    return JSON.stringify(data)
}

/**
 * Flatten nested object for CSV export
 */
function flattenObject(obj: Record<string, unknown>, prefix: string, rows: string[]): void {
    for (const [key, value] of Object.entries(obj)) {
        const fullKey = prefix ? `${prefix}.${key}` : key

        if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
            flattenObject(value as Record<string, unknown>, fullKey, rows)
        } else {
            const stringValue = typeof value === 'object' ? JSON.stringify(value) : String(value)
            rows.push(`"${fullKey}","${stringValue.replace(/"/g, '""')}"`)
        }
    }
}
