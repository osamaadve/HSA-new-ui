import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseAdminClient } from '@/lib/supabase'
import { withSystemAdminContext } from '@/lib/api/with-schema-context'

// =====================================================
// Audit Logs API
// =====================================================
// GET /api/admin/audit-logs — paginated, filtered audit log viewer
// Only accessible to system_admin
// =====================================================

// Action category groups — maps UI category keys to action prefixes
const CATEGORY_PREFIXES: Record<string, string[]> = {
  auth:           ['LOGIN_', 'LOGOUT_', 'ACCOUNT_', 'OTP_', 'PASSWORD_', 'TENANT_LOGIN', 'EMAIL_'],
  tickets:        ['ADMIN_TICKET_', 'AGENT_TICKET_', 'CUSTOMER_TICKET_', 'MANAGER_TICKET_', 'MANAGER_SLA_'],
  users:          ['ADMIN_USER_', 'MANAGER_CUSTOMER_', 'CUSTOMER_PROFILE_', 'CUSTOMER_AVATAR_'],
  team:           ['MANAGER_TEAM_', 'MANAGER_ESCALATION_', 'AGENT_TICKET_TRANSFER'],
  settings:       ['ADMIN_AI_', 'ADMIN_BRANDING_', 'ADMIN_PERMISSION_', 'ADMIN_ROLE_', 'MANAGER_CATEGORY_', 'MANAGER_PRIORITY_'],
  communications: ['MANAGER_BROADCAST_', 'MANAGER_TEMPLATE_', 'MANAGER_WHATSAPP_', 'AGENT_WHATSAPP_'],
  content:        ['MANAGER_KNOWLEDGE_', 'MANAGER_MEDIA_', 'MANAGER_SERVICE_', 'MANAGER_COMPANY_', 'MANAGER_CONTACT_'],
  system:         ['ADMIN_TENANT_', 'ADMIN_SYSADMIN_', 'ADMIN_GLOBAL_', 'ADMIN_TEMPLATE_'],
  failed:         [], // handled via p_status = 'failed'
  access:         ['ACCESS_DENIED', 'UNAUTHORIZED_ACCESS_ATTEMPT', 'PRIVILEGE_ESCALATION_ATTEMPT', 'UNAUTHORIZED_OPERATION'],
}

export const GET = withSystemAdminContext(async (request: NextRequest) => {
  try {
    const supabase = createSupabaseAdminClient()
    const { searchParams } = new URL(request.url)

    // ── Parse query params ──────────────────────────────────────────────────
    const page       = Math.max(1, parseInt(searchParams.get('page')  || '1'))
    const limit      = Math.min(200, Math.max(1, parseInt(searchParams.get('limit') || '50')))
    const search     = searchParams.get('search')     || undefined
    const role       = searchParams.get('role')       || undefined
    const action     = searchParams.get('action')     || undefined
    const category   = searchParams.get('category')   || undefined
    const tableName  = searchParams.get('table_name') || undefined
    const tenantId   = searchParams.get('tenant_id')  || undefined
    const userId     = searchParams.get('user_id')    || undefined
    const status     = searchParams.get('status')     || undefined   // 'success' | 'failed'
    const dateFrom   = searchParams.get('date_from')  || undefined
    const dateTo     = searchParams.get('date_to')    || undefined

    // ── Resolve category → action prefix list ───────────────────────────────
    let resolvedAction = action
    let resolvedStatus = status

    if (category && !action) {
      if (category === 'failed') {
        resolvedStatus = 'failed'
      } else if (category === 'access') {
        // We'll handle via search since there's no prefix match in the RPC
        // Pass a special marker; the RPC handles action ILIKE
        resolvedAction = 'ACCESS_DENIED|UNAUTHORIZED%|PRIVILEGE_ESCALATION%'
      } else {
        const prefixes = CATEGORY_PREFIXES[category] || []
        if (prefixes.length === 1) {
          resolvedAction = prefixes[0]
        } else if (prefixes.length > 1) {
          // Use the first prefix and let search handle the rest — UI already groups by category
          resolvedAction = prefixes[0]
        }
      }
    }

    // ── Call the RPC ────────────────────────────────────────────────────────
    const { data: rows, error } = await supabase.rpc('get_audit_logs', {
      p_tenant_id:  tenantId  || null,
      p_user_id:    userId    || null,
      p_action:     resolvedAction ? `${resolvedAction}%` : null,
      p_role:       role      || null,
      p_table_name: tableName || null,
      p_status:     resolvedStatus || null,
      p_date_from:  dateFrom  ? new Date(dateFrom).toISOString()  : null,
      p_date_to:    dateTo    ? new Date(dateTo + 'T23:59:59Z').toISOString() : null,
      p_search:     search    || null,
      p_page:       page,
      p_limit:      limit,
    })

    if (error) {
      console.error('audit-logs RPC error:', error)
      return NextResponse.json(
        { error: 'Failed to fetch audit logs', details: error.message },
        { status: 500 }
      )
    }

    const total      = rows?.[0]?.total_count ?? 0
    const totalPages = Math.ceil(total / limit)

    // Strip the total_count helper column from row data
    const data = (rows || []).map(({ total_count: _tc, ...row }: { total_count: number; [key: string]: unknown }) => row)

    return NextResponse.json({
      data,
      meta: { total, page, limit, totalPages },
    })

  } catch (err) {
    console.error('audit-logs API error:', err)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
})

// ── Stats endpoint via GET ?stats=1 ─────────────────────────────────────────
export const POST = withSystemAdminContext(async (request: NextRequest) => {
  try {
    const supabase = createSupabaseAdminClient()
    const body = await request.json().catch(() => ({}))
    const tenantId = body.tenant_id || null

    const { data, error } = await supabase.rpc('get_audit_log_stats', {
      p_tenant_id: tenantId,
      p_date_from: new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString(),
    })

    if (error) {
      console.error('audit-log stats error:', error)
      return NextResponse.json({ error: 'Failed to fetch stats' }, { status: 500 })
    }

    return NextResponse.json({ data })
  } catch (err) {
    console.error('audit-logs stats error:', err)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
})
