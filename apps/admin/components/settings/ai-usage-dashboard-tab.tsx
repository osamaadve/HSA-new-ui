"use client"

import { useState, useEffect, useCallback } from "react"
import Link from "next/link"
import { Button } from "@/components/ui/button"
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { Progress } from "@/components/ui/progress"
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select"
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/table-primitives"
import {
    Tooltip,
    TooltipContent,
    TooltipProvider,
    TooltipTrigger,
} from "@/components/ui/tooltip"
import {
    Loader2,
    RefreshCw,
    AlertTriangle,
    AlertCircle,
    TrendingUp,
    MessageSquare,
    Zap,
    Users,
    Key,
    Shield,
    ExternalLink,
    Search,
    ChevronUp,
    ChevronDown,
    ArrowUpDown,
    XCircle,
    CheckCircle2,
    Settings2,
    Ban,
    Activity,
} from "lucide-react"
import { useToast } from "@/components/ui/use-toast"
import { useAdminPermissions } from "@/lib/hooks/use-admin-permissions"

// ─── Types ───────────────────────────────────────────────────

interface DashboardStats {
    totalTenants: number
    tenantsWithAI: number
    tenantsWithOwnKeys: number
    tenantsSuspended: number
    tenantsAIDisabled: number
    totalMessagesToday: number
    totalMessagesThisMonth: number
    totalTokensThisMonth: number
    totalMessagesAllTime: number
    totalTokensAllTime: number
    totalSessionsAllTime: number
    totalTicketsCreated: number
    totalEscalations: number
    globalKeysTotal: number
    globalKeysActive: number
    globalKeysInCooldown: number
    globalKeyRequestsToday: number
    usageByTier: { tier: string; displayName: string; displayNameAr: string; color: string; tenantCount: number; messagesToday: number; messagesThisMonth: number; tokensThisMonth: number }[]
    usageByProvider: { provider: string; keysTotal: number; keysActive: number; requestsToday: number; requestsThisHour: number; tokensThisMonth: number; failureCount: number }[]
}

interface Warning {
    tenantId: string
    tenantName: string
    subdomain: string
    tier: string
    warningType: string
    current: number
    limit: number
    usagePct: number
    severity: string
    suspendedUntil?: string
    suspensionReason?: string
}

interface TenantUsage {
    tenantId: string
    tenantName: string
    subdomain: string
    tier: string
    aiEnabled: boolean
    useOwnKeys: boolean
    suspendedUntil: string | null
    suspensionReason: string | null
    messagesToday: number
    messagesThisMonth: number
    tokensThisMonth: number
    dailyMessageLimit: number | null
    monthlyMessageLimit: number | null
    monthlyTokenLimit: number | null
    dailyUsagePct: number
    monthlyUsagePct: number
    tokenUsagePct: number
    totalMessagesAllTime: number
    totalTokensAllTime: number
    totalSessionsAllTime: number
    totalTicketsCreated: number
    totalEscalations: number
    ownKeyCount: number
    lastDailyReset: string | null
    lastMonthlyReset: string | null
}

// ─── Constants ───────────────────────────────────────────────

// Dynamic color resolver (maps DB color name to Tailwind classes)
const COLOR_MAP: Record<string, string> = {
    gray: "bg-gray-100 text-gray-800 dark:bg-gray-800 dark:text-gray-200",
    blue: "bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200",
    purple: "bg-purple-100 text-purple-800 dark:bg-purple-900 dark:text-purple-200",
    amber: "bg-amber-100 text-amber-800 dark:bg-amber-900 dark:text-amber-200",
    green: "bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200",
    red: "bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-200",
    indigo: "bg-indigo-100 text-indigo-800 dark:bg-indigo-900 dark:text-indigo-200",
    pink: "bg-pink-100 text-pink-800 dark:bg-pink-900 dark:text-pink-200",
    teal: "bg-teal-100 text-teal-800 dark:bg-teal-900 dark:text-teal-200",
    orange: "bg-orange-100 text-orange-800 dark:bg-orange-900 dark:text-orange-200",
}

function getTierColor(colorName: string): string {
    return COLOR_MAP[colorName] || COLOR_MAP.blue
}

