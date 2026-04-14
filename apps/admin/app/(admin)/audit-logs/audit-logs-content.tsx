'use client'

import { useState, useEffect, useCallback, useRef } from 'react'
import { format } from 'date-fns'
import { ar } from 'date-fns/locale'
import {
  Search, RefreshCw, Filter, X, ChevronLeft, ChevronRight,
  AlertTriangle, Users, Activity, ShieldAlert, Eye, Download,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select'
import {
  Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription,
} from '@/components/ui/sheet'
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '@/components/ui/table-primitives'
import { Skeleton } from '@/components/ui/skeleton'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Separator } from '@/components/ui/separator'

// ─────────────────────────────────────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────────────────────────────────────

interface AuditLogRow {
  id: string
  tenant_id: string | null
  tenant_name: string | null
  user_id: string | null
  user_name: string | null
  user_email: string | null
  action: string
  table_name: string | null
  record_id: string | null
  changes: Record<string, unknown> | null
  ip_address: string | null
  user_agent: string | null
  created_at: string
}

interface AuditStats {
  total_today: number
  failed_last_24h: number
  unique_users: number
  critical_actions: number
}

interface Filters {
  search: string
  role: string
  category: string
  status: string
  date_from: string
  date_to: string
  tenant_id: string
}

// ─────────────────────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────────────────────

function actionCategory(action: string): string {
  // Normalize to uppercase so SQL-written actions (mixed case) match the same patterns
  const a = (action || '').toUpperCase()
  if (/^(LOGIN_|LOGOUT_|ACCOUNT_|OTP_|PASSWORD_|TENANT_LOGIN|TENANT_USER_|EMAIL_|SYSTEM_ADMIN_LOG|USER_LOG)/.test(a)) return 'auth'
  if (/^(ADMIN_TICKET_|AGENT_TICKET_|AGENT_MESSAGE_|CUSTOMER_TICKET_|CUSTOMER_MESSAGE_|MANAGER_TICKET_|MANAGER_SLA_|CREATE_TICKET|UPDATE_TICKET|FORCE_REASSIGN)/.test(a)) return 'tickets'
  if (/^(ADMIN_USER_|ADMIN_PASSWORD_|MANAGER_CUSTOMER_|CUSTOMER_PROFILE_|CUSTOMER_AVATAR_|CUSTOMER_FAVORITE_|ADMIN_CREATE_TENANT_USER|ADMIN_UPDATE_TENANT_USER|ADMIN_SOFT_DELETE_TENANT_USER)/.test(a)) return 'users'
  if (/^(MANAGER_TEAM_|MANAGER_ESCALATION_|AGENT_TICKET_TRANSFER|CREATE_TEAM|UPDATE_TEAM|ADD_TEAM|REMOVE_TEAM|ADMIN_HARD_DELETE_TENANT_TEAM|ADMIN_SOFT_DELETE_TENANT_TEAM|ADMIN_CREATE_TENANT_TEAM|ADMIN_UPDATE_TENANT_TEAM)/.test(a)) return 'team'
  if (/^(ADMIN_AI_|ADMIN_BRANDING_|ADMIN_PERMISSION_|ADMIN_ROLE_|MANAGER_CATEGORY_|MANAGER_PRIORITY_|ADMIN_CREATE_TENANT_CATEGOR|ADMIN_UPDATE_TENANT_CATEGOR|ADMIN_DELETE_TENANT_CATEGOR|ADMIN_CREATE_TENANT_PRIORIT|ADMIN_UPDATE_TENANT_PRIORIT|ADMIN_DELETE_TENANT_PRIORIT)/.test(a)) return 'settings'
  if (/^(MANAGER_BROADCAST_|MANAGER_TEMPLATE_|MANAGER_WHATSAPP_|AGENT_WHATSAPP_)/.test(a)) return 'communications'
  if (/^(MANAGER_KNOWLEDGE_|MANAGER_MEDIA_|MANAGER_SERVICE_|MANAGER_COMPANY_|MANAGER_CONTACT_|ATTACHMENT_)/.test(a)) return 'content'
  if (/^(ADMIN_TENANT_|ADMIN_SYSADMIN_|ADMIN_GLOBAL_|ADMIN_TEMPLATE_|TENANT_UPDATE|TENANT_CREAT|TENANT_DELET|TENANT_OWNER|SYSTEM_ADMIN_CREAT|SYSTEM_ADMIN_REVOK|SYSTEM_ADMIN_UPDAT|CREATE_GLOBAL|UPDATE_GLOBAL|DELETE_GLOBAL)/.test(a)) return 'system'
  if (/^(ACCESS_DENIED|UNAUTHORIZED|PRIVILEGE_ESCALATION|AGENT_INVALID)/.test(a)) return 'access'
  return 'other'
}

