import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseAdminClient } from '@/lib/supabase'
import { withSystemAdminContext } from '@/lib/api/with-schema-context'

export const dynamic = 'force-dynamic'
export const revalidate = 0

// =====================================================
// Audit Logs API
// =====================================================
// GET /api/admin/audit-logs — paginated, filtered audit log viewer
// Only accessible to system_admin
// Queries audit_logs table directly (no migration required)
// =====================================================

// Category → action prefix map (used for ILIKE filtering — ILIKE is case-insensitive)
// Includes both TypeScript AuditAction values AND SQL stored-procedure action values
const CATEGORY_PREFIXES: Record<string, string> = {
  auth: 'LOGIN_,LOGOUT_,ACCOUNT_,OTP_,PASSWORD_,TENANT_LOGIN,TENANT_USER_,EMAIL_,SYSTEM_ADMIN_LOG,USER_LOG',
  tickets: 'ADMIN_TICKET_,AGENT_TICKET_,AGENT_MESSAGE_,CUSTOMER_TICKET_,CUSTOMER_MESSAGE_,MANAGER_TICKET_,MANAGER_SLA_,CREATE_TICKET,UPDATE_TICKET,FORCE_REASSIGN',
  users: 'ADMIN_USER_,ADMIN_PASSWORD_,MANAGER_CUSTOMER_,CUSTOMER_PROFILE_,CUSTOMER_AVATAR_,CUSTOMER_FAVORITE_,admin_create_tenant_user,admin_update_tenant_user,admin_soft_delete_tenant_user',
  team: 'MANAGER_TEAM_,MANAGER_ESCALATION_,AGENT_TICKET_TRANSFER,CREATE_TEAM,UPDATE_TEAM,ADD_TEAM,REMOVE_TEAM,admin_hard_delete_tenant_team,admin_soft_delete_tenant_team,admin_create_tenant_team,admin_update_tenant_team',
  settings: 'ADMIN_AI_,ADMIN_BRANDING_,ADMIN_PERMISSION_,ADMIN_ROLE_,MANAGER_CATEGORY_,MANAGER_PRIORITY_,admin_create_tenant_category,admin_update_tenant_category,admin_delete_tenant_category,admin_create_tenant_priority,admin_update_tenant_priority,admin_delete_tenant_priority',
  communications: 'MANAGER_BROADCAST_,MANAGER_TEMPLATE_,MANAGER_WHATSAPP_,AGENT_WHATSAPP_',
  content: 'MANAGER_KNOWLEDGE_,MANAGER_MEDIA_,MANAGER_SERVICE_,MANAGER_COMPANY_,MANAGER_CONTACT_,ATTACHMENT_',
  system: 'ADMIN_TENANT_,ADMIN_SYSADMIN_,ADMIN_GLOBAL_,ADMIN_TEMPLATE_,tenant_update,tenant_creat,tenant_delet,tenant_owner,SYSTEM_ADMIN_CREAT,SYSTEM_ADMIN_REVOK,SYSTEM_ADMIN_UPDAT,CREATE_GLOBAL,UPDATE_GLOBAL,DELETE_GLOBAL',
  access: 'ACCESS_DENIED,UNAUTHORIZED_ACCESS_ATTEMPT,PRIVILEGE_ESCALATION_ATTEMPT,UNAUTHORIZED_OPERATION,AGENT_INVALID',
}