const WARNING_TYPE_LABELS: Record<string, string> = {
    daily_messages: "رسائل يومية",
    monthly_messages: "رسائل شهرية",
    monthly_tokens: "توكنات شهرية",
    suspended: "معلّق",
    ai_disabled: "AI معطل",
}

const PROVIDER_LABELS: Record<string, string> = {
    gemini: "Gemini",
    groq: "Groq",
    openai: "OpenAI",
    anthropic: "Anthropic",
    embedding: "Embedding",
}

type SortField = "messages_today" | "messages_month" | "tokens_month" | "total_messages" | "name" | "tier"

function formatNumber(n: number | undefined | null): string {
    const x = Number(n)
    if (!Number.isFinite(x)) return "0"
    if (x >= 1_000_000) return (x / 1_000_000).toFixed(1) + "M"
    if (x >= 1_000) return (x / 1_000).toFixed(1) + "K"
    return x.toLocaleString()
}

function usagePctColor(pct: number): string {
    if (pct >= 100) return "text-red-600 dark:text-red-400"
    if (pct >= 80) return "text-orange-600 dark:text-orange-400"
    if (pct >= 50) return "text-yellow-600 dark:text-yellow-400"
    return "text-green-600 dark:text-green-400"
}

function progressColor(pct: number): string {
    if (pct >= 100) return "[&>div]:bg-red-500"
    if (pct >= 80) return "[&>div]:bg-orange-500"
    if (pct >= 50) return "[&>div]:bg-yellow-500"
    return "[&>div]:bg-green-500"
}

interface TierMeta {
    tier: string
    displayName: string
    displayNameAr: string
    icon: string
    color: string
    sortOrder: number
    isActive: boolean
    isDefault: boolean
}

// ─── Component ───────────────────────────────────────────────

