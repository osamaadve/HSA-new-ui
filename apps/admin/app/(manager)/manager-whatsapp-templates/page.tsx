"use client"

import { useState, useEffect, useCallback } from "react"
import { Card, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { Skeleton } from "@/components/ui/skeleton"
import { Switch } from "@/components/ui/switch"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  RefreshCw,
  Search,
  FileText,
  CheckCircle,
  Clock,
  Loader2,
  Copy,
  BarChart3,
  Eye,
  Send,
  BookOpen,
  Shield,
  HelpCircle,
  ExternalLink,
  Info,
  ChevronDown,
  ChevronUp,
  Pin,
  PinOff,
  AlertCircle,
} from "lucide-react"
import { useToast } from "@/components/ui/use-toast"
import { cn } from "@/lib/utils"
import type {
  WhatsAppTemplate,
  WhatsAppTemplateSyncResult,
  WhatsAppTemplateUsageStats,
} from "@/lib/types/whatsapp-template"
import {
  WA_TEMPLATE_STATUS_LABELS,
  WA_TEMPLATE_STATUS_COLORS,
  WA_TEMPLATE_CATEGORY_LABELS,
  WA_TEMPLATE_CATEGORY_COLORS,
  WA_TEMPLATE_QUALITY_COLORS,
} from "@/lib/types/whatsapp-template"

// =====================================================
// TYPES
// =====================================================

type FilterStatus = "ALL" | "APPROVED" | "PENDING" | "REJECTED" | "DISABLED"
type FilterCategory = "ALL" | "MARKETING" | "UTILITY" | "AUTHENTICATION"

// =====================================================
// MAIN PAGE COMPONENT
// =====================================================