// ─────────────────────────────────────────────────────────────────────────────
// GET /api/admin/audit-logs
// ─────────────────────────────────────────────────────────────────────────────
export const GET = withSystemAdminContext(async (request: NextRequest) => {
  try {
    const supabase = createSupabaseAdminClient()
    const { searchParams } = new URL(request.url)

    const page = Math.max(1, parseInt(searchParams.get('page') || '1'))
    const limit = Math.min(200, Math.max(1, parseInt(searchParams.get('limit') || '50')))
    const search = searchParams.get('search') || null
    const role = searchParams.get('role') || null
    const action = searchParams.get('action') || null
    const category = searchParams.get('category') || null
    const tableName = searchParams.get('table_name') || null
    const tenantId = searchParams.get('tenant_id') || null
    const userId = searchParams.get('user_id') || null
    const status = searchParams.get('status') || null
    const dateFrom = searchParams.get('date_from') || null
    const dateTo = searchParams.get('date_to') || null

    const from = (page - 1) * limit
    const to = from + limit - 1

    // ── Build query ──────────────────────────────────────────────────────────
    let query = supabase
      .from('audit_logs')
      .select('*', { count: 'exact' })
      .order('created_at', { ascending: false })
      .range(from, to)

    if (tenantId) query = query.eq('tenant_id', tenantId)
    if (userId) query = query.eq('user_id', userId)
    if (tableName) query = query.eq('table_name', tableName)

    if (dateFrom) query = query.gte('created_at', new Date(dateFrom).toISOString())
    if (dateTo) query = query.lte('created_at', new Date(dateTo + 'T23:59:59Z').toISOString())

    // Action filter — explicit action takes priority over category
    if (action) {
      query = query.ilike('action', `${action}%`)
    } else if (category) {
      if (category === 'failed') {
        // handled below via status filter
      } else {
        const prefixList = CATEGORY_PREFIXES[category]?.split(',') || []
        if (prefixList.length === 1) {
          query = query.ilike('action', `${prefixList[0]}%`)
        } else if (prefixList.length > 1) {
          query = query.or(prefixList.map(p => `action.ilike.${p}%`).join(','))
        }
      }
    }

    // Status filter — stored inside changes->>'status'
    // SQL-written records omit 'status' in changes → treat them as implicit success
    const effectiveStatus = (category === 'failed') ? 'failed' : status
    if (effectiveStatus === 'failed') {
      query = query.filter('changes->>status', 'eq', 'failed')
    } else if (effectiveStatus === 'success') {
      query = query.or('changes->>status.eq.success,changes->>status.is.null')
    }

    // Role filter — stored inside changes->>'role'
    // SQL-written records omit role, so also match by action prefix when role is NULL
    if (role) {
      const ROLE_ACTION_PREFIXES: Record<string, string> = {
        system_admin: 'admin_%,ADMIN_%,SYSTEM_ADMIN_%,tenant_%,TENANT_%,CREATE_GLOBAL%,UPDATE_GLOBAL%,DELETE_GLOBAL%,CREATE_TICKET%,UPDATE_TICKET%,FORCE_REASSIGN%',
        support_manager: 'MANAGER_%',
        support_agent: 'AGENT_%',
        customer: 'CUSTOMER_%',
      }
      const actionPrefixes = ROLE_ACTION_PREFIXES[role]
      if (actionPrefixes) {
        const orParts = [`changes->>role.eq.${role}`]
        actionPrefixes.split(',').forEach(p => {
          orParts.push(`and(changes->>role.is.null,action.ilike.${p})`)
        })
        query = query.or(orParts.join(','))
      } else {
        query = query.filter('changes->>role', 'eq', role)
      }
    }

    // Free-text search across action + table_name
    if (search) {
      query = query.or(`action.ilike.%${search}%,table_name.ilike.%${search}%`)
    }

    const { data: rows, error, count } = await query

    if (error) {
      console.error('audit-logs query error:', error)
      return NextResponse.json(
        { error: 'Failed to fetch audit logs', details: error.message },
        { status: 500 }
      )
    }

    const total = count ?? 0
    const totalPages = Math.ceil(total / limit)

    return NextResponse.json({
      data: rows || [],
      meta: { total, page, limit, totalPages },
    })

  } catch (err) {
    console.error('audit-logs API error:', err)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
})

// ─────────────────────────────────────────────────────────────────────────────
// POST /api/admin/audit-logs — stats for the last 24 h
// ─────────────────────────────────────────────────────────────────────────────
export const POST = withSystemAdminContext(async (request: NextRequest) => {
  try {
    const supabase = createSupabaseAdminClient()
    const body = await request.json().catch(() => ({}))
    const tenantId = body.tenant_id || null
    const since24h = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString()
    const todayStart = new Date(new Date().setHours(0, 0, 0, 0)).toISOString()

    // Base filter helper
    const base = () => {
      let q = supabase.from('audit_logs').select('*', { count: 'exact', head: true })
      if (tenantId) q = q.eq('tenant_id', tenantId)
      return q
    }

    const [totalToday, failed24h, critical24h] = await Promise.all([
      base().gte('created_at', todayStart),
      base().gte('created_at', since24h).filter('changes->>status', 'eq', 'failed'),
      base().gte('created_at', since24h).or(
        'action.ilike.ADMIN_USER_DEACTIVATE%,action.ilike.ADMIN_TENANT_%,action.ilike.ACCESS_DENIED%,action.ilike.UNAUTHORIZED%,action.ilike.PRIVILEGE_ESCALATION%'
      ),
    ])

    // unique users: need actual rows — use a small distinct query
    let uniqueUsersQuery = supabase
      .from('audit_logs')
      .select('user_id')
      .gte('created_at', since24h)
      .not('user_id', 'is', null)
    if (tenantId) uniqueUsersQuery = uniqueUsersQuery.eq('tenant_id', tenantId)
    const { data: userRows } = await uniqueUsersQuery
    const uniqueUsers = new Set((userRows || []).map(r => r.user_id)).size

    return NextResponse.json({
      data: {
        total_today: totalToday.count ?? 0,
        failed_last_24h: failed24h.count ?? 0,
        unique_users: uniqueUsers,
        critical_actions: critical24h.count ?? 0,
      },
    })

  } catch (err) {
    console.error('audit-logs stats error:', err)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
})