export function AIUsageDashboardTab() {
    const { toast } = useToast()
    const { hasPermission } = useAdminPermissions()
    const [loadingStats, setLoadingStats] = useState(true)
    const [loadingWarnings, setLoadingWarnings] = useState(true)
    const [loadingTenants, setLoadingTenants] = useState(true)
    const [stats, setStats] = useState<DashboardStats | null>(null)
    const [warnings, setWarnings] = useState<Warning[]>([])
    const [tenants, setTenants] = useState<TenantUsage[]>([])
    const [tenantTotal, setTenantTotal] = useState(0)
    const [tierList, setTierList] = useState<TierMeta[]>([])

    // Permission checks for quick links
    const canViewAiSettings = hasPermission('tenant_settings.ai_channels_view') || hasPermission('tenant_settings.ai_channels_edit')
    const canViewAiLimits = hasPermission('tenant_settings.ai_limits_view') || hasPermission('tenant_settings.ai_limits_edit')
    const canViewAiCredentials = hasPermission('tenant_settings.ai_credentials_view') || hasPermission('tenant_settings.ai_credentials_edit')
    const canViewTenant = hasPermission('tenants.view') || hasPermission('tenants.edit')

    // Filters & sorting
    const [search, setSearch] = useState("")
    const [sortBy, setSortBy] = useState<SortField>("messages_today")
    const [sortDir, setSortDir] = useState<"asc" | "desc">("desc")
    const [filterTier, setFilterTier] = useState<string>("all")
    const [filterStatus, setFilterStatus] = useState<string>("all")
    const [page, setPage] = useState(0)
    const pageSize = 20

    // ─── Data Fetching ───────────────────────────────────────

    const fetchStats = useCallback(async () => {
        try {
            setLoadingStats(true)
            const res = await fetch("/api/admin/ai-settings/usage-dashboard")
            if (!res.ok) throw new Error()
            const data = await res.json()
            setStats(data.stats || null)
        } catch {
            toast({ title: "خطأ", description: "فشل في تحميل الإحصائيات", variant: "destructive" })
        } finally {
            setLoadingStats(false)
        }
    }, [toast])

    const fetchWarnings = useCallback(async () => {
        try {
            setLoadingWarnings(true)
            const res = await fetch("/api/admin/ai-settings/usage-warnings?threshold=80")
            if (!res.ok) throw new Error()
            const data = await res.json()
            setWarnings(data.warnings || [])
        } catch {
            toast({ title: "خطأ", description: "فشل في تحميل التنبيهات", variant: "destructive" })
        } finally {
            setLoadingWarnings(false)
        }
    }, [toast])

    const fetchTenants = useCallback(async () => {
        try {
            setLoadingTenants(true)
            const params = new URLSearchParams({
                sortBy,
                sortDir,
                limit: String(pageSize),
                offset: String(page * pageSize),
            })
            if (filterTier !== "all") params.set("tier", filterTier)
            if (filterStatus !== "all") params.set("status", filterStatus)
            if (search.trim()) params.set("search", search.trim())

            const res = await fetch(`/api/admin/ai-settings/tenant-usage?${params}`)
            if (!res.ok) throw new Error()
            const data = await res.json()
            setTenants(data.tenants || [])
            setTenantTotal(data.total || 0)
        } catch {
            toast({ title: "خطأ", description: "فشل في تحميل بيانات المستأجرين", variant: "destructive" })
        } finally {
            setLoadingTenants(false)
        }
    }, [toast, sortBy, sortDir, filterTier, filterStatus, search, page])

    // Load dynamic tier list for filter dropdown
    useEffect(() => {
        fetch('/api/admin/ai-settings/subscription-tiers/manage')
            .then(res => res.ok ? res.json() : { tiers: [] })
            .then(data => setTierList((data.tiers || []).filter((t: TierMeta) => t.isActive)))
            .catch(() => {})
    }, [])

    useEffect(() => { fetchStats(); fetchWarnings() }, [fetchStats, fetchWarnings])
    useEffect(() => { fetchTenants() }, [fetchTenants])

    const refreshAll = () => { fetchStats(); fetchWarnings(); fetchTenants() }

    const handleSort = (field: SortField) => {
        if (sortBy === field) {
            setSortDir(prev => prev === "desc" ? "asc" : "desc")
        } else {
            setSortBy(field)
            setSortDir("desc")
        }
        setPage(0)
    }

    const SortIcon = ({ field }: { field: SortField }) => {
        if (sortBy !== field) return <ArrowUpDown className="h-3 w-3 opacity-40" />
        return sortDir === "desc"
            ? <ChevronDown className="h-3 w-3" />
            : <ChevronUp className="h-3 w-3" />
    }

    const totalPages = Math.ceil(tenantTotal / pageSize)

    // ─── Render ──────────────────────────────────────────────

    if (loadingStats && loadingWarnings) {
        return (
            <div className="flex items-center justify-center py-24">
                <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
            </div>
        )
    }

    return (
        <div className="space-y-6">
            {/* Refresh */}
            <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                    <div className="p-2 rounded-lg bg-gradient-to-br from-emerald-500 to-teal-600">
                        <Activity className="h-6 w-6 text-white" />
                    </div>
                    <div>
                        <h2 className="text-lg font-semibold">مراقبة استخدام الذكاء الاصطناعي</h2>
                        <p className="text-sm text-muted-foreground">إحصائيات وتنبيهات استخدام AI لجميع المستأجرين</p>
                    </div>
                </div>
                <Button variant="outline" onClick={refreshAll} disabled={loadingStats}>
                    <RefreshCw className={`h-4 w-4 ml-2 ${loadingStats ? "animate-spin" : ""}`} />
                    تحديث
                </Button>
            </div>

            {/* ─── Stats Cards Row 1: Key Metrics ─── */}
            {stats && (
                <>
                    <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
                        <Card>
                            <CardHeader className="pb-2">
                                <CardDescription>رسائل اليوم</CardDescription>
                                <CardTitle className="text-2xl">{formatNumber(stats.totalMessagesToday)}</CardTitle>
                            </CardHeader>
                            <CardContent>
                                <div className="flex items-center gap-1 text-xs text-muted-foreground">
                                    <MessageSquare className="h-3 w-3" />
                                    {formatNumber(stats.totalMessagesThisMonth)} هذا الشهر
                                </div>
                            </CardContent>
                        </Card>
                        <Card>
                            <CardHeader className="pb-2">
                                <CardDescription>توكنات هذا الشهر</CardDescription>
                                <CardTitle className="text-2xl">{formatNumber(stats.totalTokensThisMonth)}</CardTitle>
                            </CardHeader>
                            <CardContent>
                                <div className="flex items-center gap-1 text-xs text-muted-foreground">
                                    <Zap className="h-3 w-3" />
                                    {formatNumber(stats.totalTokensAllTime)} الإجمالي
                                </div>
                            </CardContent>
                        </Card>
                        <Card>
                            <CardHeader className="pb-2">
                                <CardDescription>مستأجرون نشطون (AI)</CardDescription>
                                <CardTitle className="text-2xl">{stats.tenantsWithAI} <span className="text-sm font-normal text-muted-foreground">/ {stats.totalTenants}</span></CardTitle>
                            </CardHeader>
                            <CardContent>
                                <div className="flex items-center gap-3 text-xs text-muted-foreground">
                                    <span className="flex items-center gap-1"><Key className="h-3 w-3" /> {stats.tenantsWithOwnKeys} بمفاتيح خاصة</span>
                                </div>
                            </CardContent>
                        </Card>
                        <Card>
                            <CardHeader className="pb-2">
                                <CardDescription>مفاتيح المنصة العامة</CardDescription>
                                <CardTitle className="text-2xl">{stats.globalKeysActive} <span className="text-sm font-normal text-muted-foreground">/ {stats.globalKeysTotal}</span></CardTitle>
                            </CardHeader>
                            <CardContent>
                                <div className="flex items-center gap-3 text-xs text-muted-foreground">
                                    <span>{formatNumber(stats.globalKeyRequestsToday)} طلب اليوم</span>
                                    {stats.globalKeysInCooldown > 0 && (
                                        <span className="text-orange-600">{stats.globalKeysInCooldown} في تهدئة</span>
                                    )}
                                </div>
                            </CardContent>
                        </Card>
                    </div>

                    {/* ─── Stats Cards Row 2: All-time + Breakdowns ─── */}
                    <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                        {/* All-time summary */}
                        <Card>
                            <CardHeader className="pb-2">
                                <CardTitle className="text-sm font-medium flex items-center gap-2">
                                    <TrendingUp className="h-4 w-4" />
                                    الإحصائيات الإجمالية
                                </CardTitle>
                            </CardHeader>
                            <CardContent>
                                <div className="grid grid-cols-2 gap-3 text-sm">
                                    <div>
                                        <div className="text-muted-foreground text-xs">الرسائل</div>
                                        <div className="font-semibold">{formatNumber(stats.totalMessagesAllTime)}</div>
                                    </div>
                                    <div>
                                        <div className="text-muted-foreground text-xs">الجلسات</div>
                                        <div className="font-semibold">{formatNumber(stats.totalSessionsAllTime)}</div>
                                    </div>
                                    <div>
                                        <div className="text-muted-foreground text-xs">التذاكر</div>
                                        <div className="font-semibold">{formatNumber(stats.totalTicketsCreated)}</div>
                                    </div>
                                    <div>
                                        <div className="text-muted-foreground text-xs">التصعيدات</div>
                                        <div className="font-semibold">{formatNumber(stats.totalEscalations)}</div>
                                    </div>
                                </div>
                            </CardContent>
                        </Card>

                        {/* By tier */}
                        <Card>
                            <CardHeader className="pb-2">
                                <CardTitle className="text-sm font-medium flex items-center gap-2">
                                    <Users className="h-4 w-4" />
                                    الاستخدام حسب الباقة
                                </CardTitle>
                            </CardHeader>
                            <CardContent>
                                <div className="space-y-2">
                                    {(Array.isArray(stats.usageByTier) ? stats.usageByTier : []).map(t => (
                                        <div key={t.tier} className="flex items-center justify-between text-sm">
                                            <div className="flex items-center gap-2">
                                                <Badge className={getTierColor(t.color || 'blue')} variant="secondary">
                                                    {t.displayNameAr || t.displayName || t.tier}
                                                </Badge>
                                                <span className="text-xs text-muted-foreground">{t.tenantCount} مستأجر</span>
                                            </div>
                                            <span className="font-mono text-xs">{formatNumber(t.messagesToday)} / يوم</span>
                                        </div>
                                    ))}
                                </div>
                            </CardContent>
                        </Card>

                        {/* By provider */}
                        <Card>
                            <CardHeader className="pb-2">
                                <CardTitle className="text-sm font-medium flex items-center gap-2">
                                    <Settings2 className="h-4 w-4" />
                                    مفاتيح المنصة حسب المزود
                                </CardTitle>
                            </CardHeader>
                            <CardContent>
                                <div className="space-y-2">
                                    {(Array.isArray(stats.usageByProvider) ? stats.usageByProvider : []).map(p => (
                                        <div key={p.provider} className="flex items-center justify-between text-sm">
                                            <div className="flex items-center gap-2">
                                                <span className="font-medium">{PROVIDER_LABELS[p.provider] || p.provider}</span>
                                                <span className="text-xs text-muted-foreground">{p.keysActive}/{p.keysTotal}</span>
                                            </div>
                                            <div className="flex items-center gap-2">
                                                <span className="font-mono text-xs">{formatNumber(p.requestsToday)}/يوم</span>
                                                {p.failureCount > 0 && (
                                                    <Badge variant="destructive" className="text-xs">{p.failureCount} خطأ</Badge>
                                                )}
                                            </div>
                                        </div>
                                    ))}
                                    {(Array.isArray(stats.usageByProvider) ? stats.usageByProvider : []).length === 0 && (
                                        <p className="text-xs text-muted-foreground text-center py-2">لا توجد مفاتيح عامة</p>
                                    )}
                                </div>
                            </CardContent>
                        </Card>
                    </div>
                </>
            )}

            {/* ─── Warnings Panel ─── */}
            {warnings.length > 0 && (
                <Card className="border-orange-200 dark:border-orange-800">
                    <CardHeader className="pb-3">
                        <CardTitle className="text-sm font-medium flex items-center gap-2 text-orange-700 dark:text-orange-400">
                            <AlertTriangle className="h-4 w-4" />
                            تنبيهات الاستخدام ({warnings.length})
                        </CardTitle>
                        <CardDescription>مستأجرون يقتربون من حدود الاستخدام أو تجاوزوها</CardDescription>
                    </CardHeader>
                    <CardContent>
                        <div className="space-y-2 max-h-64 overflow-y-auto">
                            {warnings.map((w, i) => (
                                <div key={`${w.tenantId}-${w.warningType}-${i}`} className="flex items-center justify-between p-2 rounded-lg bg-muted/50 text-sm">
                                    <div className="flex items-center gap-3">
                                        {w.severity === "critical" ? (
                                            <XCircle className="h-4 w-4 text-red-500 shrink-0" />
                                        ) : w.severity === "warning" ? (
                                            <AlertCircle className="h-4 w-4 text-orange-500 shrink-0" />
                                        ) : (
                                            <AlertCircle className="h-4 w-4 text-blue-500 shrink-0" />
                                        )}
                                        <div>
                                            {canViewTenant ? (
                                                <Link
                                                    href={`/tenants/${w.tenantId}`}
                                                    className="font-medium hover:underline"
                                                >
                                                    {w.tenantName}
                                                </Link>
                                            ) : (
                                                <span className="font-medium">{w.tenantName}</span>
                                            )}
                                            <span className="text-xs text-muted-foreground mr-2">
                                                ({WARNING_TYPE_LABELS[w.warningType] || w.warningType})
                                            </span>
                                        </div>
                                    </div>
                                    <div className="flex items-center gap-3">
                                        {w.warningType !== "suspended" && w.warningType !== "ai_disabled" && (
                                            <>
                                                <span className={`font-mono text-xs ${usagePctColor(w.usagePct)}`}>
                                                    {w.usagePct}%
                                                </span>
                                                <span className="text-xs text-muted-foreground">
                                                    {formatNumber(w.current)} / {formatNumber(w.limit)}
                                                </span>
                                            </>
                                        )}
                                        {w.warningType === "suspended" && (
                                            <Badge variant="destructive" className="text-xs">معلّق</Badge>
                                        )}
                                        {w.warningType === "ai_disabled" && (
                                            <Badge variant="secondary" className="text-xs">معطل</Badge>
                                        )}
                                        <TooltipProvider>
                                            <Tooltip>
                                                <TooltipTrigger asChild>
                                                    {canViewTenant ? (
                                                        <Link href={`/tenants/${w.tenantId}`}>
                                                            <ExternalLink className="h-3 w-3 text-muted-foreground hover:text-foreground" />
                                                        </Link>
                                                    ) : (
                                                        <ExternalLink className="h-3 w-3 text-muted-foreground opacity-50" />
                                                    )}
                                                </TooltipTrigger>
                                                {canViewTenant && <TooltipContent>فتح إعدادات المستأجر</TooltipContent>}
                                            </Tooltip>
                                        </TooltipProvider>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </CardContent>
                </Card>
            )}

            {/* ─── Tenant Usage Table ─── */}
            <Card>
                <CardHeader className="pb-3">
                    <div className="flex items-center justify-between">
                        <div>
                            <CardTitle className="text-base">استخدام المستأجرين</CardTitle>
                            <CardDescription>{tenantTotal} مستأجر</CardDescription>
                        </div>
                    </div>
                    {/* Filters */}
                    <div className="flex flex-wrap items-center gap-3 pt-3">
                        <div className="relative flex-1 min-w-[200px] max-w-sm">
                            <Search className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                            <Input
                                placeholder="بحث بالاسم أو النطاق الفرعي..."
                                value={search}
                                onChange={(e) => { setSearch(e.target.value); setPage(0) }}
                                className="pr-9"
                            />
                        </div>
                        <Select value={filterTier} onValueChange={(v) => { setFilterTier(v); setPage(0) }}>
                            <SelectTrigger className="w-[140px]">
                                <SelectValue placeholder="الباقة" />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="all">كل الباقات</SelectItem>
                                {tierList.map(t => (
                                    <SelectItem key={t.tier} value={t.tier}>{t.displayNameAr || t.displayName}</SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                        <Select value={filterStatus} onValueChange={(v) => { setFilterStatus(v); setPage(0) }}>
                            <SelectTrigger className="w-[160px]">
                                <SelectValue placeholder="الحالة" />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="all">كل الحالات</SelectItem>
                                <SelectItem value="active">نشط</SelectItem>
                                <SelectItem value="suspended">معلّق</SelectItem>
                                <SelectItem value="ai_disabled">AI معطل</SelectItem>
                                <SelectItem value="own_keys">مفاتيح خاصة</SelectItem>
                            </SelectContent>
                        </Select>
                    </div>
                </CardHeader>
                <CardContent className="px-0">
                    {loadingTenants ? (
                        <div className="flex items-center justify-center py-12">
                            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                        </div>
                    ) : tenants.length === 0 ? (
                        <div className="text-center py-12 text-muted-foreground">
                            لا توجد نتائج
                        </div>
                    ) : (
                        <>
                            <div className="overflow-x-auto">
                                <Table>
                                    <TableHeader>
                                        <TableRow>
                                            <TableHead className="text-right min-w-[180px]">
                                                <button className="flex items-center gap-1" onClick={() => handleSort("name")}>
                                                    المستأجر <SortIcon field="name" />
                                                </button>
                                            </TableHead>
                                            <TableHead className="text-center w-[90px]">
                                                <button className="flex items-center gap-1 mx-auto" onClick={() => handleSort("tier")}>
                                                    الباقة <SortIcon field="tier" />
                                                </button>
                                            </TableHead>
                                            <TableHead className="text-center w-[60px]">الحالة</TableHead>
                                            <TableHead className="text-center min-w-[140px]">
                                                <button className="flex items-center gap-1 mx-auto" onClick={() => handleSort("messages_today")}>
                                                    رسائل/يوم <SortIcon field="messages_today" />
                                                </button>
                                            </TableHead>
                                            <TableHead className="text-center min-w-[140px]">
                                                <button className="flex items-center gap-1 mx-auto" onClick={() => handleSort("messages_month")}>
                                                    رسائل/شهر <SortIcon field="messages_month" />
                                                </button>
                                            </TableHead>
                                            <TableHead className="text-center min-w-[140px]">
                                                <button className="flex items-center gap-1 mx-auto" onClick={() => handleSort("tokens_month")}>
                                                    توكنات/شهر <SortIcon field="tokens_month" />
                                                </button>
                                            </TableHead>
                                            <TableHead className="text-center min-w-[100px]">
                                                <button className="flex items-center gap-1 mx-auto" onClick={() => handleSort("total_messages")}>
                                                    الإجمالي <SortIcon field="total_messages" />
                                                </button>
                                            </TableHead>
                                            <TableHead className="text-center w-[80px]">إجراءات</TableHead>
                                        </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                        {tenants.map(t => (
                                            <TableRow key={t.tenantId} className={!t.aiEnabled ? "opacity-50" : ""}>
                                                {/* Tenant name */}
                                                <TableCell>
                                                    <div>
                                                        {canViewTenant ? (
                                                            <Link href={`/tenants/${t.tenantId}`} className="font-medium hover:underline">
                                                                {t.tenantName}
                                                            </Link>
                                                        ) : (
                                                            <span className="font-medium">{t.tenantName}</span>
                                                        )}
                                                        <div className="text-xs text-muted-foreground">{t.subdomain}</div>
                                                    </div>
                                                </TableCell>
                                                {/* Tier */}
                                                <TableCell className="text-center">
                                                    <Badge className={getTierColor(tierList.find(tl => tl.tier === t.tier)?.color || 'blue')} variant="secondary">
                                                        {tierList.find(tl => tl.tier === t.tier)?.displayNameAr || t.tier}
                                                    </Badge>
                                                </TableCell>
                                                {/* Status */}
                                                <TableCell className="text-center">
                                                    <div className="flex items-center justify-center gap-1">
                                                        {t.suspendedUntil && new Date(t.suspendedUntil) > new Date() ? (
                                                            <TooltipProvider>
                                                                <Tooltip>
                                                                    <TooltipTrigger><Ban className="h-4 w-4 text-red-500" /></TooltipTrigger>
                                                                    <TooltipContent>{t.suspensionReason || "معلّق"}</TooltipContent>
                                                                </Tooltip>
                                                            </TooltipProvider>
                                                        ) : !t.aiEnabled ? (
                                                            <TooltipProvider>
                                                                <Tooltip>
                                                                    <TooltipTrigger><XCircle className="h-4 w-4 text-gray-400" /></TooltipTrigger>
                                                                    <TooltipContent>AI معطل</TooltipContent>
                                                                </Tooltip>
                                                            </TooltipProvider>
                                                        ) : (
                                                            <CheckCircle2 className="h-4 w-4 text-green-500" />
                                                        )}
                                                        {t.useOwnKeys && (
                                                            <TooltipProvider>
                                                                <Tooltip>
                                                                    <TooltipTrigger><Key className="h-3 w-3 text-amber-500" /></TooltipTrigger>
                                                                    <TooltipContent>{t.ownKeyCount} مفاتيح خاصة</TooltipContent>
                                                                </Tooltip>
                                                            </TooltipProvider>
                                                        )}
                                                    </div>
                                                </TableCell>
                                                {/* Daily messages */}
                                                <TableCell>
                                                    <UsageCell current={t.messagesToday} limit={t.dailyMessageLimit} pct={t.dailyUsagePct} />
                                                </TableCell>
                                                {/* Monthly messages */}
                                                <TableCell>
                                                    <UsageCell current={t.messagesThisMonth} limit={t.monthlyMessageLimit} pct={t.monthlyUsagePct} />
                                                </TableCell>
                                                {/* Monthly tokens */}
                                                <TableCell>
                                                    <UsageCell current={t.tokensThisMonth} limit={t.monthlyTokenLimit} pct={t.tokenUsagePct} />
                                                </TableCell>
                                                {/* All-time */}
                                                <TableCell className="text-center">
                                                    <TooltipProvider>
                                                        <Tooltip>
                                                            <TooltipTrigger>
                                                                <span className="font-mono text-xs">{formatNumber(t.totalMessagesAllTime)}</span>
                                                            </TooltipTrigger>
                                                            <TooltipContent side="right" className="text-right">
                                                                <div className="space-y-1">
                                                                    <div>رسائل: {formatNumber(t.totalMessagesAllTime)}</div>
                                                                    <div>توكنات: {formatNumber(t.totalTokensAllTime)}</div>
                                                                    <div>جلسات: {formatNumber(t.totalSessionsAllTime)}</div>
                                                                    <div>تذاكر: {formatNumber(t.totalTicketsCreated)}</div>
                                                                    <div>تصعيدات: {formatNumber(t.totalEscalations)}</div>
                                                                </div>
                                                            </TooltipContent>
                                                        </Tooltip>
                                                    </TooltipProvider>
                                                </TableCell>
                                                {/* Actions */}
                                                <TableCell className="text-center">
                                                    <div className="flex items-center justify-center gap-1">
                                                        {canViewAiSettings && (
                                                            <TooltipProvider>
                                                                <Tooltip>
                                                                    <TooltipTrigger asChild>
                                                                        <Link href={`/tenants/${t.tenantId}?tab=ai-settings`}>
                                                                            <Button variant="ghost" size="icon" className="h-7 w-7">
                                                                                <Settings2 className="h-3.5 w-3.5" />
                                                                            </Button>
                                                                        </Link>
                                                                    </TooltipTrigger>
                                                                    <TooltipContent>إعدادات AI</TooltipContent>
                                                                </Tooltip>
                                                            </TooltipProvider>
                                                        )}
                                                                                                                {canViewAiLimits && (
                                                            <TooltipProvider>
                                                                <Tooltip>
                                                                    <TooltipTrigger asChild>
                                                                        <Link href={`/tenants/${t.tenantId}?tab=ai-limits`}>
                                                                            <Button variant="ghost" size="icon" className="h-7 w-7">
                                                                                <Shield className="h-3.5 w-3.5" />
                                                                            </Button>
                                                                        </Link>
                                                                    </TooltipTrigger>
                                                                    <TooltipContent>حدود AI</TooltipContent>
                                                                </Tooltip>
                                                            </TooltipProvider>
                                                        )}
                                                        {canViewAiCredentials && (
                                                            <TooltipProvider>
                                                                <Tooltip>
                                                                    <TooltipTrigger asChild>
                                                                        <Link href={`/tenants/${t.tenantId}?tab=ai-credentials`}>
                                                                            <Button variant="ghost" size="icon" className="h-7 w-7">
                                                                                <Key className="h-3.5 w-3.5" />
                                                                            </Button>
                                                                        </Link>
                                                                    </TooltipTrigger>
                                                                    <TooltipContent>مفاتيح API</TooltipContent>
                                                                </Tooltip>
                                                            </TooltipProvider>
                                                        )}
                                                        {!canViewAiSettings && !canViewAiLimits && !canViewAiCredentials && (
                                                            <span className="text-xs text-muted-foreground">-</span>
                                                        )}
                                                    </div>
                                                </TableCell>
                                            </TableRow>
                                        ))}
                                    </TableBody>
                                </Table>
                            </div>

                            {/* Pagination */}
                            {totalPages > 1 && (
                                <div className="flex items-center justify-between px-6 pt-4">
                                    <div className="text-sm text-muted-foreground">
                                        عرض {page * pageSize + 1} - {Math.min((page + 1) * pageSize, tenantTotal)} من {tenantTotal}
                                    </div>
                                    <div className="flex items-center gap-2">
                                        <Button
                                            variant="outline"
                                            size="sm"
                                            onClick={() => setPage(p => p - 1)}
                                            disabled={page === 0}
                                        >
                                            السابق
                                        </Button>
                                        <span className="text-sm text-muted-foreground">
                                            {page + 1} / {totalPages}
                                        </span>
                                        <Button
                                            variant="outline"
                                            size="sm"
                                            onClick={() => setPage(p => p + 1)}
                                            disabled={page >= totalPages - 1}
                                        >
                                            التالي
                                        </Button>
                                    </div>
                                </div>
                            )}
                        </>
                    )}
                </CardContent>
            </Card>
        </div>
    )
}

// ─── Sub-components ──────────────────────────────────────────

function UsageCell({ current, limit, pct }: { current: number; limit: number | null; pct: number }) {
    return (
        <div className="space-y-1 min-w-[120px]">
            <div className="flex items-center justify-between text-xs">
                <span className={`font-mono ${usagePctColor(pct)}`}>
                    {formatNumber(current)}
                </span>
                <span className="text-muted-foreground">
                    {limit ? `/ ${formatNumber(limit)}` : "∞"}
                </span>
            </div>
            {limit && (
                <Progress value={Math.min(pct, 100)} className={`h-1.5 ${progressColor(pct)}`} />
            )}
        </div>
    )
}