export default function WhatsAppTemplatesPage() {
  const { toast } = useToast()

  // State
  const [templates, setTemplates] = useState<WhatsAppTemplate[]>([])
  const [loading, setLoading] = useState(true)
  const [syncing, setSyncing] = useState(false)
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null)
  const [search, setSearch] = useState("")
  const [statusFilter, setStatusFilter] = useState<FilterStatus>("ALL")
  const [categoryFilter, setCategoryFilter] = useState<FilterCategory>("ALL")
  const [selectedTemplate, setSelectedTemplate] = useState<WhatsAppTemplate | null>(null)
  const [detailOpen, setDetailOpen] = useState(false)
  const [usageStats, setUsageStats] = useState<WhatsAppTemplateUsageStats | null>(null)
  const [loadingUsage, setLoadingUsage] = useState(false)
  const [showGuide, setShowGuide] = useState(false)

  // Load templates
  const loadTemplates = useCallback(async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams()
      if (statusFilter !== "ALL") params.set("status", statusFilter)
      if (categoryFilter !== "ALL") params.set("category", categoryFilter)
      if (search) params.set("search", search)

      const res = await fetch(`/api/manager/whatsapp-templates?${params}`)
      if (res.ok) {
        const data = await res.json()
        setTemplates(data.templates || [])
        setLastSyncedAt(data.meta?.last_synced_at || null)
      }
    } catch { /* silent */ }
    finally { setLoading(false) }
  }, [statusFilter, categoryFilter, search])

  useEffect(() => { loadTemplates() }, [loadTemplates])

  // Sync from Meta
  const handleSync = async (forceRefresh = false) => {
    setSyncing(true)
    try {
      const res = await fetch("/api/manager/whatsapp-templates/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ force_refresh: forceRefresh }),
      })

      const data: WhatsAppTemplateSyncResult & { error?: string } = await res.json()

      if (data.success) {
        toast({
          title: "تمت المزامنة بنجاح",
          description: `${data.synced_count} قالب — ${data.new_count} جديد، ${data.updated_count} محدث`,
        })
        await loadTemplates()
      } else {
        toast({
          title: "فشلت المزامنة",
          description: data.error || data.errors?.[0] || "خطأ غير معروف",
          variant: "destructive",
        })
      }
    } catch {
      toast({ title: "خطأ في المزامنة", variant: "destructive" })
    } finally { setSyncing(false) }
  }

  // Toggle active
  const handleToggle = async (template: WhatsAppTemplate, isActive: boolean) => {
    try {
      const res = await fetch(`/api/manager/whatsapp-templates/${template.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ is_active: isActive }),
      })

      if (res.ok) {
        setTemplates(prev => prev.map(t =>
          t.id === template.id ? { ...t, is_active: isActive } : t
        ))
        toast({
          title: isActive ? "تم تفعيل القالب" : "تم تعطيل القالب",
          description: template.name,
        })
      }
    } catch {
      toast({ title: "فشل التحديث", variant: "destructive" })
    }
  }

  // Pin/unpin template
  const handlePin = async (template: WhatsAppTemplate, isPinned: boolean) => {
    try {
      const res = await fetch(`/api/manager/whatsapp-templates/${template.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ is_pinned: isPinned }),
      })
      if (res.ok) {
        setTemplates(prev => {
          const updated = prev.map(t =>
            t.id === template.id ? { ...t, is_pinned: isPinned } : t
          )
          // Re-sort: pinned first
          return updated.sort((a, b) => (b.is_pinned ? 1 : 0) - (a.is_pinned ? 1 : 0))
        })
        toast({ title: isPinned ? "تم تثبيت القالب" : "تم إلغاء التثبيت", description: template.name })
      }
    } catch {
      toast({ title: "فشل التحديث", variant: "destructive" })
    }
  }

  // View template detail + usage
  const handleViewDetail = async (template: WhatsAppTemplate) => {
    setSelectedTemplate(template)
    setDetailOpen(true)
    setUsageStats(null)
    setLoadingUsage(true)

    try {
      const res = await fetch(`/api/manager/whatsapp-templates/${template.id}/usage?days=30`)
      if (res.ok) {
        const data = await res.json()
        setUsageStats(data)
      }
    } catch { /* silent */ }
    finally { setLoadingUsage(false) }
  }

  // Copy template name
  const copyName = (name: string) => {
    navigator.clipboard.writeText(name)
    toast({ title: "تم نسخ اسم القالب", description: name })
  }

  // Stats
  const stats = {
    total: templates.length,
    approved: templates.filter(t => t.status === "APPROVED").length,
    pending: templates.filter(t => t.status === "PENDING").length,
    marketing: templates.filter(t => t.category === "MARKETING").length,
    utility: templates.filter(t => t.category === "UTILITY").length,
  }

  // Format relative time
  const formatRelativeTime = (dateStr: string | null) => {
    if (!dateStr) return "—"
    const diff = Date.now() - new Date(dateStr).getTime()
    const mins = Math.floor(diff / 60000)
    if (mins < 1) return "الآن"
    if (mins < 60) return `منذ ${mins} دقيقة`
    const hours = Math.floor(mins / 60)
    if (hours < 24) return `منذ ${hours} ساعة`
    const days = Math.floor(hours / 24)
    return `منذ ${days} يوم`
  }

  return (
    <div className="space-y-6 p-6" dir="rtl">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <FileText className="h-6 w-6 text-success" />
            قوالب واتساب
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            إدارة قوالب الرسائل المعتمدة من Meta Business
          </p>
        </div>
        <div className="flex items-center gap-3">
          {lastSyncedAt && (
            <span className="text-xs text-muted-foreground">
              آخر مزامنة: {formatRelativeTime(lastSyncedAt)}
            </span>
          )}
          <Button
            onClick={() => setShowGuide(!showGuide)}
            variant="ghost"
            size="sm"
            className="gap-1.5"
          >
            <HelpCircle className="h-4 w-4" />
            دليل الإعداد
            {showGuide ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
          </Button>
          <Button
            onClick={() => handleSync(false)}
            disabled={syncing}
            variant="outline"
            size="sm"
            className="gap-2"
          >
            {syncing ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <RefreshCw className="h-4 w-4" />
            )}
            مزامنة من Meta
          </Button>
        </div>
      </div>

      {/* Setup Guide */}
      {showGuide && <TemplateSetupGuide />}

      {/* #4: Stale sync warning */}
      {lastSyncedAt && (() => {
        const daysSinceSync = Math.floor((Date.now() - new Date(lastSyncedAt).getTime()) / (1000 * 60 * 60 * 24))
        if (daysSinceSync >= 7) return (
          <div className="flex items-center gap-2 p-3 rounded-lg border border-warning/30 bg-warning/5 dark:bg-warning/10">
            <AlertCircle className="h-4 w-4 text-warning shrink-0" />
            <p className="text-xs text-warning">
              لم تتم المزامنة منذ <strong>{daysSinceSync} يوم</strong> — بعض القوالب قد تكون غير محدثة.
            </p>
            <Button size="sm" variant="outline" className="shrink-0 h-7 text-xs border-amber-300" onClick={() => handleSync(true)}>
              مزامنة الآن
            </Button>
          </div>
        )
        return null
      })()}

      {/* Stats Cards */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        <StatCard label="إجمالي القوالب" value={stats.total} icon={FileText} color="text-muted-foreground" />
        <StatCard label="معتمد" value={stats.approved} icon={CheckCircle} color="text-success" />
        <StatCard label="قيد المراجعة" value={stats.pending} icon={Clock} color="text-warning" />
        <StatCard label="تسويقي" value={stats.marketing} icon={Send} color="text-secondary-foreground" />
        <StatCard label="خدمي" value={stats.utility} icon={Shield} color="text-primary" />
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-3 items-center">
        <div className="relative flex-1 min-w-[200px] max-w-sm">
          <Search className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="بحث بالاسم أو المحتوى..."
            className="pr-9"
          />
        </div>
        <Select value={statusFilter} onValueChange={v => setStatusFilter(v as FilterStatus)}>
          <SelectTrigger className="w-[140px]">
            <SelectValue placeholder="الحالة" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">كل الحالات</SelectItem>
            <SelectItem value="APPROVED">معتمد</SelectItem>
            <SelectItem value="PENDING">قيد المراجعة</SelectItem>
            <SelectItem value="REJECTED">مرفوض</SelectItem>
            <SelectItem value="DISABLED">معطل</SelectItem>
          </SelectContent>
        </Select>
        <Select value={categoryFilter} onValueChange={v => setCategoryFilter(v as FilterCategory)}>
          <SelectTrigger className="w-[140px]">
            <SelectValue placeholder="الفئة" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">كل الفئات</SelectItem>
            <SelectItem value="MARKETING">تسويقي</SelectItem>
            <SelectItem value="UTILITY">خدمي</SelectItem>
            <SelectItem value="AUTHENTICATION">مصادقة</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {/* Templates Grid */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[...Array(6)].map((_, i) => (
            <Skeleton key={i} className="h-[220px] rounded-lg" />
          ))}
        </div>
      ) : templates.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-16 text-center">
            <FileText className="h-12 w-12 text-muted-foreground/50 mb-4" />
            <h3 className="text-lg font-semibold mb-1">لا توجد قوالب</h3>
            <p className="text-sm text-muted-foreground mb-4">
              {search || statusFilter !== "ALL" || categoryFilter !== "ALL"
                ? "لا توجد نتائج للفلاتر المحددة"
                : "اضغط \"مزامنة من Meta\" لجلب القوالب المعتمدة"}
            </p>
            {!search && statusFilter === "ALL" && categoryFilter === "ALL" && (
              <Button onClick={() => handleSync(true)} disabled={syncing} size="sm" className="gap-2">
                <RefreshCw className="h-4 w-4" />
                مزامنة الآن
              </Button>
            )}
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {templates.map(tpl => (
            <TemplateCard
              key={tpl.id}
              template={tpl}
              onToggle={handleToggle}
              onPin={handlePin}
              onView={handleViewDetail}
              onCopyName={copyName}
              formatRelativeTime={formatRelativeTime}
            />
          ))}
        </div>
      )}

      {/* Detail Dialog */}
      <TemplateDetailDialog
        template={selectedTemplate}
        open={detailOpen}
        onOpenChange={setDetailOpen}
        usageStats={usageStats}
        loadingUsage={loadingUsage}
        onCopyName={copyName}
        onToggle={handleToggle}
      />
    </div>
  )
}

// =====================================================
// SUB-COMPONENTS
// =====================================================

function StatCard({ label, value, icon: Icon, color }: {
  label: string; value: number; icon: typeof FileText; color: string
}) {
  return (
    <Card>
      <CardContent className="flex items-center gap-3 p-4">
        <Icon className={cn("h-5 w-5", color)} />
        <div>
          <p className="text-2xl font-bold">{value}</p>
          <p className="text-xs text-muted-foreground">{label}</p>
        </div>
      </CardContent>
    </Card>
  )
}