const CATEGORY_LABELS: Record<string, { label: string; color: string }> = {
  auth: { label: 'تسجيل الدخول', color: 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300' },
  tickets: { label: 'التذاكر', color: 'bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-300' },
  users: { label: 'المستخدمون', color: 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-300' },
  team: { label: 'الفرق', color: 'bg-cyan-100 text-cyan-700 dark:bg-cyan-900/30 dark:text-cyan-300' },
  settings: { label: 'الإعدادات', color: 'bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-300' },
  communications: { label: 'التواصل', color: 'bg-pink-100 text-pink-700 dark:bg-pink-900/30 dark:text-pink-300' },
  content: { label: 'المحتوى', color: 'bg-teal-100 text-teal-700 dark:bg-teal-900/30 dark:text-teal-300' },
  system: { label: 'النظام', color: 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-300' },
  access: { label: 'رفض الوصول', color: 'bg-red-200 text-red-800 dark:bg-red-900/50 dark:text-red-200' },
  other: { label: 'أخرى', color: 'bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-300' },
}

const ROLE_LABELS: Record<string, { label: string; color: string }> = {
  customer: { label: 'عميل', color: 'bg-sky-100 text-sky-700 dark:bg-sky-900/30 dark:text-sky-300' },
  support_agent: { label: 'موظف دعم', color: 'bg-violet-100 text-violet-700 dark:bg-violet-900/30 dark:text-violet-300' },
  support_manager: { label: 'مدير دعم', color: 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300' },
  system_admin: { label: 'مسؤول نظام', color: 'bg-rose-100 text-rose-700 dark:bg-rose-900/30 dark:text-rose-300' },
  unknown: { label: 'غير محدد', color: 'bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-400' },
}

function roleFromChanges(changes: Record<string, unknown> | null, action?: string): string {
  if (changes?.role) return changes.role as string
  // SQL-written records omit role — infer from action prefix
  if (action) {
    const a = action.toUpperCase()
    if (/^(ADMIN_|SYSTEM_ADMIN_|TENANT_|CREATE_GLOBAL|UPDATE_GLOBAL|DELETE_GLOBAL|CREATE_TICKET|UPDATE_TICKET|FORCE_REASSIGN)/.test(a)) return 'system_admin'
    if (/^MANAGER_/.test(a)) return 'support_manager'
    if (/^AGENT_/.test(a)) return 'support_agent'
    if (/^CUSTOMER_/.test(a)) return 'customer'
  }
  return 'unknown'
}

function statusFromChanges(changes: Record<string, unknown> | null): 'success' | 'failed' {
  return changes?.status === 'failed' ? 'failed' : 'success'
}

function actionLabel(action: string): string {
  return action.replace(/_/g, ' ').toLowerCase()
    .replace(/\b\w/g, c => c.toUpperCase())
}

// ─────────────────────────────────────────────────────────────────────────────
// Stat Card
// ─────────────────────────────────────────────────────────────────────────────

interface StatCardProps {
  title: string
  value: number | string
  icon: React.ReactNode
  colorClass: string
  loading: boolean
}

function StatCard({ title, value, icon, colorClass, loading }: StatCardProps) {
  return (
    <Card className="surface-component border-border/50">
      <CardContent className="p-4 flex items-center gap-4">
        <div className={`p-3 rounded-lg ${colorClass}`}>{icon}</div>
        <div className="flex-1 min-w-0">
          <p className="text-xs text-muted-foreground mb-1">{title}</p>
          {loading
            ? <Skeleton className="h-7 w-16" />
            : <p className="text-2xl font-bold text-foreground">{value.toLocaleString('ar-SA')}</p>
          }
        </div>
      </CardContent>
    </Card>
  )
}

// ─────────────────────────────────────────────────────────────────────────────
// Main Component
// ─────────────────────────────────────────────────────────────────────────────

const PAGE_SIZE = 50

const DEFAULT_FILTERS: Filters = {
  search: '', role: '', category: '', status: '', date_from: '', date_to: '', tenant_id: '',
}

export default function AuditLogsContent() {
  const [logs, setLogs] = useState<AuditLogRow[]>([])
  const [stats, setStats] = useState<AuditStats | null>(null)
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const [statsLoading, setStatsLoading] = useState(true)
  const [filters, setFilters] = useState<Filters>(DEFAULT_FILTERS)
  const [selected, setSelected] = useState<AuditLogRow | null>(null)
  const [showFilters, setShowFilters] = useState(false)
  const debounceRef = useRef<ReturnType<typeof setTimeout>>()

  // ── Fetch stats ─────────────────────────────────────────────────────────────
  const fetchStats = useCallback(async () => {
    setStatsLoading(true)
    try {
      const res = await fetch('/api/admin/audit-logs', { method: 'POST', body: JSON.stringify({}) })
      if (res.ok) {
        const json = await res.json()
        setStats(json.data)
      }
    } finally {
      setStatsLoading(false)
    }
  }, [])

  // ── Fetch log rows ───────────────────────────────────────────────────────────
  const fetchLogs = useCallback(async (f: Filters, p: number) => {
    setLoading(true)
    try {
      const params = new URLSearchParams()
      params.set('page', String(p))
      params.set('limit', String(PAGE_SIZE))
      if (f.search) params.set('search', f.search)
      if (f.role) params.set('role', f.role)
      if (f.category) params.set('category', f.category)
      if (f.status) params.set('status', f.status)
      if (f.date_from) params.set('date_from', f.date_from)
      if (f.date_to) params.set('date_to', f.date_to)
      if (f.tenant_id) params.set('tenant_id', f.tenant_id)

      const res = await fetch(`/api/admin/audit-logs?${params.toString()}`)
      if (res.ok) {
        const json = await res.json()
        setLogs(json.data || [])
        setTotal(json.meta?.total || 0)
      }
    } finally {
      setLoading(false)
    }
  }, [])

  // ── Initial load ────────────────────────────────────────────────────────────
  useEffect(() => {
    fetchStats()
  }, [fetchStats])

  useEffect(() => {
    clearTimeout(debounceRef.current)
    debounceRef.current = setTimeout(() => {
      fetchLogs(filters, page)
    }, filters.search ? 400 : 0)
    return () => clearTimeout(debounceRef.current)
  }, [filters, page, fetchLogs])

  // ── Helpers ──────────────────────────────────────────────────────────────────
  const updateFilter = (key: keyof Filters, value: string) => {
    setFilters(prev => ({ ...prev, [key]: value }))
    setPage(1)
  }

  const clearFilters = () => {
    setFilters(DEFAULT_FILTERS)
    setPage(1)
  }

  const hasActiveFilters = Object.values(filters).some(v => v !== '')
  const totalPages = Math.ceil(total / PAGE_SIZE)

  // ── CSV Export ───────────────────────────────────────────────────────────────
  const exportCsv = () => {
    const header = ['التاريخ', 'المستخدم', 'البريد', 'الدور', 'الإجراء', 'الجدول', 'الحالة', 'عنوان IP']
    const rows = logs.map(r => [
      r.created_at,
      r.user_name || '',
      r.user_email || '',
      roleFromChanges(r.changes, r.action),
      r.action,
      r.table_name || '',
      statusFromChanges(r.changes),
      r.ip_address || '',
    ])
    const csv = [header, ...rows].map(row => row.map(v => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n')
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `audit-logs-${format(new Date(), 'yyyy-MM-dd')}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // Render
  // ─────────────────────────────────────────────────────────────────────────────

  return (
    <div className="space-y-6 p-6" dir="rtl">

      {/* ── Header ────────────────────────────────────────────────────────── */}
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold text-foreground">سجلات التدقيق</h1>
          <p className="text-sm text-muted-foreground mt-1">
            تتبع جميع العمليات والتغييرات في النظام
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={exportCsv} disabled={logs.length === 0}>
            <Download className="h-4 w-4 ms-2" />
            تصدير CSV
          </Button>
          <Button variant="outline" size="sm" onClick={() => { fetchLogs(filters, page); fetchStats() }}>
            <RefreshCw className="h-4 w-4 ms-2" />
            تحديث
          </Button>
        </div>
      </div>

      {/* ── Stats Cards ───────────────────────────────────────────────────── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="إجمالي الأحداث اليوم"
          value={stats?.total_today ?? 0}
          icon={<Activity className="h-5 w-5 text-blue-600 dark:text-blue-400" />}
          colorClass="bg-blue-50 dark:bg-blue-900/20"
          loading={statsLoading}
        />
        <StatCard
          title="محاولات فاشلة (24 ساعة)"
          value={stats?.failed_last_24h ?? 0}
          icon={<AlertTriangle className="h-5 w-5 text-red-600 dark:text-red-400" />}
          colorClass="bg-red-50 dark:bg-red-900/20"
          loading={statsLoading}
        />
        <StatCard
          title="مستخدمون نشطون (24 ساعة)"
          value={stats?.unique_users ?? 0}
          icon={<Users className="h-5 w-5 text-green-600 dark:text-green-400" />}
          colorClass="bg-green-50 dark:bg-green-900/20"
          loading={statsLoading}
        />
        <StatCard
          title="إجراءات حرجة (24 ساعة)"
          value={stats?.critical_actions ?? 0}
          icon={<ShieldAlert className="h-5 w-5 text-orange-600 dark:text-orange-400" />}
          colorClass="bg-orange-50 dark:bg-orange-900/20"
          loading={statsLoading}
        />
      </div>

      {/* ── Filter Bar ────────────────────────────────────────────────────── */}
      <Card className="surface-component border-border/50">
        <CardContent className="p-4 space-y-3">
          {/* Search + toggle */}
          <div className="flex items-center gap-2 flex-wrap">
            <div className="relative flex-1 min-w-48">
              <Search className="absolute end-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
              <Input
                placeholder="بحث في الإجراءات أو التفاصيل..."
                value={filters.search}
                onChange={e => updateFilter('search', e.target.value)}
                className="pe-9"
                dir="rtl"
              />
            </div>

            <Button
              variant={showFilters ? 'secondary' : 'outline'}
              size="sm"
              onClick={() => setShowFilters(v => !v)}
            >
              <Filter className="h-4 w-4 me-2" />
              {showFilters ? 'إخفاء الفلاتر' : 'الفلاتر'}
              {hasActiveFilters && (
                <span className="ms-1 flex h-2 w-2 rounded-full bg-primary" />
              )}
            </Button>

            {hasActiveFilters && (
              <Button variant="ghost" size="sm" onClick={clearFilters}>
                <X className="h-4 w-4 me-1" />
                مسح الفلاتر
              </Button>
            )}
          </div>

          {/* Extended filters */}
          {showFilters && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2">
              {/* Role */}
              <div className="space-y-1">
                <label className="text-xs font-medium text-muted-foreground">الدور</label>
                <Select value={filters.role || '_all'} onValueChange={v => updateFilter('role', v === '_all' ? '' : v)}>
                  <SelectTrigger>
                    <SelectValue placeholder="جميع الأدوار" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="_all">جميع الأدوار</SelectItem>
                    <SelectItem value="customer">عميل</SelectItem>
                    <SelectItem value="support_agent">موظف دعم</SelectItem>
                    <SelectItem value="support_manager">مدير دعم</SelectItem>
                    <SelectItem value="system_admin">مسؤول نظام</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {/* Category */}
              <div className="space-y-1">
                <label className="text-xs font-medium text-muted-foreground">الفئة</label>
                <Select value={filters.category || '_all'} onValueChange={v => updateFilter('category', v === '_all' ? '' : v)}>
                  <SelectTrigger>
                    <SelectValue placeholder="جميع الفئات" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="_all">جميع الفئات</SelectItem>
                    <SelectItem value="auth">تسجيل الدخول</SelectItem>
                    <SelectItem value="tickets">التذاكر</SelectItem>
                    <SelectItem value="users">المستخدمون</SelectItem>
                    <SelectItem value="team">الفرق</SelectItem>
                    <SelectItem value="settings">الإعدادات</SelectItem>
                    <SelectItem value="communications">التواصل</SelectItem>
                    <SelectItem value="content">المحتوى</SelectItem>
                    <SelectItem value="system">النظام</SelectItem>
                    <SelectItem value="access">رفض الوصول</SelectItem>
                    <SelectItem value="failed">محاولات فاشلة</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {/* Status */}
              <div className="space-y-1">
                <label className="text-xs font-medium text-muted-foreground">الحالة</label>
                <Select value={filters.status || '_all'} onValueChange={v => updateFilter('status', v === '_all' ? '' : v)}>
                  <SelectTrigger>
                    <SelectValue placeholder="جميع الحالات" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="_all">جميع الحالات</SelectItem>
                    <SelectItem value="success">ناجح</SelectItem>
                    <SelectItem value="failed">فاشل</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {/* Date From */}
              <div className="space-y-1">
                <label className="text-xs font-medium text-muted-foreground">من تاريخ</label>
                <Input
                  type="date"
                  value={filters.date_from}
                  onChange={e => updateFilter('date_from', e.target.value)}
                />
              </div>

              {/* Date To */}
              <div className="space-y-1">
                <label className="text-xs font-medium text-muted-foreground">إلى تاريخ</label>
                <Input
                  type="date"
                  value={filters.date_to}
                  onChange={e => updateFilter('date_to', e.target.value)}
                />
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* ── Table ─────────────────────────────────────────────────────────── */}
      <Card className="surface-component border-border/50">
        <CardHeader className="pb-2">
          <CardTitle className="text-base flex items-center justify-between">
            <span>السجلات</span>
            <span className="text-sm font-normal text-muted-foreground">
              {loading ? '...' : `${total.toLocaleString('ar-SA')} سجل`}
            </span>
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent border-border/50">
                  <TableHead className="text-right text-xs font-medium text-muted-foreground w-40">التاريخ والوقت</TableHead>
                  <TableHead className="text-right text-xs font-medium text-muted-foreground">المستخدم</TableHead>
                  <TableHead className="text-right text-xs font-medium text-muted-foreground w-28">الدور</TableHead>
                  <TableHead className="text-right text-xs font-medium text-muted-foreground">الإجراء</TableHead>
                  <TableHead className="text-right text-xs font-medium text-muted-foreground w-28">الفئة</TableHead>
                  <TableHead className="text-right text-xs font-medium text-muted-foreground w-20">الحالة</TableHead>
                  <TableHead className="text-right text-xs font-medium text-muted-foreground w-28">عنوان IP</TableHead>
                  <TableHead className="w-10" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  Array.from({ length: 10 }).map((_, i) => (
                    <TableRow key={i} className="border-border/30">
                      {Array.from({ length: 8 }).map((__, j) => (
                        <TableCell key={j}><Skeleton className="h-5 w-full" /></TableCell>
                      ))}
                    </TableRow>
                  ))
                ) : logs.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={8} className="text-center py-16 text-muted-foreground">
                      <Activity className="h-10 w-10 mx-auto mb-3 opacity-20" />
                      <p className="text-sm">لا توجد سجلات مطابقة للفلاتر المحددة</p>
                    </TableCell>
                  </TableRow>
                ) : (
                  logs.map(log => {
                    const role = roleFromChanges(log.changes, log.action)
                    const status = statusFromChanges(log.changes)
                    const cat = actionCategory(log.action)
                    const roleInfo = ROLE_LABELS[role] || ROLE_LABELS.unknown
                    const catInfo = CATEGORY_LABELS[cat] || CATEGORY_LABELS.other

                    return (
                      <TableRow
                        key={log.id}
                        className="hover:bg-muted/30 cursor-pointer border-border/30 transition-colors"
                        onClick={() => setSelected(log)}
                      >
                        {/* Date */}
                        <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                          {format(new Date(log.created_at), 'yyyy/MM/dd HH:mm:ss', { locale: ar })}
                        </TableCell>

                        {/* User */}
                        <TableCell>
                          <div className="flex flex-col">
                            <span className="text-sm font-medium text-foreground leading-tight">
                              {log.user_name || '—'}
                            </span>
                            <span className="text-xs text-muted-foreground">
                              {log.user_email || log.user_id?.slice(0, 8) || '—'}
                            </span>
                          </div>
                        </TableCell>

                        {/* Role badge */}
                        <TableCell>
                          <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${roleInfo.color}`}>
                            {roleInfo.label}
                          </span>
                        </TableCell>

                        {/* Action */}
                        <TableCell>
                          <span className="text-sm font-mono text-foreground">
                            {actionLabel(log.action)}
                          </span>
                          {log.table_name && (
                            <span className="block text-xs text-muted-foreground">{log.table_name}</span>
                          )}
                        </TableCell>

                        {/* Category */}
                        <TableCell>
                          <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${catInfo.color}`}>
                            {catInfo.label}
                          </span>
                        </TableCell>

                        {/* Status */}
                        <TableCell>
                          <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${status === 'failed'
                            ? 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-300'
                            : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300'
                            }`}>
                            {status === 'failed' ? 'فاشل' : 'ناجح'}
                          </span>
                        </TableCell>

                        {/* IP */}
                        <TableCell className="text-xs text-muted-foreground font-mono">
                          {log.ip_address || '—'}
                        </TableCell>

                        {/* View button */}
                        <TableCell>
                          <Button variant="ghost" size="icon" className="h-7 w-7 opacity-60 hover:opacity-100">
                            <Eye className="h-3.5 w-3.5" />
                          </Button>
                        </TableCell>
                      </TableRow>
                    )
                  })
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>

        {/* ── Pagination ──────────────────────────────────────────────────── */}
        {totalPages > 1 && (
          <>
            <Separator className="border-border/30" />
            <div className="flex items-center justify-between px-4 py-3">
              <p className="text-xs text-muted-foreground">
                الصفحة {page} من {totalPages}
              </p>
              <div className="flex items-center gap-1">
                <Button
                  variant="outline" size="icon" className="h-8 w-8"
                  disabled={page <= 1} onClick={() => setPage(p => p - 1)}
                >
                  <ChevronRight className="h-4 w-4" />
                </Button>
                {(() => {
                  const start = Math.max(1, Math.min(page - 2, totalPages - 4))
                  const end = Math.min(totalPages, start + 4)
                  const pages: number[] = []
                  for (let p = start; p <= end; p++) pages.push(p)
                  return pages.map(p => (
                    <Button
                      key={p}
                      variant={page === p ? 'default' : 'outline'}
                      size="icon" className="h-8 w-8 text-xs"
                      onClick={() => setPage(p)}
                    >
                      {p}
                    </Button>
                  ))
                })()}
                <Button
                  variant="outline" size="icon" className="h-8 w-8"
                  disabled={page >= totalPages} onClick={() => setPage(p => p + 1)}
                >
                  <ChevronLeft className="h-4 w-4" />
                </Button>
              </div>
            </div>
          </>
        )}
      </Card>

      {/* ── Detail Drawer ─────────────────────────────────────────────────── */}
      <Sheet open={!!selected} onOpenChange={open => !open && setSelected(null)}>
        <SheetContent side="left" className="w-full sm:max-w-xl" dir="rtl">
          {selected && (
            <>
              <SheetHeader className="pb-4">
                <SheetTitle className="text-lg">تفاصيل السجل</SheetTitle>
                <SheetDescription className="text-sm text-muted-foreground font-mono break-all">
                  {selected.id}
                </SheetDescription>
              </SheetHeader>

              <ScrollArea className="h-[calc(100vh-160px)] pb-4">
                <div className="space-y-5">

                  {/* Meta */}
                  <section className="space-y-3">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">المعلومات الأساسية</h3>
                    <div className="grid grid-cols-2 gap-3 text-sm">
                      <div>
                        <p className="text-xs text-muted-foreground mb-1">التاريخ والوقت</p>
                        <p className="font-medium">{format(new Date(selected.created_at), 'yyyy/MM/dd HH:mm:ss')}</p>
                      </div>
                      <div>
                        <p className="text-xs text-muted-foreground mb-1">الحالة</p>
                        <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${statusFromChanges(selected.changes) === 'failed'
                          ? 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-300'
                          : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300'
                          }`}>
                          {statusFromChanges(selected.changes) === 'failed' ? 'فاشل' : 'ناجح'}
                        </span>
                      </div>
                      <div>
                        <p className="text-xs text-muted-foreground mb-1">المستخدم</p>
                        <p className="font-medium">{selected.user_name || '—'}</p>
                        <p className="text-xs text-muted-foreground">{selected.user_email || selected.user_id || '—'}</p>
                      </div>
                      <div>
                        <p className="text-xs text-muted-foreground mb-1">الدور</p>
                        {(() => {
                          const role = roleFromChanges(selected.changes, selected.action)
                          const r = ROLE_LABELS[role] || ROLE_LABELS.unknown
                          return (
                            <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${r.color}`}>
                              {r.label}
                            </span>
                          )
                        })()}
                      </div>
                      <div>
                        <p className="text-xs text-muted-foreground mb-1">الإجراء</p>
                        <p className="font-mono text-sm font-medium">{selected.action}</p>
                      </div>
                      <div>
                        <p className="text-xs text-muted-foreground mb-1">الفئة</p>
                        {(() => {
                          const cat = actionCategory(selected.action)
                          const c = CATEGORY_LABELS[cat] || CATEGORY_LABELS.other
                          return (
                            <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${c.color}`}>
                              {c.label}
                            </span>
                          )
                        })()}
                      </div>
                      {selected.table_name && (
                        <div>
                          <p className="text-xs text-muted-foreground mb-1">الجدول</p>
                          <p className="font-mono text-sm">{selected.table_name}</p>
                        </div>
                      )}
                      {selected.record_id && (
                        <div>
                          <p className="text-xs text-muted-foreground mb-1">معرّف السجل</p>
                          <p className="font-mono text-xs break-all">{selected.record_id}</p>
                        </div>
                      )}
                    </div>
                  </section>

                  <Separator />

                  {/* Network */}
                  <section className="space-y-3">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">معلومات الشبكة</h3>
                    <div className="grid grid-cols-1 gap-2 text-sm">
                      <div>
                        <p className="text-xs text-muted-foreground mb-1">عنوان IP</p>
                        <p className="font-mono">{selected.ip_address || '—'}</p>
                      </div>
                      {selected.user_agent && (
                        <div>
                          <p className="text-xs text-muted-foreground mb-1">المتصفح / الجهاز</p>
                          <p className="text-xs text-foreground break-all leading-relaxed">{selected.user_agent}</p>
                        </div>
                      )}
                      {selected.tenant_name && (
                        <div>
                          <p className="text-xs text-muted-foreground mb-1">المستأجر</p>
                          <p className="font-medium">{selected.tenant_name}</p>
                        </div>
                      )}
                    </div>
                  </section>

                  {selected.changes && Object.keys(selected.changes).length > 0 && (
                    <>
                      <Separator />
                      <section className="space-y-3">
                        <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">التفاصيل (changes)</h3>
                        <pre className="text-xs bg-muted/60 rounded-lg p-4 overflow-x-auto whitespace-pre-wrap break-all leading-relaxed border border-border/40">
                          {JSON.stringify(selected.changes, null, 2)}
                        </pre>
                      </section>
                    </>
                  )}
                </div>
              </ScrollArea>
            </>
          )}
        </SheetContent>
      </Sheet>
    </div>
  )
}