function TemplateCard({ template: tpl, onToggle, onPin, onView, onCopyName, formatRelativeTime }: {
  template: WhatsAppTemplate
  onToggle: (t: WhatsAppTemplate, v: boolean) => void
  onPin: (t: WhatsAppTemplate, v: boolean) => void
  onView: (t: WhatsAppTemplate) => void
  onCopyName: (name: string) => void
  formatRelativeTime: (d: string | null) => string
}) {
  const deliveryRate = tpl.total_sends > 0
    ? Math.round((tpl.total_delivered / tpl.total_sends) * 100)
    : 0
  const readRate = tpl.total_delivered > 0
    ? Math.round((tpl.total_read / tpl.total_delivered) * 100)
    : 0

  return (
    <Card className={cn(
      "transition-all hover:shadow-card-soft",
      !tpl.is_active && "opacity-60"
    )}>
      <CardContent className="p-4 space-y-3">
        {/* Header */}
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-2 min-w-0">
            <button
              onClick={() => onCopyName(tpl.name)}
              className="font-mono text-sm font-semibold truncate hover:text-primary transition-colors"
              title="انقر للنسخ"
            >
              {tpl.name}
            </button>
            <Badge variant="outline" className="text-[10px] shrink-0">
              {tpl.language.toUpperCase()}
            </Badge>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <Switch
              checked={tpl.is_active}
              onCheckedChange={v => onToggle(tpl, v)}
              className="scale-75"
            />
          </div>
        </div>

        {/* Status + Category Badges */}
        <div className="flex items-center gap-1.5 flex-wrap">
          <Badge className={cn("text-[10px]", WA_TEMPLATE_STATUS_COLORS[tpl.status] || "")}>
            {WA_TEMPLATE_STATUS_LABELS[tpl.status] || tpl.status}
          </Badge>
          <Badge className={cn("text-[10px]", WA_TEMPLATE_CATEGORY_COLORS[tpl.category] || "")}>
            {WA_TEMPLATE_CATEGORY_LABELS[tpl.category] || tpl.category}
          </Badge>
          {tpl.quality_score && (
            <span className={cn("text-[10px] font-medium", WA_TEMPLATE_QUALITY_COLORS[tpl.quality_score] || "")}>
              ● {tpl.quality_score}
            </span>
          )}
        </div>

        {/* Preview */}
        <div className="space-y-1 min-h-[48px]">
          {tpl.header_text && (
            <p className="text-xs font-semibold text-foreground/80 line-clamp-1">{tpl.header_text}</p>
          )}
          {tpl.body_text && (
            <p className="text-xs text-muted-foreground line-clamp-2" dir="auto">{tpl.body_text}</p>
          )}
          {tpl.parameter_count > 0 && (
            <p className="text-[10px] text-primary">
              {tpl.parameter_count} متغير{tpl.parameter_count > 1 ? "ات" : ""}
            </p>
          )}
        </div>

        {/* Stats row */}
        <div className="flex items-center justify-between text-[10px] text-muted-foreground border-t pt-2">
          <div className="flex items-center gap-3">
            <span>{tpl.total_sends} إرسال</span>
            <span>{deliveryRate}% توصيل</span>
            <span>{readRate}% قراءة</span>
          </div>
          <span>{formatRelativeTime(tpl.last_used_at)}</span>
        </div>

        {/* Actions */}
        <div className="flex items-center gap-2 pt-1">
          <Button variant="outline" size="sm" className="flex-1 gap-1.5 text-xs h-7" onClick={() => onView(tpl)}>
            <Eye className="h-3 w-3" />
            التفاصيل
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className={cn("h-7 px-2", tpl.is_pinned && "text-amber-600")}
            onClick={() => onPin(tpl, !tpl.is_pinned)}
            title={tpl.is_pinned ? "إلغاء التثبيت" : "تثبيت في الأعلى"}
          >
            {tpl.is_pinned ? <PinOff className="h-3 w-3" /> : <Pin className="h-3 w-3" />}
          </Button>
          <Button variant="ghost" size="sm" className="h-7 px-2" onClick={() => onCopyName(tpl.name)}>
            <Copy className="h-3 w-3" />
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}

function TemplateDetailDialog({ template, open, onOpenChange, usageStats, loadingUsage, onCopyName, onToggle }: {
  template: WhatsAppTemplate | null
  open: boolean
  onOpenChange: (v: boolean) => void
  usageStats: WhatsAppTemplateUsageStats | null
  loadingUsage: boolean
  onCopyName: (name: string) => void
  onToggle: (t: WhatsAppTemplate, v: boolean) => void
}) {
  if (!template) return null

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto" dir="rtl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FileText className="h-5 w-5 text-success" />
            تفاصيل القالب
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-5">
          {/* Header Info */}
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <button
                onClick={() => onCopyName(template.name)}
                className="font-mono text-base font-bold hover:text-primary cursor-pointer"
              >
                {template.name}
              </button>
              <Badge variant="outline">{template.language.toUpperCase()}</Badge>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xs text-muted-foreground">
                {template.is_active ? "مفعل" : "معطل"}
              </span>
              <Switch
                checked={template.is_active}
                onCheckedChange={v => onToggle(template, v)}
              />
            </div>
          </div>

          {/* Badges */}
          <div className="flex items-center gap-2 flex-wrap">
            <Badge className={cn(WA_TEMPLATE_STATUS_COLORS[template.status])}>
              {WA_TEMPLATE_STATUS_LABELS[template.status]}
            </Badge>
            <Badge className={cn(WA_TEMPLATE_CATEGORY_COLORS[template.category])}>
              {WA_TEMPLATE_CATEGORY_LABELS[template.category]}
            </Badge>
            {template.quality_score && (
              <Badge variant="outline" className={cn(WA_TEMPLATE_QUALITY_COLORS[template.quality_score])}>
                جودة: {template.quality_score}
              </Badge>
            )}
          </div>

          {/* Template Preview */}
          <Card>
            <CardContent className="p-4 space-y-2" dir="auto">
              <p className="text-xs font-semibold text-muted-foreground mb-2 flex items-center gap-1.5">
                <BookOpen className="h-3.5 w-3.5" />
                معاينة القالب
              </p>
              {template.header_text && (
                <div className="bg-muted/50 rounded px-3 py-1.5">
                  <p className="text-xs text-muted-foreground">الرأس</p>
                  <p className="text-sm font-semibold">{template.header_text}</p>
                </div>
              )}
              {template.header_format && template.header_format !== "TEXT" && (
                <div className="bg-muted/50 rounded px-3 py-1.5">
                  <p className="text-xs text-muted-foreground">الرأس ({template.header_format})</p>
                  <p className="text-sm text-muted-foreground italic">
                    [{template.header_format === "IMAGE" ? "صورة" :
                      template.header_format === "VIDEO" ? "فيديو" : "مستند"}]
                  </p>
                </div>
              )}
              {template.body_text && (
                <div className="bg-muted/50 rounded px-3 py-2">
                  <p className="text-xs text-muted-foreground">النص</p>
                  <p className="text-sm whitespace-pre-wrap">{template.body_text}</p>
                </div>
              )}
              {template.footer_text && (
                <div className="bg-muted/50 rounded px-3 py-1.5">
                  <p className="text-xs text-muted-foreground">التذييل</p>
                  <p className="text-xs text-muted-foreground">{template.footer_text}</p>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Parameters */}
          {template.parameter_count > 0 && (
            <div>
              <p className="text-xs font-semibold text-muted-foreground mb-2">
                المتغيرات ({template.parameter_count})
              </p>
              <div className="flex flex-wrap gap-1.5">
                {Array.from({ length: template.parameter_count }, (_, i) => (
                  <Badge key={i} variant="secondary" className="text-xs font-mono">
                    {`{{${i + 1}}}`}
                    {template.example_values?.[i] && (
                      <span className="mr-1 text-muted-foreground">
                        = {template.example_values[i]}
                      </span>
                    )}
                  </Badge>
                ))}
              </div>
            </div>
          )}

          {/* Usage Stats */}
          <div>
            <p className="text-xs font-semibold text-muted-foreground mb-2 flex items-center gap-1.5">
              <BarChart3 className="h-3.5 w-3.5" />
              إحصائيات الاستخدام (آخر 30 يوم)
            </p>
            {loadingUsage ? (
              <div className="flex items-center justify-center py-6">
                <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
              </div>
            ) : usageStats ? (
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                <UsageStat label="إرسال" value={usageStats.totals.sent} color="text-primary" />
                <UsageStat label="توصيل" value={usageStats.totals.delivered} color="text-success" suffix={`${usageStats.delivery_rate}%`} />
                <UsageStat label="قراءة" value={usageStats.totals.read} color="text-secondary-foreground" suffix={`${usageStats.read_rate}%`} />
                <UsageStat label="فشل" value={usageStats.totals.failed} color="text-destructive" />
              </div>
            ) : (
              <p className="text-xs text-muted-foreground">لا توجد بيانات استخدام</p>
            )}
          </div>

          {/* Copy Name Button */}
          <Button
            variant="outline"
            className="w-full gap-2"
            onClick={() => onCopyName(template.name)}
          >
            <Copy className="h-4 w-4" />
            نسخ اسم القالب
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}

function UsageStat({ label, value, color, suffix }: {
  label: string; value: number; color: string; suffix?: string
}) {
  return (
    <div className="bg-muted/50 rounded-lg p-3 text-center">
      <p className={cn("text-xl font-bold", color)}>{value.toLocaleString()}</p>
      <p className="text-[10px] text-muted-foreground">
        {label} {suffix && <span className="font-medium">({suffix})</span>}
      </p>
    </div>
  )
}

// =====================================================
// TEMPLATE SETUP GUIDE
// =====================================================

function TemplateSetupGuide() {
  return (
    <Card className="border-primary/30 bg-primary/5 dark:bg-primary/10">
      <CardContent className="p-5 space-y-5">
        <div className="flex items-center gap-2 text-primary">
          <Info className="h-5 w-5" />
          <h2 className="text-base font-bold">دليل إعداد قوالب واتساب — الإعداد الكامل</h2>
        </div>

        <p className="text-sm text-muted-foreground">
          واتساب يتطلب <strong>قالب رسالة معتمد من Meta</strong> لإرسال رسائل للعملاء الذين لم يتواصلوا معك خلال 24 ساعة.
          أنت بحاجة إلى إنشاء <strong>3 قوالب للبث</strong> (حسب نوع الحملة) + <strong>قالب واحد للمحادثات</strong>.
          كل قالب يُنشأ مرة واحدة في Meta ويُستخدم تلقائياً.
        </p>

        {/* ============================================= */}
        {/* STEPS */}
        {/* ============================================= */}

        <GuideStep
          number={1}
          title="افتح Meta Business Suite وأنشئ القوالب"
          description="اذهب إلى إدارة القوالب في Meta Business Manager. ستحتاج إنشاء 4 قوالب (واحد لكل نوع استخدام)."
          link="https://business.facebook.com/latest/whatsapp_manager/message_templates"
          linkText="فتح إدارة القوالب في Meta"
        />

        {/* ============================================= */}
        {/* THE 4 TEMPLATES — EXACT COPY-PASTE */}
        {/* ============================================= */}

        <div className="rounded-lg border border-secondary/30 bg-secondary/5 dark:bg-secondary/10 p-4">
          <p className="text-sm font-bold text-secondary-foreground mb-1 flex items-center gap-1.5">
            <BookOpen className="h-4 w-4" />
            القوالب المطلوبة — انسخ والصق في Meta
          </p>
          <p className="text-[10px] text-secondary-foreground/70 mb-4">
            لكل قالب: اضغط &quot;إنشاء قالب&quot; في Meta، واختر الإعدادات المذكورة، والصق النص الأساسي كما هو.
          </p>

          <div className="space-y-5">

            {/* ━━━ TEMPLATE 1: Custom Broadcast ━━━ */}
            <div className="rounded-lg border-2 border-secondary/40 bg-background p-4 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="w-6 h-6 rounded-full bg-secondary text-secondary-foreground text-xs font-bold flex items-center justify-center">1</span>
                  <span className="text-sm font-bold">قالب الرسائل الجماعية المخصص (رسالة مخصصة)</span>
                </div>
                <Badge className="text-[10px] bg-secondary/20 text-secondary-foreground">MARKETING — تسويقي</Badge>
              </div>

              <p className="text-xs text-muted-foreground">
                <strong>يُستخدم عند:</strong> إنشاء حملة &quot;رسالة مخصصة&quot; — المستلمون خارج النافذة يتلقون هذا القالب بدلاً من نص الرسالة.
              </p>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                <GuideField label="الاسم في Meta" value="broadcast_promo_v1" />
                <GuideField label="الفئة" value="Marketing (تسويقي)" />
                <GuideField label="اللغة" value="Arabic (ar)" />
              </div>

              <div className="rounded-lg border border-success/30 bg-success/5 p-3">
                <p className="text-[10px] font-bold text-success mb-1.5">📋 النص الأساسي (Body) — انسخه كاملاً:</p>
                <code className="text-xs bg-card text-card-foreground  px-3 py-2 rounded block font-mono whitespace-pre-wrap border" dir="rtl">{"مرحباً {{1}} 👋\n\n{{2}}\n\nلا تفوت الفرصة — العرض متاح لفترة محدودة! ✨"}</code>
              </div>

              <div className="rounded-lg bg-muted/50 p-2.5 space-y-1">
                <p className="text-[10px] font-bold text-muted-foreground">أمثلة المتغيرات (مطلوبة عند إرسال القالب لـ Meta للمراجعة):</p>
                <div className="grid grid-cols-2 gap-1.5 text-[10px]">
                  <div className="bg-background rounded px-2 py-1 border font-mono">{"{{1}}"} = <span className="text-muted-foreground">أحمد</span></div>
                  <div className="bg-background rounded px-2 py-1 border font-mono">{"{{2}}"} = <span className="text-muted-foreground">عطر العود الفاخر بخصم 30%!</span></div>
                </div>
              </div>

              <div className="text-[10px] bg-primary/5 dark:bg-primary/10 rounded p-2 border border-primary/20 space-y-0.5">
                <p className="font-bold text-primary">⚙️ ربط المتغيرات في معالج الرسائل الجماعية:</p>
                <p className="text-primary">{"{{1}}"} ← اختر &quot;🧑 اسم العميل&quot; (يُعبأ تلقائياً لكل مستلم)</p>
                <p className="text-primary">{"{{2}}"} ← اختر &quot;📝 نص الرسالة&quot; (النص الذي كتبته في الحملة)</p>
                <p className="text-primary/70">يمكنك عكس الترتيب أو استخدام &quot;قيمة مخصصة&quot; لأي متغير حسب تصميمك</p>
              </div>
            </div>

            {/* ━━━ TEMPLATE 2: Product Broadcast ━━━ */}
            <div className="rounded-lg border-2 border-secondary/40 bg-background p-4 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="w-6 h-6 rounded-full bg-secondary text-secondary-foreground text-xs font-bold flex items-center justify-center">2</span>
                  <span className="text-sm font-bold">قالب بث المنتجات 🛍️</span>
                </div>
                <Badge className="text-[10px] bg-secondary/20 text-secondary-foreground">MARKETING — تسويقي</Badge>
              </div>

              <p className="text-xs text-muted-foreground">
                <strong>يُستخدم عند:</strong> إنشاء حملة &quot;بث منتجات&quot; — النظام يولّد تفاصيل المنتجات تلقائياً من الكتالوج ويضعها في {"{{2}}"}.
              </p>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                <GuideField label="الاسم في Meta" value="product_offer_v1" />
                <GuideField label="الفئة" value="Marketing (تسويقي)" />
                <GuideField label="اللغة" value="Arabic (ar)" />
              </div>

              <div className="rounded-lg border border-success/30 bg-success/5 p-3">
                <p className="text-[10px] font-bold text-success mb-1.5">📋 النص الأساسي (Body) — انسخه كاملاً:</p>
                <code className="text-xs bg-card text-card-foreground  px-3 py-2 rounded block font-mono whitespace-pre-wrap border" dir="rtl">{"مرحباً {{1}} 👋\n\nلدينا عروض مميزة على منتجاتنا! 🛍️\n\n{{2}}\n\nتسوق الآن واستمتع بالعروض الحصرية ✨\nللطلب أو الاستفسار، تواصل معنا مباشرة."}</code>
              </div>

              <div className="rounded-lg bg-muted/50 p-2.5 space-y-1">
                <p className="text-[10px] font-bold text-muted-foreground">أمثلة المتغيرات للمراجعة:</p>
                <div className="grid grid-cols-1 gap-1.5 text-[10px]">
                  <div className="bg-background rounded px-2 py-1 border font-mono">{"{{1}}"} = <span className="text-muted-foreground">أحمد</span></div>
                  <div className="bg-background rounded px-2 py-1 border font-mono">{"{{2}}"} = <span className="text-muted-foreground">🛍️ *عطر العود الفاخر*{"\n"}💰 150 ريال{"\n"}━━━━{"\n"}🛍️ *كريم الترطيب*{"\n"}💰 ~80~ 60 ريال 🏷️</span></div>
                </div>
              </div>

              <div className="text-[10px] bg-blue-50 dark:bg-blue-950/20 rounded p-2 border border-blue-200 space-y-0.5">
                <p className="font-bold text-blue-700">⚙️ ربط المتغيرات في معالج الرسائل الجماعية:</p>
                <p className="text-blue-600">{"{{1}}"} ← اختر &quot;🧑 اسم العميل&quot;</p>
                <p className="text-blue-600">{"{{2}}"} ← اختر &quot;🛍️ تفاصيل المنتجات (من الكتالوج)&quot; — يُملأ تلقائياً بأسماء وأسعار ووصف المنتجات المختارة</p>
              </div>
            </div>

            {/* ━━━ TEMPLATE 3: Service Broadcast ━━━ */}
            <div className="rounded-lg border-2 border-secondary/40 bg-background p-4 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="w-6 h-6 rounded-full bg-secondary text-secondary-foreground text-xs font-bold flex items-center justify-center">3</span>
                  <span className="text-sm font-bold">قالب إعلان الخدمات 📋</span>
                </div>
                <Badge className="text-[10px] bg-secondary/20 text-secondary-foreground">MARKETING — تسويقي</Badge>
              </div>

              <p className="text-xs text-muted-foreground">
                <strong>يُستخدم عند:</strong> إنشاء حملة &quot;إعلان خدمات&quot; — النظام يولّد تفاصيل الخدمات تلقائياً من الكتالوج ويضعها في {"{{2}}"}.
              </p>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                <GuideField label="الاسم في Meta" value="service_announcement_v1" />
                <GuideField label="الفئة" value="Marketing (تسويقي)" />
                <GuideField label="اللغة" value="Arabic (ar)" />
              </div>

              <div className="rounded-lg border border-success/30 bg-success/5 p-3">
                <p className="text-[10px] font-bold text-success mb-1.5">📋 النص الأساسي (Body) — انسخه كاملاً:</p>
                <code className="text-xs bg-card text-card-foreground  px-3 py-2 rounded block font-mono whitespace-pre-wrap border" dir="rtl">{"مرحباً {{1}}\n\nنود إعلامك بخدماتنا المتاحة! 📋\n\n{{2}}\n\nللحجز أو الاستفسار، تواصل معنا مباشرة.\nيسعدنا خدمتك! 🙏"}</code>
              </div>

              <div className="rounded-lg bg-muted/50 p-2.5 space-y-1">
                <p className="text-[10px] font-bold text-muted-foreground">أمثلة المتغيرات للمراجعة:</p>
                <div className="grid grid-cols-1 gap-1.5 text-[10px]">
                  <div className="bg-background rounded px-2 py-1 border font-mono">{"{{1}}"} = <span className="text-muted-foreground">أحمد</span></div>
                  <div className="bg-background rounded px-2 py-1 border font-mono">{"{{2}}"} = <span className="text-muted-foreground">📋 *استخراج جواز سفر*{"\n"}💰 الرسوم: 300 ريال{"\n"}⏱️ المدة: 5 أيام عمل{"\n"}━━━━{"\n"}📋 *تجديد إقامة*{"\n"}💰 الرسوم: 650 ريال</span></div>
                </div>
              </div>

              <div className="text-[10px] bg-primary/5 dark:bg-primary/10 rounded p-2 border border-primary/20 space-y-0.5">
                <p className="font-bold text-primary">⚙️ ربط المتغيرات في معالج الرسائل الجماعية:</p>
                <p className="text-primary">{"{{1}}"} ← اختر &quot;🧑 اسم العميل&quot;</p>
                <p className="text-primary">{"{{2}}"} ← اختر &quot;📋 تفاصيل الخدمات (من الكتالوج)&quot; — يُملأ تلقائياً بأسماء ورسوم ومدة الخدمات المختارة</p>
              </div>
            </div>

            {/* ━━━ TEMPLATE 4: Conversation Re-engage ━━━ */}
            <div className="rounded-lg border-2 border-primary/40 bg-background p-4 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="w-6 h-6 rounded-full bg-primary text-primary-foreground text-xs font-bold flex items-center justify-center">4</span>
                  <span className="text-sm font-bold">قالب إعادة التواصل (المحادثات) 💬</span>
                </div>
                <Badge className="text-[10px] bg-primary/20 text-primary">UTILITY — خدمي</Badge>
              </div>

              <p className="text-xs text-muted-foreground">
                <strong>يُستخدم عند:</strong> تولي الوكيل محادثة والنافذة مغلقة (24 ساعة منتهية) — يُرسل هذا القالب لإعادة فتح المحادثة.
                بمجرد رد العميل، تُفتح نافذة جديدة ويمكن الإرسال مجاناً.
              </p>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                <GuideField label="الاسم في Meta" value="support_followup_v1" />
                <GuideField label="الفئة" value="Utility (خدمي)" />
                <GuideField label="اللغة" value="Arabic (ar)" />
              </div>

              <div className="rounded-lg border border-success/30 bg-success/5 p-3">
                <p className="text-[10px] font-bold text-success mb-1.5">📋 النص الأساسي (Body) — انسخه كاملاً:</p>
                <code className="text-xs bg-card text-card-foreground  px-3 py-2 rounded block font-mono whitespace-pre-wrap border" dir="rtl">{"مرحباً {{1}}، لديك رسالة جديدة من فريق الدعم بخصوص استفسارك.\n\nيرجى الرد على هذه الرسالة لمتابعة المحادثة. 🙏"}</code>
              </div>

              <div className="rounded-lg bg-muted/50 p-2.5 space-y-1">
                <p className="text-[10px] font-bold text-muted-foreground">أمثلة المتغيرات للمراجعة:</p>
                <div className="grid grid-cols-1 gap-1.5 text-[10px]">
                  <div className="bg-background rounded px-2 py-1 border font-mono">{"{{1}}"} = <span className="text-muted-foreground">أحمد</span></div>
                </div>
              </div>

              <div className="text-[10px] bg-primary/5 dark:bg-primary/10 rounded p-2 border border-primary/20 space-y-0.5">
                <p className="font-bold text-primary">⚙️ كيف يعمل:</p>
                <p className="text-primary">{"{{1}}"} يُعبأ تلقائياً باسم العميل — لا حاجة لربط متغيرات يدوياً</p>
                <p className="text-primary/70">هذا القالب يظهر تلقائياً عند تولي محادثة بنافذة منتهية في صفحة &quot;إدارة المحادثات&quot;</p>
              </div>
            </div>

          </div>
        </div>

        {/* ============================================= */}
        {/* REMAINING STEPS */}
        {/* ============================================= */}

        <GuideStep
          number={2}
          title="أضف أمثلة المتغيرات وأرسل للمراجعة"
          description="عند إنشاء كل قالب، Meta يطلب أمثلة للمتغيرات. استخدم الأمثلة المذكورة أعلاه لكل قالب. بعد الإرسال، انتظر موافقة Meta (عادة خلال دقائق إلى ساعات)."
        />

        <GuideStep
          number={3}
          title='زامن القوالب — اضغط "مزامنة من Meta"'
          description='بعد موافقة Meta على القوالب: ارجع لهذه الصفحة واضغط زر "مزامنة من Meta" ↑. القوالب ستظهر في القائمة أدناه بحالة "معتمد" ✅.'
        />

        <GuideStep
          number={4}
          title="استخدم القوالب في الرسائل الجماعية والمحادثات"
          description=""
        >
          <div className="space-y-1.5 mt-1 text-xs text-muted-foreground">
            <p><strong>الرسائل الجماعية الجماعي:</strong> عند إنشاء حملة جديدة ← خطوة الرسالة ← قسم &quot;قالب واتساب&quot; ← اختر القالب المناسب لنوع حملتك ← اربط المتغيرات بالبيانات المطلوبة.</p>
            <p><strong>المحادثات:</strong> عند تولي محادثة والنافذة مغلقة ← قالب إعادة التواصل يظهر تلقائياً ← اضغط لإرساله.</p>
            <p className="text-[10px] text-primary font-medium">💡 ترتيب المتغيرات مرن: يمكنك تخصيص أي مصدر بيانات لأي رقم متغير {"{{N}}"} حسب تصميم قالبك في Meta.</p>
          </div>
        </GuideStep>

        {/* ============================================= */}
        {/* FLOW DIAGRAM */}
        {/* ============================================= */}

        <div className="rounded-lg border bg-background p-4 space-y-4">
          <p className="text-xs font-semibold flex items-center gap-1.5">
            <Send className="h-3.5 w-3.5" />
            كيف يعمل الإرسال — لكل نوع حملة
          </p>

          <div className="space-y-3">
            <div className="rounded-lg border bg-muted/30 p-3 space-y-1.5">
              <p className="text-xs font-semibold text-primary">📝 رسالة مخصصة</p>
              <div className="text-[11px] text-muted-foreground space-y-1">
                <FlowStep step="→" text="عميل تواصل خلال 24 ساعة ← يتلقى نص رسالتك المخصصة (مجاناً)" />
                <FlowStep step="→" text="عميل لم يتواصل + اخترت قالب broadcast_promo_v1 ← يتلقى القالب (مدفوع ~0.14 ر.س)" />
                <FlowStep step="→" text="عميل لم يتواصل + بدون قالب ← يتم تخطيه ⚠️" />
              </div>
            </div>

            <div className="rounded-lg border bg-muted/30 p-3 space-y-1.5">
              <p className="text-xs font-semibold text-primary">🛍️ بث منتجات</p>
              <div className="text-[11px] text-muted-foreground space-y-1">
                <FlowStep step="→" text="عميل تواصل خلال 24 ساعة ← يتلقى رسالة المنتجات المُنشأة تلقائياً من الكتالوج (مجاناً)" />
                <FlowStep step="→" text="عميل لم يتواصل + اخترت قالب product_offer_v1 ← يتلقى القالب مع تفاصيل المنتجات في {{2}} (مدفوع)" />
                <FlowStep step="→" text="عميل لم يتواصل + بدون قالب ← يتم تخطيه ⚠️" />
              </div>
            </div>

            <div className="rounded-lg border bg-muted/30 p-3 space-y-1.5">
              <p className="text-xs font-semibold text-primary">📋 إعلان خدمات</p>
              <div className="text-[11px] text-muted-foreground space-y-1">
                <FlowStep step="→" text="عميل تواصل خلال 24 ساعة ← يتلقى رسالة الخدمات المُنشأة تلقائياً (مجاناً)" />
                <FlowStep step="→" text="عميل لم يتواصل + اخترت قالب service_announcement_v1 ← يتلقى القالب مع تفاصيل الخدمات (مدفوع)" />
                <FlowStep step="→" text="عميل لم يتواصل + بدون قالب ← يتم تخطيه ⚠️" />
              </div>
            </div>

            <div className="rounded-lg border bg-muted/30 p-3 space-y-1.5">
              <p className="text-xs font-semibold text-primary">💬 تولي محادثة (وكيل الدعم)</p>
              <div className="text-[11px] text-muted-foreground space-y-1">
                <FlowStep step="→" text="نافذة مفتوحة ← الوكيل يكتب ويرسل مباشرة (مجاناً)" />
                <FlowStep step="→" text="نافذة مغلقة ← يظهر قالب support_followup_v1 تلقائياً ← الوكيل يرسله ← العميل يرد ← تُفتح نافذة جديدة" />
              </div>
            </div>
          </div>
        </div>

        {/* ============================================= */}
        {/* FAQ — COMMON CONFUSION */}
        {/* ============================================= */}

        <div className="rounded-lg border bg-background p-4 space-y-3">
          <p className="text-xs font-semibold flex items-center gap-1.5">
            <HelpCircle className="h-3.5 w-3.5" />
            أسئلة شائعة
          </p>

          <div className="space-y-2.5 text-xs">
            <div>
              <p className="font-semibold text-foreground">ما الفرق بين &quot;نافذة مفتوحة&quot; و&quot;نافذة مغلقة&quot;؟</p>
              <p className="text-muted-foreground mt-0.5">إذا تواصل العميل معك (أرسل رسالة) خلال آخر 24 ساعة، النافذة مفتوحة ويمكنك إرسال أي نص مجاناً. إذا مرت 24 ساعة بدون رسالة منه، النافذة مغلقة ويجب استخدام قالب معتمد (رسالة مدفوعة).</p>
            </div>

            <div>
              <p className="font-semibold text-foreground">هل القالب إلزامي للبث؟</p>
              <p className="text-muted-foreground mt-0.5">لا — القالب اختياري. لكن بدونه، المستلمون ذوو النافذة المغلقة سيتم تخطيهم. إذا أردت الوصول لـ 100% من القائمة، اختر قالباً.</p>
            </div>

            <div>
              <p className="font-semibold text-foreground">هل يمكنني تغيير ترتيب المتغيرات؟</p>
              <p className="text-muted-foreground mt-0.5">نعم! عند اختيار القالب في معالج الرسائل الجماعية، كل متغير {"{{N}}"} له قائمة منسدلة لاختيار مصدر البيانات. يمكنك وضع اسم العميل في {"{{2}}"} وتفاصيل المنتجات في {"{{1}}"} حسب تصميمك للقالب في Meta.</p>
            </div>

            <div>
              <p className="font-semibold text-foreground">ماذا يحدث إذا كان القالب يحتوي {"{{2}}"} لكنني في وضع &quot;رسالة مخصصة&quot;؟</p>
              <p className="text-muted-foreground mt-0.5">في وضع الرسالة المخصصة، {"{{2}}"} يمكن ربطه بـ &quot;نص الرسالة&quot; أو &quot;قيمة مخصصة&quot;. إذا تركته بدون مصدر، سيتم ملؤه تلقائياً بنص الرسالة.</p>
            </div>

            <div>
              <p className="font-semibold text-foreground">كم تكلفة رسائل القوالب؟</p>
              <p className="text-muted-foreground mt-0.5">تعتمد على البلد والفئة. في السعودية: ~0.14 ر.س للتسويقية (Marketing)، ~0.07 ر.س للخدمية (Utility). التكلفة تظهر في صفحة المراجعة قبل الإرسال.</p>
            </div>

            <div>
              <p className="font-semibold text-foreground">مزود WAHA — هل يدعم القوالب؟</p>
              <p className="text-muted-foreground mt-0.5">لا. إرسال القوالب يتطلب Meta Cloud API. إذا كنت تستخدم WAHA فقط، المستلمون خارج النافذة سيتم تخطيهم.</p>
            </div>
          </div>
        </div>

        {/* ============================================= */}
        {/* IMPORTANT NOTES */}
        {/* ============================================= */}

        {/* ============================================= */}
        {/* MARKETING TEMPLATE LIMITS WARNING */}
        {/* ============================================= */}

        <div className="rounded-lg border-2 border-red-300 bg-red-50/50 dark:bg-red-950/10 p-4 space-y-3">
          <p className="text-sm font-bold text-red-700 flex items-center gap-2">
            <AlertCircle className="h-4 w-4" />
            تحذير مهم: قيود قوالب التسويق (Marketing Templates)
          </p>
          
          <div className="text-xs text-red-700/90 space-y-2">
            <p>
              <strong>واتساب يفرض حدوداً على عدد الرسائل التسويقية</strong> التي يمكن لكل مستخدم استلامها من جميع الأعمال التجارية مجتمعة.
              هذه الحدود تُحدد بناءً على سلوك المستخدم وتفاعله مع الرسائل التسويقية.
            </p>
            
            <div className="bg-red-100/50 dark:bg-red-900/20 rounded p-2.5 space-y-1.5">
              <p className="font-semibold">ماذا يحدث عند تجاوز الحد؟</p>
              <ul className="list-disc list-inside space-y-0.5 text-red-600/90">
                <li>Meta API تُرجع <code className="bg-red-200/50 px-1 rounded">status=200</code> و <code className="bg-red-200/50 px-1 rounded">message_status=accepted</code></li>
                <li>الرسالة تظهر كـ &quot;مُرسلة بنجاح&quot; في النظام</li>
                <li>لكن الرسالة <strong>لن تُسلَّم فعلياً</strong> للمستلم</li>
                <li>Meta لا تُعلم المرسل بسبب الخصوصية</li>
              </ul>
            </div>

            <div className="bg-green-100/50 dark:bg-green-900/20 rounded p-2.5 space-y-1.5 border border-green-300">
              <p className="font-semibold text-green-700">الحل: استخدم قوالب Utility (خدمية) للرسائل المهمة</p>
              <ul className="list-disc list-inside space-y-0.5 text-green-600/90">
                <li>قوالب Utility <strong>لا تخضع</strong> لحدود الرسائل التسويقية</li>
                <li>مناسبة للإشعارات والتحديثات والرسائل المهمة</li>
                <li>تكلفة أقل (~50% من قوالب Marketing)</li>
                <li>قالب <code className="bg-green-200/50 px-1 rounded">support_followup_v1</code> أعلاه هو مثال على قالب Utility</li>
              </ul>
            </div>

            <p className="text-[10px] text-red-600/70">
              📖 للمزيد: 
              <a 
                href="https://developers.facebook.com/docs/whatsapp/cloud-api/guides/send-message-templates" 
                target="_blank" 
                rel="noopener noreferrer"
                className="underline hover:text-red-700"
              >
                Meta Documentation: Per-user Marketing Template Limits
              </a>
            </p>
          </div>
        </div>

        <div className="rounded-lg border border-amber-200 bg-amber-50/50 dark:bg-amber-950/10 p-3">
          <p className="text-xs font-semibold text-amber-700 mb-2 flex items-center gap-1.5">
            <AlertCircle className="h-3.5 w-3.5" />
            ملاحظات مهمة
          </p>
          <ul className="text-[11px] text-amber-700/80 space-y-1 list-disc list-inside">
            <li>القوالب تُنشأ وتُعتمد في Meta Business Manager فقط — النظام يزامن ويستخدم تلقائياً</li>
            <li>بعد إنشاء القالب في Meta، يجب الضغط على &quot;مزامنة من Meta&quot; هنا ليظهر في النظام</li>
            <li>كل لغة تُعد كقالب منفصل — إذا جمهورك يتحدث الإنجليزية أيضاً، أنشئ نسخة English</li>
            <li>القوالب التسويقية (Marketing) للبث والعروض — القوالب الخدمية (Utility) للمحادثات والإشعارات</li>
            <li>قوالب المصادقة (Authentication) غير مدعومة في الرسائل الجماعية أو المحادثات</li>
            <li>إذا تم رفض القالب من Meta: عدّل المحتوى وأعد الإرسال — تجنب المحتوى الترويجي المبالغ فيه</li>
          </ul>
        </div>
      </CardContent>
    </Card>
  )
}

function GuideStep({ number, title, description, link, linkText, children }: {
  number: number; title: string; description: string;
  link?: string; linkText?: string; children?: React.ReactNode
}) {
  return (
    <div className="flex gap-3">
      <div className="shrink-0 w-7 h-7 rounded-full bg-blue-100 dark:bg-blue-900/40 text-blue-700 dark:text-blue-300 flex items-center justify-center text-xs font-bold">
        {number}
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-semibold">{title}</p>
        <p className="text-xs text-muted-foreground mt-0.5">{description}</p>
        {link && (
          <a href={link} target="_blank" rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-xs text-blue-600 hover:underline mt-1">
            <ExternalLink className="h-3 w-3" />{linkText || link}
          </a>
        )}
        {children}
      </div>
    </div>
  )
}

function GuideField({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-background rounded px-2.5 py-1.5 border">
      <span className="text-[10px] font-semibold text-muted-foreground">{label}</span>
      <p className="text-xs">{value}</p>
    </div>
  )
}

function FlowStep({ step, text }: { step: string; text: string }) {
  return (
    <div className="flex items-start gap-2">
      <span className="shrink-0 text-[10px] font-mono bg-muted px-1.5 py-0.5 rounded">{step}</span>
      <span>{text}</span>
    </div>
  )
}
