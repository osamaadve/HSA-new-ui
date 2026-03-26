"use client"

import { useState, useEffect, useCallback } from "react"
import { useForm, type Resolver } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { Tenant } from "@/lib/types/tenant"
import { tenantAiLimitsSchema, type TenantAiLimitsFormValues } from "@/lib/validations/ai-settings"
import { useAdminPermissions } from "@/lib/hooks/use-admin-permissions"
import { Button } from "@/components/ui/button"
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Switch } from "@/components/ui/switch"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Progress } from "@/components/ui/progress"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select"
import {
    Loader2,
    Save,
    RotateCcw,
    AlertCircle,
    Zap,
    MessageSquare,
    Clock,
    Brain,
    Shield,
    BarChart3,
    Settings2,
    TrendingUp,
    Coins,
    Calendar,
    Ban,
    CheckCircle,
    Activity,
    AlertTriangle,
    Eye,
    Server,
    ToggleLeft,
    Hash,
    Gauge,
} from "lucide-react"
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
    AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Calendar as CalendarComponent } from "@/components/ui/calendar"
import { format } from "date-fns"
import { ar } from "date-fns/locale"
import { useToast } from "@/components/ui/use-toast"

interface AILimitsTabProps {
    tenant: Tenant
}

// Type for tracking which fields are overridden vs tier defaults
type OverrideStatus = {
    [K in keyof TenantAILimits]?: boolean
}

interface TenantAILimits {
    subscriptionTier: string
    // Quotas
    messagesPerDay: number | null
    messagesPerMonth: number | null
    aiTokensPerMonth: number | null
    // Rate limits
    messagesPerMinute: number
    messagesPerHour: number
    cooldownAfterLimitSeconds: number
    contactMessagesPerDay: number
    // Model settings
    primaryAiProvider: string
    fallbackEnabled: boolean
    modelTemperature: number
    maxResponseTokens: number
    maxInputMessageLength: number
    // Model names
    geminiModel: string
    groqModel: string
    openaiModel: string
    anthropicModel: string
    embeddingModel: string
    embeddingProvider: string
    fallbackProviderOrder: string[]
    // System prompt
    baseSystemPrompt: string | null
    systemPromptLanguage: string
    // Task temperatures
    classificationTemperature: number
    summarizationTemperature: number
    analysisTemperature: number
    // Task max tokens
    classificationMaxTokens: number
    summarizationMaxTokens: number
    analysisMaxTokens: number
    // Retry & Failover
    maxRetries: number
    initialRetryDelayMs: number
    keyCooldownMs: number
    // Context & History
    maxHistoryMessages: number
    maxContextChars: number
    maxMessagesPerSession: number
    maxHistoryCharsPerMessage: number
    recentMessagesToKeep: number
    charsPerToken: number
    // Smart Context
    maxRelevantOlderMessages: number
    relevanceThreshold: number
    // Cache TTLs
    summaryCacheTtlMs: number
    categoryCacheTtlMs: number
    entityCacheTtlMs: number
    stateCacheTtlMs: number
    profileCacheTtlMs: number
    problemCacheTtlMs: number
    intentCacheTtlMs: number
    examplesCacheTtlMs: number
    businessHoursCacheTtlMs: number
    servicesCacheTtlMs: number
    districtsCacheTtlMs: number
    productsCacheTtlMs: number
    multiProblemCacheTtlMs: number
    // Features (16 original)
    enableConversationState: boolean
    enableMultiProblemDetection: boolean
    enableProblemRefinement: boolean
    enableEntityExtraction: boolean
    enableIntentClassification: boolean
    enableFewShotLearning: boolean
    enableSmartContext: boolean
    enableDuplicateDetection: boolean
    enableStructuredOutput: boolean
    enableServices: boolean
    enableConversationSummary: boolean
    enableCustomerProfile: boolean
    enableBusinessHoursContext: boolean
    enableKnowledgeBase: boolean
    enableTicketCreation: boolean
    enableHumanHandoff: boolean
    // Features (4 new context toggles)
    enableCategoryContext: boolean
    enableServiceContext: boolean
    enableDistrictContext: boolean
    enableProductContext: boolean
    // KB search
    kbMatchCount: number
    kbMatchThreshold: number
    // Duplicate detection
    duplicateCheckHoursBack: number
    duplicateSimilarityThreshold: number
    duplicateBlockThreshold: number
    duplicateBlockHours: number
    // Context display limits
    maxServicesInContext: number
    maxDistrictsInContext: number
    maxProductCategoriesInContext: number
    maxProductsPerCategoryInContext: number
    customerProfileTicketLimit: number
    // Other config
    summaryMaxChars: number
    embeddingMaxInputChars: number
    multiProblemConfidenceThreshold: number
    minMessagesForTicketAnalysis: number
    // Safety
    contentFilterLevel: string
    autoEscalateAfterTurns: number | null
    escalateOnNegativeSentiment: boolean
    // Channels
    allowedChannels: string[]
    maxChannels: number
    // Status
    aiEnabled: boolean
    suspendedUntil: string | null
    suspensionReason: string | null
    useOwnApiKeys: boolean
    // Usage tracking - preserved during resets
    usage: {
        messagesToday: number
        messagesThisMonth: number
        tokensThisMonth: number
        lastDailyReset: string | null
        lastMonthlyReset: string | null
        totalMessagesAllTime: number
        totalTokensAllTime: number
        totalSessionsAllTime: number
        totalTicketsCreated: number
        totalEscalations: number
    }
    // Indicates which fields are tenant overrides vs tier defaults
    _overrides?: OverrideStatus
}

const TIER_COLOR_MAP: Record<string, string> = {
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

export function AILimitsTab({ tenant }: AILimitsTabProps) {
    const { toast } = useToast()
    const { hasPermission } = useAdminPermissions()
    const canEdit = hasPermission('tenant_settings.ai_limits_edit')
    const [loading, setLoading] = useState(true)
    const [saving, setSaving] = useState(false)
    const [limits, setLimits] = useState<TenantAILimits | null>(null)
    const [suspendDate, setSuspendDate] = useState<Date | undefined>(undefined)
    const [suspendReason, setSuspendReason] = useState("")
    const [showSuspendDialog, setShowSuspendDialog] = useState(false)
    const [showResetDialog, setShowResetDialog] = useState(false)
    const [resetWithUsage, setResetWithUsage] = useState(false)
    const [tierMeta, setTierMeta] = useState<{ displayNameAr: string; color: string } | null>(null)

    // react-hook-form with zod validation — only dirty fields are sent to API
    const form = useForm<TenantAiLimitsFormValues>({
        resolver: zodResolver(tenantAiLimitsSchema) as Resolver<TenantAiLimitsFormValues>,
        defaultValues: {},
    })
    const { setValue, watch, formState: { isDirty, dirtyFields }, reset: resetForm } = form

    const fetchLimits = useCallback(async () => {
        try {
            setLoading(true)
            const response = await fetch(`/api/tenants/${tenant.id}/ai-limits`)
            if (!response.ok) throw new Error("Failed to fetch")
            const data = await response.json()
            setLimits(data.limits)
            resetForm({}) // Reset form to clean state (no dirty fields)
        } catch {
            toast({
                title: "خطأ",
                description: "فشل في تحميل حدود الذكاء الاصطناعي",
                variant: "destructive",
            })
        } finally {
            setLoading(false)
        }
    }, [tenant.id, toast, resetForm])

    useEffect(() => {
        fetchLimits()
    }, [fetchLimits])

    // Load tier metadata for colored badge
    useEffect(() => {
        fetch('/api/admin/ai-settings/subscription-tiers/manage')
            .then(res => res.ok ? res.json() : { tiers: [] })
            .then(data => {
                if (limits?.subscriptionTier) {
                    const meta = (data.tiers || []).find((t: { tier: string }) => t.tier === limits.subscriptionTier)
                    if (meta) setTierMeta({ displayNameAr: meta.displayNameAr, color: meta.color })
                }
            })
            .catch(() => {})
    }, [limits?.subscriptionTier])

    // Cross-field consistency validation against merged effective values
    const validateCrossFieldConsistency = (eff: Record<string, unknown>): string[] => {
        const errors: string[] = []
        const n = (v: unknown) => (v !== null && v !== undefined ? Number(v) : null)

        const daily = n(eff.messagesPerDay)
        const monthly = n(eff.messagesPerMonth)
        const perMin = n(eff.messagesPerMinute)
        const perHour = n(eff.messagesPerHour)
        const recentKeep = n(eff.recentMessagesToKeep)
        const maxHistory = n(eff.maxHistoryMessages)
        const olderMsgs = n(eff.maxRelevantOlderMessages)
        const simThreshold = n(eff.duplicateSimilarityThreshold)
        const blockThreshold = n(eff.duplicateBlockThreshold)
        const classTokens = n(eff.classificationMaxTokens)
        const sumTokens = n(eff.summarizationMaxTokens)
        const analysisTokens = n(eff.analysisMaxTokens)
        const maxRespTokens = n(eff.maxResponseTokens)
        const summaryChars = n(eff.summaryMaxChars)
        const maxCtxChars = n(eff.maxContextChars)
        const histCharsPerMsg = n(eff.maxHistoryCharsPerMessage)
        const contactDaily = n(eff.contactMessagesPerDay)

        if (daily !== null && monthly !== null && daily > monthly)
            errors.push("الحد اليومي للرسائل لا يمكن أن يتجاوز الحد الشهري")

        if (perMin !== null && perHour !== null && perMin > perHour)
            errors.push("الحد في الدقيقة لا يمكن أن يتجاوز الحد في الساعة")

        if (daily !== null && contactDaily !== null && contactDaily > daily)
            errors.push("الحد اليومي لرسائل جهة الاتصال لا يمكن أن يتجاوز الحد اليومي الإجمالي")

        if (recentKeep !== null && maxHistory !== null && recentKeep > maxHistory)
            errors.push("عدد الرسائل الحديثة المحفوظة لا يمكن أن يتجاوز الحد الأقصى لرسائل التاريخ")

        if (olderMsgs !== null && maxHistory !== null && olderMsgs > maxHistory)
            errors.push("عدد الرسائل القديمة المرتبطة لا يمكن أن يتجاوز الحد الأقصى لرسائل التاريخ")

        if (simThreshold !== null && blockThreshold !== null && simThreshold > blockThreshold)
            errors.push("عتبة التشابه يجب أن تكون أقل من أو تساوي عتبة الحظر")

        if (classTokens !== null && maxRespTokens !== null && classTokens > maxRespTokens)
            errors.push("توكنات التصنيف لا يمكن أن تتجاوز الحد الأقصى لتوكنات الرد")

        if (sumTokens !== null && maxRespTokens !== null && sumTokens > maxRespTokens)
            errors.push("توكنات التلخيص لا يمكن أن تتجاوز الحد الأقصى لتوكنات الرد")

        if (analysisTokens !== null && maxRespTokens !== null && analysisTokens > maxRespTokens)
            errors.push("توكنات التحليل لا يمكن أن تتجاوز الحد الأقصى لتوكنات الرد")

        if (summaryChars !== null && maxCtxChars !== null && summaryChars > maxCtxChars)
            errors.push("الحد الأقصى لأحرف الملخص لا يمكن أن يتجاوز أقصى أحرف السياق")

        if (histCharsPerMsg !== null && maxCtxChars !== null && histCharsPerMsg > maxCtxChars)
            errors.push("الحد الأقصى لأحرف الرسالة في التاريخ لا يمكن أن يتجاوز أقصى أحرف السياق")

        return errors
    }

    const handleSave = async () => {
        // Extract only dirty (changed) fields to send as overrides
        const allValues = form.getValues()
        const dirtyData: Record<string, unknown> = {}
        for (const key of Object.keys(dirtyFields)) {
            dirtyData[key] = (allValues as Record<string, unknown>)[key]
        }
        if (Object.keys(dirtyData).length === 0) return

        // Validate individual field constraints
        const validation = tenantAiLimitsSchema.safeParse(dirtyData)
        if (!validation.success) {
            const firstError = validation.error.errors[0]
            toast({
                title: "خطأ في التحقق",
                description: `${firstError.path.join('.')}: ${firstError.message}`,
                variant: "destructive",
            })
            return
        }

        // Validate cross-field consistency against merged effective values (dirty + server)
        const effectiveValues = { ...(limits as unknown as Record<string, unknown>), ...dirtyData }
        const consistencyErrors = validateCrossFieldConsistency(effectiveValues)
        if (consistencyErrors.length > 0) {
            toast({
                title: "قيم غير متسقة",
                description: consistencyErrors.join(" | "),
                variant: "destructive",
            })
            return
        }

        setSaving(true)
        try {
            const response = await fetch(`/api/tenants/${tenant.id}/ai-limits`, {
                method: "PUT",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(dirtyData),
            })

            if (!response.ok) throw new Error("Failed to save")

            toast({
                title: "تم الحفظ",
                description: "تم حفظ حدود الذكاء الاصطناعي بنجاح",
            })

            await fetchLimits()
        } catch {
            toast({
                title: "خطأ",
                description: "فشل في حفظ الحدود",
                variant: "destructive",
            })
        } finally {
            setSaving(false)
        }
    }

    const handleReset = async (resetUsage = false) => {
        setSaving(true)
        try {
            const response = await fetch(`/api/tenants/${tenant.id}/ai-limits`, {
                method: "DELETE",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    _operation: "reset",
                    _resetType: resetUsage ? "all" : "overrides_only",
                    _resetUsage: resetUsage
                }),
            })

            if (!response.ok) throw new Error("Failed to reset")

            toast({
                title: "تمت الإعادة",
                description: resetUsage 
                    ? "تمت إعادة الحدود والعدادات للإعدادات الافتراضية" 
                    : "تمت إعادة الحدود للإعدادات الافتراضية (المحافظة على الاستخدام)",
            })

            await fetchLimits()
        } catch {
            toast({
                title: "خطأ",
                description: "فشل في إعادة الحدود",
                variant: "destructive",
            })
        } finally {
            setSaving(false)
            setShowResetDialog(false)
        }
    }

    const handleClearField = async (fieldName: string) => {
        setSaving(true)
        try {
            const response = await fetch(`/api/tenants/${tenant.id}/ai-limits`, {
                method: "PUT",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    _operation: "clear_fields",
                    _fields: [fieldName]
                }),
            })

            if (!response.ok) throw new Error("Failed to clear field")

            toast({
                title: "تمت الإعادة",
                description: "تم إعادة الحقل للقيمة الافتراضية",
            })

            await fetchLimits()
        } catch {
            toast({
                title: "خطأ",
                description: "فشل في إعادة الحقل",
                variant: "destructive",
            })
        } finally {
            setSaving(false)
        }
    }

    const handleResetUsage = async (type: 'daily' | 'monthly') => {
        setSaving(true)
        try {
            const response = await fetch(`/api/tenants/${tenant.id}/ai-limits/usage`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ action: type === 'daily' ? 'reset_daily' : 'reset_monthly' }),
            })

            if (!response.ok) throw new Error("Failed to reset usage")

            toast({
                title: "تم إعادة العداد",
                description: type === 'daily' ? "تم إعادة عداد اليوم" : "تم إعادة عداد الشهر",
            })

            await fetchLimits()
        } catch {
            toast({
                title: "خطأ",
                description: "فشل في إعادة العداد",
                variant: "destructive",
            })
        } finally {
            setSaving(false)
        }
    }

    const handleSuspend = async () => {
        if (!suspendDate) return
        
        setSaving(true)
        try {
            const response = await fetch(`/api/tenants/${tenant.id}/ai-limits/suspend`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    suspendedUntil: suspendDate.toISOString(),
                    reason: suspendReason || null,
                }),
            })

            if (!response.ok) throw new Error("Failed to suspend")

            toast({
                title: "تم التعليق",
                description: `تم تعليق AI حتى ${format(suspendDate, 'PPP', { locale: ar })}`,
            })

            setShowSuspendDialog(false)
            setSuspendDate(undefined)
            setSuspendReason("")
            await fetchLimits()
        } catch {
            toast({
                title: "خطأ",
                description: "فشل في تعليق AI",
                variant: "destructive",
            })
        } finally {
            setSaving(false)
        }
    }

    const handleUnsuspend = async () => {
        setSaving(true)
        try {
            const response = await fetch(`/api/tenants/${tenant.id}/ai-limits/unsuspend`, {
                method: "POST",
            })

            if (!response.ok) throw new Error("Failed to unsuspend")

            toast({
                title: "تم إلغاء التعليق",
                description: "تم إعادة تفعيل AI للمستأجر",
            })

            await fetchLimits()
        } catch {
            toast({
                title: "خطأ",
                description: "فشل في إلغاء التعليق",
                variant: "destructive",
            })
        } finally {
            setSaving(false)
        }
    }

    // Form helpers — updateField writes to react-hook-form, getValue reads form value with server fallback
    const updateField = <K extends keyof TenantAILimits>(
        field: K,
        value: TenantAILimits[K]
    ) => {
        setValue(field as string as keyof TenantAiLimitsFormValues, value as never, { shouldDirty: true })
    }

    const getValue = <K extends keyof TenantAILimits>(field: K): TenantAILimits[K] => {
        const formVal = watch(field as string as keyof TenantAiLimitsFormValues)
        return (formVal !== undefined && formVal !== null
            ? formVal
            : limits?.[field]) as TenantAILimits[K]
    }

    const hasChanges = isDirty

    if (loading) {
        return (
            <div className="flex items-center justify-center py-12">
                <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
            </div>
        )
    }

    if (!limits) {
        return (
            <div className="text-center py-12">
                <AlertCircle className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
                <p className="text-muted-foreground">لم يتم العثور على إعدادات الذكاء الاصطناعي</p>
            </div>
        )
    }

    const dailyUsagePercent = limits.messagesPerDay
        ? Math.min(100, (limits.usage.messagesToday / limits.messagesPerDay) * 100)
        : 0
    const monthlyUsagePercent = limits.messagesPerMonth
        ? Math.min(100, (limits.usage.messagesThisMonth / limits.messagesPerMonth) * 100)
        : 0

    // Helper: compute warning level based on usage percentage
    const getUsageLevel = (used: number, limit: number | null): 'ok' | 'warning' | 'danger' | 'unlimited' => {
        if (!limit) return 'unlimited'
        const pct = (used / limit) * 100
        if (pct >= 90) return 'danger'
        if (pct >= 75) return 'warning'
        return 'ok'
    }

    const dailyLevel = getUsageLevel(limits.usage.messagesToday, limits.messagesPerDay)
    const monthlyLevel = getUsageLevel(limits.usage.messagesThisMonth, limits.messagesPerMonth)
    const tokenLevel = getUsageLevel(limits.usage.tokensThisMonth, limits.aiTokensPerMonth)

    // Count enabled features
    const featureKeys = [
        'enableKnowledgeBase', 'enableTicketCreation', 'enableHumanHandoff', 'enableDuplicateDetection',
        'enableEntityExtraction', 'enableConversationState', 'enableProblemRefinement', 'enableConversationSummary',
        'enableMultiProblemDetection', 'enableCustomerProfile', 'enableSmartContext', 'enableCategoryContext',
        'enableServiceContext', 'enableProductContext', 'enableDistrictContext', 'enableBusinessHoursContext',
        'enableIntentClassification', 'enableFewShotLearning', 'enableStructuredOutput', 'enableServices',
    ] as const
    const enabledFeatureCount = featureKeys.filter(k => (limits as unknown as Record<string, boolean>)[k] === true).length

    // Suspension status
    const isSuspended = limits.suspendedUntil && new Date(limits.suspendedUntil) > new Date()

    // Overall health
    const healthStatus = isSuspended ? 'suspended' : !limits.aiEnabled ? 'disabled' : dailyLevel === 'danger' || monthlyLevel === 'danger' || tokenLevel === 'danger' ? 'quota_critical' : dailyLevel === 'warning' || monthlyLevel === 'warning' || tokenLevel === 'warning' ? 'quota_warning' : 'healthy'

    const healthColor: Record<string, string> = {
        healthy: 'text-green-600 bg-green-50 border-green-200',
        quota_warning: 'text-amber-600 bg-amber-50 border-amber-200',
        quota_critical: 'text-red-600 bg-red-50 border-red-200',
        disabled: 'text-gray-600 bg-gray-50 border-gray-200',
        suspended: 'text-red-600 bg-red-50 border-red-200',
    }

    const healthLabel: Record<string, string> = {
        healthy: 'نشط وصحي',
        quota_warning: 'تحذير — اقتراب من الحد',
        quota_critical: 'حرج — قارب على النفاد',
        disabled: 'معطل',
        suspended: 'معلق',
    }

    return (
        <div className="space-y-4">
            {/* Header */}
            <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                    <div className="p-2 rounded-lg bg-gradient-to-br from-violet-500 to-purple-600">
                        <Zap className="h-6 w-6 text-white" />
                    </div>
                    <div>
                        <h2 className="text-lg font-semibold">إدارة الذكاء الاصطناعي</h2>
                        <div className="flex items-center gap-2 text-sm text-muted-foreground">
                            <Badge variant="outline" className={tierMeta ? TIER_COLOR_MAP[tierMeta.color] || '' : ''}>{tierMeta?.displayNameAr || limits.subscriptionTier}</Badge>
                            <Badge variant="outline" className={healthColor[healthStatus]}>
                                {healthStatus === 'healthy' && <CheckCircle className="h-3 w-3 ml-1" />}
                                {healthStatus === 'quota_warning' && <AlertTriangle className="h-3 w-3 ml-1" />}
                                {healthStatus === 'quota_critical' && <AlertCircle className="h-3 w-3 ml-1" />}
                                {healthStatus === 'disabled' && <Ban className="h-3 w-3 ml-1" />}
                                {healthStatus === 'suspended' && <Ban className="h-3 w-3 ml-1" />}
                                {healthLabel[healthStatus]}
                            </Badge>
                        </div>
                    </div>
                </div>
                {canEdit && (
                    <div className="flex gap-2">
                        <Button 
                            variant="outline" 
                            onClick={() => setShowResetDialog(true)} 
                            disabled={saving} 
                            size="sm"
                        >
                            <RotateCcw className="h-4 w-4 ml-2" />
                            إعادة للباقة
                        </Button>
                        <Button onClick={handleSave} disabled={saving || !hasChanges} size="sm">
                            {saving ? <Loader2 className="h-4 w-4 ml-2 animate-spin" /> : <Save className="h-4 w-4 ml-2" />}
                            حفظ التغييرات
                        </Button>
                    </div>
                )}
            </div>

            {/* Inner Tabs */}
            <Tabs defaultValue="usage" className="w-full">
                <TabsList className="grid w-full grid-cols-3">
                    <TabsTrigger value="state" className="flex items-center gap-2">
                        <Eye className="h-4 w-4" />
                        حالة AI
                    </TabsTrigger>
                    <TabsTrigger value="usage" className="flex items-center gap-2">
                        <Activity className="h-4 w-4" />
                        الاستخدام والتنبيهات
                        {(dailyLevel === 'danger' || monthlyLevel === 'danger' || tokenLevel === 'danger') && (
                            <span className="h-2 w-2 rounded-full bg-red-500 animate-pulse" />
                        )}
                    </TabsTrigger>
                    <TabsTrigger value="limits" className="flex items-center gap-2">
                        <Settings2 className="h-4 w-4" />
                        الحدود والإعدادات
                    </TabsTrigger>
                </TabsList>

                {/* ====== TAB 1: AI STATE & MONITORING ====== */}
                <TabsContent value="state" className="space-y-4 mt-4">
                    {/* Quick Status Cards */}
                    <div className="grid gap-4 md:grid-cols-4">
                        <Card className={`border ${isSuspended ? 'border-red-300 bg-red-50/50' : limits.aiEnabled ? 'border-green-200 bg-green-50/50' : 'border-gray-200 bg-gray-50/50'}`}>
                            <CardContent className="pt-4 pb-3">
                                <div className="flex items-center justify-between">
                                    <span className="text-sm font-medium">حالة AI</span>
                                    {isSuspended ? (
                                        <Badge variant="destructive">معلق</Badge>
                                    ) : limits.aiEnabled ? (
                                        <Badge className="bg-green-600">نشط</Badge>
                                    ) : (
                                        <Badge variant="secondary">معطل</Badge>
                                    )}
                                </div>
                                {isSuspended && limits.suspendedUntil && (
                                    <p className="text-xs text-red-600 mt-1">حتى {new Date(limits.suspendedUntil).toLocaleDateString("ar-SA")}</p>
                                )}
                            </CardContent>
                        </Card>

                        <Card>
                            <CardContent className="pt-4 pb-3">
                                <div className="flex items-center justify-between">
                                    <span className="text-sm font-medium">المزود الأساسي</span>
                                    <Badge variant="outline" className="font-mono">
                                        <Server className="h-3 w-3 ml-1" />
                                        {limits.primaryAiProvider}
                                    </Badge>
                                </div>
                                <p className="text-xs text-muted-foreground mt-1">
                                    {limits.fallbackEnabled ? `احتياطي: ${(limits.fallbackProviderOrder || []).join(' → ')}` : 'بدون احتياطي'}
                                </p>
                            </CardContent>
                        </Card>

                        <Card>
                            <CardContent className="pt-4 pb-3">
                                <div className="flex items-center justify-between">
                                    <span className="text-sm font-medium">الميزات النشطة</span>
                                    <Badge variant="outline">
                                        <ToggleLeft className="h-3 w-3 ml-1" />
                                        {enabledFeatureCount}/{featureKeys.length}
                                    </Badge>
                                </div>
                                <Progress value={(enabledFeatureCount / featureKeys.length) * 100} className="mt-2 h-1.5" />
                            </CardContent>
                        </Card>

                        <Card>
                            <CardContent className="pt-4 pb-3">
                                <div className="flex items-center justify-between">
                                    <span className="text-sm font-medium">مفاتيح API</span>
                                    <Badge variant={limits.useOwnApiKeys ? "default" : "secondary"}>
                                        {limits.useOwnApiKeys ? 'مفاتيح خاصة' : 'مفاتيح المنصة'}
                                    </Badge>
                                </div>
                                <p className="text-xs text-muted-foreground mt-1">
                                    قنوات: {limits.allowedChannels?.join(', ') || 'web'}
                                </p>
                            </CardContent>
                        </Card>
                    </div>

                    {/* Current Configuration Snapshot */}
                    <div className="grid gap-4 md:grid-cols-2">
                        <Card>
                            <CardHeader className="pb-3">
                                <CardTitle className="text-sm flex items-center gap-2">
                                    <Server className="h-4 w-4" />
                                    إعدادات النموذج الحالية
                                </CardTitle>
                            </CardHeader>
                            <CardContent className="space-y-2 text-sm">
                                <div className="flex justify-between"><span className="text-muted-foreground">المزود</span><span className="font-mono">{limits.primaryAiProvider}</span></div>
                                <div className="flex justify-between"><span className="text-muted-foreground">النموذج</span><span className="font-mono text-xs">{(limits as unknown as Record<string, string>)[`${limits.primaryAiProvider}Model`] || '-'}</span></div>
                                <div className="flex justify-between"><span className="text-muted-foreground">درجة الحرارة</span><span>{limits.modelTemperature}</span></div>
                                <div className="flex justify-between"><span className="text-muted-foreground">أقصى توكنات الرد</span><span>{limits.maxResponseTokens}</span></div>
                                <div className="flex justify-between"><span className="text-muted-foreground">نموذج Embedding</span><span className="font-mono text-xs">{limits.embeddingModel}</span></div>
                                <div className="flex justify-between"><span className="text-muted-foreground">لغة النظام</span><span>{limits.systemPromptLanguage}</span></div>
                                <div className="flex justify-between"><span className="text-muted-foreground">تصفية المحتوى</span><Badge variant="outline" className="text-xs">{limits.contentFilterLevel}</Badge></div>
                            </CardContent>
                        </Card>

                        <Card>
                            <CardHeader className="pb-3">
                                <CardTitle className="text-sm flex items-center gap-2">
                                    <Gauge className="h-4 w-4" />
                                    حدود السياق والتاريخ
                                </CardTitle>
                            </CardHeader>
                            <CardContent className="space-y-2 text-sm">
                                <div className="flex justify-between"><span className="text-muted-foreground">رسائل التاريخ</span><span>{limits.maxHistoryMessages}</span></div>
                                <div className="flex justify-between"><span className="text-muted-foreground">أقصى سياق</span><span>{(limits.maxContextChars / 1000).toFixed(0)}K حرف</span></div>
                                <div className="flex justify-between"><span className="text-muted-foreground">رسائل/جلسة</span><span>{limits.maxMessagesPerSession}</span></div>
                                <div className="flex justify-between"><span className="text-muted-foreground">رسائل حديثة</span><span>{limits.recentMessagesToKeep}</span></div>
                                <div className="flex justify-between"><span className="text-muted-foreground">أقصى طول رسالة</span><span>{limits.maxInputMessageLength.toLocaleString()}</span></div>
                                <div className="flex justify-between"><span className="text-muted-foreground">تصعيد تلقائي</span><span>{limits.autoEscalateAfterTurns ? `بعد ${limits.autoEscalateAfterTurns} دورة` : 'معطل'}</span></div>
                                <div className="flex justify-between"><span className="text-muted-foreground">KB نتائج</span><span>{limits.kbMatchCount} (عتبة {limits.kbMatchThreshold})</span></div>
                            </CardContent>
                        </Card>
                    </div>

                    {/* Active Features Grid */}
                    <Card>
                        <CardHeader className="pb-3">
                            <CardTitle className="text-sm flex items-center gap-2">
                                <Brain className="h-4 w-4" />
                                خريطة الميزات النشطة
                            </CardTitle>
                            <CardDescription>عرض سريع للميزات المفعلة والمعطلة</CardDescription>
                        </CardHeader>
                        <CardContent>
                            <div className="grid gap-1.5 md:grid-cols-4 sm:grid-cols-2">
                                {[
                                    { key: 'enableKnowledgeBase', label: 'قاعدة المعرفة', icon: '📚' },
                                    { key: 'enableTicketCreation', label: 'إنشاء التذاكر', icon: '🎫' },
                                    { key: 'enableHumanHandoff', label: 'التحويل للبشر', icon: '🤝' },
                                    { key: 'enableDuplicateDetection', label: 'كشف التكرار', icon: '🔍' },
                                    { key: 'enableEntityExtraction', label: 'استخراج الكيانات', icon: '🏷️' },
                                    { key: 'enableConversationState', label: 'حالة المحادثة', icon: '💬' },
                                    { key: 'enableProblemRefinement', label: 'تحسين المشكلة', icon: '🔧' },
                                    { key: 'enableConversationSummary', label: 'ملخص المحادثة', icon: '📝' },
                                    { key: 'enableMultiProblemDetection', label: 'مشاكل متعددة', icon: '📋' },
                                    { key: 'enableCustomerProfile', label: 'ملف العميل', icon: '👤' },
                                    { key: 'enableSmartContext', label: 'السياق الذكي', icon: '🧠' },
                                    { key: 'enableCategoryContext', label: 'سياق الفئات', icon: '📁' },
                                    { key: 'enableServiceContext', label: 'سياق الخدمات', icon: '🏢' },
                                    { key: 'enableProductContext', label: 'سياق المنتجات', icon: '📦' },
                                    { key: 'enableDistrictContext', label: 'سياق المناطق', icon: '📍' },
                                    { key: 'enableBusinessHoursContext', label: 'ساعات العمل', icon: '🕐' },
                                    { key: 'enableIntentClassification', label: 'تصنيف النية', icon: '🎯' },
                                    { key: 'enableFewShotLearning', label: 'Few-Shot', icon: '📖' },
                                    { key: 'enableStructuredOutput', label: 'مخرجات منظمة', icon: '📊' },
                                    { key: 'enableServices', label: 'خدمات', icon: '🏛️' },
                                ].map(({ key, label, icon }) => {
                                    const enabled = (limits as unknown as Record<string, boolean>)[key] === true
                                    return (
                                        <div key={key} className={`flex items-center gap-2 px-2.5 py-1.5 rounded-md text-xs ${enabled ? 'bg-green-50 text-green-700 dark:bg-green-950/30 dark:text-green-400' : 'bg-gray-50 text-gray-400 dark:bg-gray-900/30'}`}>
                                            <span>{icon}</span>
                                            <span className="truncate">{label}</span>
                                            {enabled ? <CheckCircle className="h-3 w-3 mr-auto shrink-0" /> : <Hash className="h-3 w-3 mr-auto shrink-0 opacity-30" />}
                                        </div>
                                    )
                                })}
                            </div>
                        </CardContent>
                    </Card>
                </TabsContent>

                {/* ====== TAB 2: USAGE & WARNINGS ====== */}
                <TabsContent value="usage" className="space-y-4 mt-4">
                    {/* Refresh Button */}
                    <div className="flex justify-end">
                        <Button 
                            variant="outline" 
                            size="sm" 
                            onClick={fetchLimits} 
                            disabled={loading}
                        >
                            {loading ? <Loader2 className="h-4 w-4 ml-2 animate-spin" /> : <RotateCcw className="h-4 w-4 ml-2" />}
                            تحديث
                        </Button>
                    </div>

                    {/* Warning Banners */}
                    {healthStatus === 'quota_critical' && (
                        <Card className="border-red-300 bg-red-50 dark:bg-red-950/20">
                            <CardContent className="pt-4 pb-3 flex items-center gap-3">
                                <AlertCircle className="h-5 w-5 text-red-600 shrink-0" />
                                <div>
                                    <p className="font-medium text-red-700">تنبيه حرج — الحصة على وشك النفاد</p>
                                    <p className="text-sm text-red-600">
                                        {dailyLevel === 'danger' && `الرسائل اليومية: ${limits.usage.messagesToday}/${limits.messagesPerDay}. `}
                                        {monthlyLevel === 'danger' && `الرسائل الشهرية: ${limits.usage.messagesThisMonth}/${limits.messagesPerMonth}. `}
                                        {tokenLevel === 'danger' && `التوكنات: ${limits.usage.tokensThisMonth.toLocaleString()}/${limits.aiTokensPerMonth?.toLocaleString()}.`}
                                    </p>
                                </div>
                            </CardContent>
                        </Card>
                    )}
                    {healthStatus === 'quota_warning' && (
                        <Card className="border-amber-300 bg-amber-50 dark:bg-amber-950/20">
                            <CardContent className="pt-4 pb-3 flex items-center gap-3">
                                <AlertTriangle className="h-5 w-5 text-amber-600 shrink-0" />
                                <div>
                                    <p className="font-medium text-amber-700">تحذير — اقتراب من حدود الحصة</p>
                                    <p className="text-sm text-amber-600">
                                        {dailyLevel === 'warning' && `الرسائل اليومية عند ${dailyUsagePercent.toFixed(0)}%. `}
                                        {monthlyLevel === 'warning' && `الرسائل الشهرية عند ${monthlyUsagePercent.toFixed(0)}%. `}
                                    </p>
                                </div>
                            </CardContent>
                        </Card>
                    )}

                    {/* Usage Stats */}
                    <div className="grid gap-4 md:grid-cols-5">
                <Card>
                    <CardHeader className="pb-2">
                        <CardTitle className="text-sm font-medium flex items-center justify-between">
                            <span className="flex items-center gap-2">
                                <MessageSquare className="h-4 w-4" />
                                رسائل اليوم
                            </span>
                            {canEdit && (
                                <AlertDialog>
                                    <AlertDialogTrigger asChild>
                                        <Button variant="ghost" size="icon" className="h-6 w-6" disabled={saving}>
                                            <RotateCcw className="h-3 w-3" />
                                        </Button>
                                    </AlertDialogTrigger>
                                    <AlertDialogContent>
                                        <AlertDialogHeader>
                                            <AlertDialogTitle>إعادة عداد اليوم</AlertDialogTitle>
                                            <AlertDialogDescription>
                                                هل أنت متأكد من إعادة عداد الرسائل اليومية؟ لا يمكن التراجع عن هذا الإجراء.
                                            </AlertDialogDescription>
                                        </AlertDialogHeader>
                                        <AlertDialogFooter>
                                            <AlertDialogCancel>إلغاء</AlertDialogCancel>
                                            <AlertDialogAction onClick={() => handleResetUsage('daily')}>
                                                إعادة العداد
                                            </AlertDialogAction>
                                        </AlertDialogFooter>
                                    </AlertDialogContent>
                                </AlertDialog>
                            )}
                        </CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold">
                            {limits.usage.messagesToday}
                            {limits.messagesPerDay && (
                                <span className="text-sm font-normal text-muted-foreground">
                                    /{limits.messagesPerDay}
                                </span>
                            )}
                        </div>
                        {limits.messagesPerDay && (
                            <Progress value={dailyUsagePercent} className="mt-2 h-2" />
                        )}
                    </CardContent>
                </Card>

                <Card>
                    <CardHeader className="pb-2">
                        <CardTitle className="text-sm font-medium flex items-center justify-between">
                            <span className="flex items-center gap-2">
                                <TrendingUp className="h-4 w-4" />
                                رسائل الشهر
                            </span>
                            {canEdit && (
                                <AlertDialog>
                                    <AlertDialogTrigger asChild>
                                        <Button variant="ghost" size="icon" className="h-6 w-6" disabled={saving}>
                                            <RotateCcw className="h-3 w-3" />
                                        </Button>
                                    </AlertDialogTrigger>
                                    <AlertDialogContent>
                                        <AlertDialogHeader>
                                            <AlertDialogTitle>إعادة عداد الشهر</AlertDialogTitle>
                                            <AlertDialogDescription>
                                                هل أنت متأكد من إعادة عداد الرسائل الشهرية؟ لا يمكن التراجع عن هذا الإجراء.
                                            </AlertDialogDescription>
                                        </AlertDialogHeader>
                                        <AlertDialogFooter>
                                            <AlertDialogCancel>إلغاء</AlertDialogCancel>
                                            <AlertDialogAction onClick={() => handleResetUsage('monthly')}>
                                                إعادة العداد
                                            </AlertDialogAction>
                                        </AlertDialogFooter>
                                    </AlertDialogContent>
                                </AlertDialog>
                            )}
                        </CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold">
                            {limits.usage.messagesThisMonth.toLocaleString()}
                            {limits.messagesPerMonth && (
                                <span className="text-sm font-normal text-muted-foreground">
                                    /{limits.messagesPerMonth.toLocaleString()}
                                </span>
                            )}
                        </div>
                        {limits.messagesPerMonth && (
                            <Progress value={monthlyUsagePercent} className="mt-2 h-2" />
                        )}
                    </CardContent>
                </Card>

                {/* Token Usage Card */}
                <Card>
                    <CardHeader className="pb-2">
                        <CardTitle className="text-sm font-medium flex items-center gap-2">
                            <Coins className="h-4 w-4" />
                            توكنات الشهر
                        </CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold">
                            {limits.usage.tokensThisMonth.toLocaleString()}
                            {limits.aiTokensPerMonth && (
                                <span className="text-sm font-normal text-muted-foreground">
                                    /{(limits.aiTokensPerMonth / 1000).toFixed(0)}K
                                </span>
                            )}
                        </div>
                        {limits.aiTokensPerMonth && (
                            <Progress 
                                value={Math.min(100, (limits.usage.tokensThisMonth / limits.aiTokensPerMonth) * 100)} 
                                className="mt-2 h-2" 
                            />
                        )}
                        <p className="text-xs text-muted-foreground mt-1">
                            إجمالي: {limits.usage.totalTokensAllTime.toLocaleString()}
                        </p>
                    </CardContent>
                </Card>

                <Card>
                    <CardHeader className="pb-2">
                        <CardTitle className="text-sm font-medium flex items-center gap-2">
                            <BarChart3 className="h-4 w-4" />
                            إجمالي الرسائل
                        </CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold">
                            {limits.usage.totalMessagesAllTime.toLocaleString()}
                        </div>
                        <p className="text-xs text-muted-foreground mt-1">
                            {limits.usage.totalSessionsAllTime.toLocaleString()} جلسة
                        </p>
                    </CardContent>
                </Card>

                <Card>
                    <CardHeader className="pb-2">
                        <CardTitle className="text-sm font-medium flex items-center gap-2">
                            <Brain className="h-4 w-4" />
                            التذاكر والتصعيد
                        </CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold">
                            {limits.usage.totalTicketsCreated}
                        </div>
                        <p className="text-xs text-muted-foreground mt-1">
                            {limits.usage.totalEscalations} تصعيد
                        </p>
                    </CardContent>
                </Card>
            </div>

            {/* Suspend Controls */}
            {canEdit && (
                <Card className="border-orange-200 bg-orange-50/50 dark:bg-orange-950/20">
                    <CardHeader className="pb-3">
                        <CardTitle className="text-base flex items-center gap-2">
                            <Ban className="h-5 w-5 text-orange-600" />
                            التحكم في التعليق
                        </CardTitle>
                        <CardDescription>تعليق أو إلغاء تعليق الذكاء الاصطناعي للمستأجر</CardDescription>
                    </CardHeader>
                    <CardContent>
                        {limits.suspendedUntil && new Date(limits.suspendedUntil) > new Date() ? (
                            <div className="flex items-center justify-between">
                                <div className="flex items-center gap-3">
                                    <Ban className="h-5 w-5 text-red-500" />
                                    <div>
                                        <p className="font-medium text-red-600">AI معلق</p>
                                        <p className="text-sm text-muted-foreground">
                                            حتى: {format(new Date(limits.suspendedUntil), 'PPP', { locale: ar })}
                                        </p>
                                        {limits.suspensionReason && (
                                            <p className="text-sm text-muted-foreground">السبب: {limits.suspensionReason}</p>
                                        )}
                                    </div>
                                </div>
                                <Button variant="outline" onClick={handleUnsuspend} disabled={saving}>
                                    {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle className="h-4 w-4 ml-2" />}
                                    إلغاء التعليق
                                </Button>
                            </div>
                        ) : (
                            <div className="flex items-center justify-between">
                                <div className="flex items-center gap-3">
                                    <CheckCircle className="h-5 w-5 text-green-500" />
                                    <p className="font-medium text-green-600">AI نشط</p>
                                </div>
                                <AlertDialog open={showSuspendDialog} onOpenChange={setShowSuspendDialog}>
                                    <AlertDialogTrigger asChild>
                                        <Button variant="outline" className="border-orange-300 text-orange-600 hover:bg-orange-100">
                                            <Ban className="h-4 w-4 ml-2" />
                                            تعليق AI
                                        </Button>
                                    </AlertDialogTrigger>
                                    <AlertDialogContent>
                                        <AlertDialogHeader>
                                            <AlertDialogTitle>تعليق الذكاء الاصطناعي</AlertDialogTitle>
                                            <AlertDialogDescription>
                                                سيتم إيقاف خدمات AI للمستأجر حتى التاريخ المحدد.
                                            </AlertDialogDescription>
                                        </AlertDialogHeader>
                                        <div className="space-y-4 py-4">
                                            <div className="grid gap-2">
                                                <Label>تاريخ انتهاء التعليق</Label>
                                                <Popover>
                                                    <PopoverTrigger asChild>
                                                        <Button variant="outline" className="w-full justify-start text-right">
                                                            <Calendar className="h-4 w-4 ml-2" />
                                                            {suspendDate ? format(suspendDate, 'PPP', { locale: ar }) : 'اختر تاريخ'}
                                                        </Button>
                                                    </PopoverTrigger>
                                                    <PopoverContent className="w-auto p-0">
                                                        <CalendarComponent
                                                            mode="single"
                                                            selected={suspendDate}
                                                            onSelect={setSuspendDate}
                                                            disabled={(date) => date < new Date()}
                                                            initialFocus
                                                        />
                                                    </PopoverContent>
                                                </Popover>
                                            </div>
                                            <div className="grid gap-2">
                                                <Label>سبب التعليق (اختياري)</Label>
                                                <Input
                                                    placeholder="أدخل سبب التعليق..."
                                                    value={suspendReason}
                                                    onChange={(e) => setSuspendReason(e.target.value)}
                                                />
                                            </div>
                                        </div>
                                        <AlertDialogFooter>
                                            <AlertDialogCancel>إلغاء</AlertDialogCancel>
                                            <AlertDialogAction 
                                                onClick={handleSuspend} 
                                                disabled={!suspendDate || saving}
                                                className="bg-orange-600 hover:bg-orange-700"
                                            >
                                                {saving && <Loader2 className="h-4 w-4 ml-2 animate-spin" />}
                                                تعليق
                                            </AlertDialogAction>
                                        </AlertDialogFooter>
                                    </AlertDialogContent>
                                </AlertDialog>
                            </div>
                        )}
                    </CardContent>
                </Card>
            )}

                    {/* Usage History Summary */}
                    <Card>
                        <CardHeader className="pb-3">
                            <CardTitle className="text-sm flex items-center gap-2">
                                <TrendingUp className="h-4 w-4" />
                                ملخص الاستخدام التاريخي
                            </CardTitle>
                        </CardHeader>
                        <CardContent>
                            <div className="grid gap-4 md:grid-cols-4">
                                <div className="text-center p-3 rounded-lg bg-muted/50">
                                    <p className="text-2xl font-bold">{limits.usage.totalMessagesAllTime.toLocaleString()}</p>
                                    <p className="text-xs text-muted-foreground">إجمالي الرسائل</p>
                                </div>
                                <div className="text-center p-3 rounded-lg bg-muted/50">
                                    <p className="text-2xl font-bold">{limits.usage.totalTokensAllTime.toLocaleString()}</p>
                                    <p className="text-xs text-muted-foreground">إجمالي التوكنات</p>
                                </div>
                                <div className="text-center p-3 rounded-lg bg-muted/50">
                                    <p className="text-2xl font-bold">{limits.usage.totalSessionsAllTime.toLocaleString()}</p>
                                    <p className="text-xs text-muted-foreground">إجمالي الجلسات</p>
                                </div>
                                <div className="text-center p-3 rounded-lg bg-muted/50">
                                    <p className="text-2xl font-bold">{limits.usage.totalTicketsCreated}</p>
                                    <p className="text-xs text-muted-foreground">تذاكر ({limits.usage.totalEscalations} تصعيد)</p>
                                </div>
                            </div>
                            {limits.usage.lastDailyReset && (
                                <p className="text-xs text-muted-foreground mt-3">
                                    آخر إعادة يومية: {new Date(limits.usage.lastDailyReset).toLocaleString('ar-SA')}
                                    {limits.usage.lastMonthlyReset && ` | آخر إعادة شهرية: ${new Date(limits.usage.lastMonthlyReset).toLocaleString('ar-SA')}`}
                                </p>
                            )}
                        </CardContent>
                    </Card>
                </TabsContent>

                {/* ====== TAB 3: LIMITS & OVERRIDES ====== */}
                <TabsContent value="limits" className="space-y-6 mt-4">
            <div className="grid gap-6 md:grid-cols-2">
                {/* Quotas */}
                <Card>
                    <CardHeader>
                        <CardTitle className="text-base flex items-center gap-2">
                            <Clock className="h-5 w-5" />
                            حدود الاستخدام
                        </CardTitle>
                        <CardDescription>تجاوز حدود الباقة (اتركه فارغًا للافتراضي)</CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-4">
                        <div className="grid gap-2">
                            <div className="flex items-center justify-between">
                                <Label>رسائل يومية</Label>
                                {limits?._overrides?.messagesPerDay && (
                                    <Button
                                        variant="ghost"
                                        size="sm"
                                        className="h-6 text-xs text-amber-600 hover:text-amber-700"
                                        onClick={() => handleClearField("messagesPerDay")}
                                        disabled={saving}
                                    >
                                        <RotateCcw className="h-3 w-3 ml-1" />
                                        إعادة للباقة
                                    </Button>
                                )}
                            </div>
                            <Input
                                type="number"
                                min={0}
                                placeholder={String(limits.messagesPerDay || "غير محدود")}
                                value={watch("messagesPerDay") ?? ""}
                                onChange={(e) => updateField("messagesPerDay", e.target.value ? parseInt(e.target.value) : null)}
                                disabled={!canEdit}
                                className={limits?._overrides?.messagesPerDay ? "border-amber-300 bg-amber-50/30" : ""}
                            />
                            {limits?._overrides?.messagesPerDay && (
                                <p className="text-xs text-amber-600">تجاوز للباقة</p>
                            )}
                        </div>
                        <div className="grid gap-2">
                            <div className="flex items-center justify-between">
                                <Label>رسائل شهرية</Label>
                                {limits?._overrides?.messagesPerMonth && (
                                    <Button
                                        variant="ghost"
                                        size="sm"
                                        className="h-6 text-xs text-amber-600 hover:text-amber-700"
                                        onClick={() => handleClearField("messagesPerMonth")}
                                        disabled={saving}
                                    >
                                        <RotateCcw className="h-3 w-3 ml-1" />
                                        إعادة للباقة
                                    </Button>
                                )}
                            </div>
                            <Input
                                type="number"
                                min={0}
                                placeholder={String(limits.messagesPerMonth || "غير محدود")}
                                value={watch("messagesPerMonth") ?? ""}
                                onChange={(e) => updateField("messagesPerMonth", e.target.value ? parseInt(e.target.value) : null)}
                                disabled={!canEdit}
                                className={limits?._overrides?.messagesPerMonth ? "border-amber-300 bg-amber-50/30" : ""}
                            />
                            {limits?._overrides?.messagesPerMonth && (
                                <p className="text-xs text-amber-600">تجاوز للباقة</p>
                            )}
                        </div>
                        <div className="grid gap-2">
                            <div className="flex items-center justify-between">
                                <Label>توكنات شهرية</Label>
                                {limits?._overrides?.aiTokensPerMonth && (
                                    <Button
                                        variant="ghost"
                                        size="sm"
                                        className="h-6 text-xs text-amber-600 hover:text-amber-700"
                                        onClick={() => handleClearField("aiTokensPerMonth")}
                                        disabled={saving}
                                    >
                                        <RotateCcw className="h-3 w-3 ml-1" />
                                        إعادة للباقة
                                    </Button>
                                )}
                            </div>
                            <Input
                                type="number"
                                min={0}
                                placeholder={String(limits.aiTokensPerMonth || "غير محدود")}
                                value={watch("aiTokensPerMonth") ?? ""}
                                onChange={(e) => updateField("aiTokensPerMonth", e.target.value ? parseInt(e.target.value) : null)}
                                disabled={!canEdit}
                                className={limits?._overrides?.aiTokensPerMonth ? "border-amber-300 bg-amber-50/30" : ""}
                            />
                            {limits?._overrides?.aiTokensPerMonth && (
                                <p className="text-xs text-amber-600">تجاوز للباقة</p>
                            )}
                        </div>
                        <div className="grid gap-2">
                            <div className="flex items-center justify-between">
                                <Label>رسائل في الدقيقة</Label>
                                {limits?._overrides?.messagesPerMinute && (
                                    <Button
                                        variant="ghost"
                                        size="sm"
                                        className="h-5 text-xs text-amber-600 hover:text-amber-700 px-1"
                                        onClick={() => handleClearField("messagesPerMinute")}
                                        disabled={saving}
                                    >
                                        <RotateCcw className="h-3 w-3" />
                                    </Button>
                                )}
                            </div>
                            <Input
                                type="number"
                                min={1}
                                max={60}
                                value={getValue("messagesPerMinute")}
                                onChange={(e) => updateField("messagesPerMinute", parseInt(e.target.value))}
                                disabled={!canEdit}
                                className={limits?._overrides?.messagesPerMinute ? "border-amber-300 bg-amber-50/30" : ""}
                            />
                            {limits?._overrides?.messagesPerMinute && (
                                <p className="text-xs text-amber-600">تجاوز للباقة</p>
                            )}
                        </div>
                        <div className="grid gap-2">
                            <div className="flex items-center justify-between">
                                <Label>رسائل في الساعة</Label>
                                {limits?._overrides?.messagesPerHour && (
                                    <Button
                                        variant="ghost"
                                        size="sm"
                                        className="h-5 text-xs text-amber-600 hover:text-amber-700 px-1"
                                        onClick={() => handleClearField("messagesPerHour")}
                                        disabled={saving}
                                    >
                                        <RotateCcw className="h-3 w-3" />
                                    </Button>
                                )}
                            </div>
                            <Input
                                type="number"
                                min={1}
                                max={1000}
                                value={getValue("messagesPerHour")}
                                onChange={(e) => updateField("messagesPerHour", parseInt(e.target.value))}
                                disabled={!canEdit}
                                className={limits?._overrides?.messagesPerHour ? "border-amber-300 bg-amber-50/30" : ""}
                            />
                            {limits?._overrides?.messagesPerHour && (
                                <p className="text-xs text-amber-600">تجاوز للباقة</p>
                            )}
                        </div>
                    </CardContent>
                </Card>

                {/* Model Settings */}
                <Card>
                    <CardHeader>
                        <CardTitle className="text-base flex items-center gap-2">
                            <Settings2 className="h-5 w-5" />
                            إعدادات النموذج
                        </CardTitle>
                        <CardDescription>تخصيص سلوك نموذج الذكاء الاصطناعي</CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-4">
                        <div className="grid gap-2">
                            <div className="flex items-center justify-between">
                                <Label>مزود AI الأساسي</Label>
                                {limits?._overrides?.primaryAiProvider && (
                                    <Button
                                        variant="ghost"
                                        size="sm"
                                        className="h-6 text-xs text-amber-600 hover:text-amber-700"
                                        onClick={() => handleClearField("primaryAiProvider")}
                                        disabled={saving}
                                    >
                                        <RotateCcw className="h-3 w-3 ml-1" />
                                        إعادة للباقة
                                    </Button>
                                )}
                            </div>
                            <Select
                                value={getValue("primaryAiProvider")}
                                onValueChange={(v) => updateField("primaryAiProvider", v)}
                                disabled={!canEdit}
                            >
                                <SelectTrigger className={limits?._overrides?.primaryAiProvider ? "border-amber-300 bg-amber-50/30" : ""}>
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="groq">Groq (Llama 3.3)</SelectItem>
                                    <SelectItem value="gemini">Google Gemini</SelectItem>
                                    <SelectItem value="openai">OpenAI (GPT-4o)</SelectItem>
                                    <SelectItem value="anthropic">Anthropic (Claude)</SelectItem>
                                </SelectContent>
                            </Select>
                            {limits?._overrides?.primaryAiProvider && (
                                <p className="text-xs text-amber-600">تجاوز للباقة</p>
                            )}
                        </div>
                        <div className="flex items-center justify-between">
                            <div className="space-y-0.5">
                                <div className="flex items-center gap-2">
                                    <Label>تفعيل المزود الاحتياطي</Label>
                                    {limits?._overrides?.fallbackEnabled && (
                                        <Button
                                            variant="ghost"
                                            size="sm"
                                            className="h-5 text-xs text-amber-600 hover:text-amber-700 px-1"
                                            onClick={() => handleClearField("fallbackEnabled")}
                                            disabled={saving}
                                        >
                                            <RotateCcw className="h-3 w-3" />
                                        </Button>
                                    )}
                                </div>
                                <p className="text-xs text-muted-foreground">
                                    استخدام مزود بديل عند الفشل
                                </p>
                            </div>
                            <Switch
                                checked={getValue("fallbackEnabled")}
                                onCheckedChange={(v) => updateField("fallbackEnabled", v)}
                                disabled={!canEdit}
                                className={limits?._overrides?.fallbackEnabled ? "data-[state=checked]:bg-amber-500" : ""}
                            />
                        </div>
                        <div className="grid gap-2">
                            <div className="flex items-center justify-between">
                                <Label>درجة الحرارة ({getValue("modelTemperature")})</Label>
                                {limits?._overrides?.modelTemperature && (
                                    <Button
                                        variant="ghost"
                                        size="sm"
                                        className="h-5 text-xs text-amber-600 hover:text-amber-700 px-1"
                                        onClick={() => handleClearField("modelTemperature")}
                                        disabled={saving}
                                    >
                                        <RotateCcw className="h-3 w-3" />
                                    </Button>
                                )}
                            </div>
                            <Input
                                type="range"
                                min={0}
                                max={2}
                                step={0.1}
                                value={getValue("modelTemperature")}
                                onChange={(e) => updateField("modelTemperature", parseFloat(e.target.value))}
                                disabled={!canEdit}
                                className={limits?._overrides?.modelTemperature ? "accent-amber-500" : ""}
                            />
                            <p className="text-xs text-muted-foreground">
                                0 = حتمي، 2 = إبداعي
                            </p>
                            {limits?._overrides?.modelTemperature && (
                                <p className="text-xs text-amber-600">تجاوز للباقة</p>
                            )}
                        </div>
                        <div className="grid gap-2">
                            <div className="flex items-center justify-between">
                                <Label>الحد الأقصى لرموز الرد</Label>
                                {limits?._overrides?.maxResponseTokens && (
                                    <Button
                                        variant="ghost"
                                        size="sm"
                                        className="h-5 text-xs text-amber-600 hover:text-amber-700 px-1"
                                        onClick={() => handleClearField("maxResponseTokens")}
                                        disabled={saving}
                                    >
                                        <RotateCcw className="h-3 w-3" />
                                    </Button>
                                )}
                            </div>
                            <Input
                                type="number"
                                min={128}
                                max={8192}
                                value={getValue("maxResponseTokens")}
                                onChange={(e) => updateField("maxResponseTokens", parseInt(e.target.value))}
                                disabled={!canEdit}
                                className={limits?._overrides?.maxResponseTokens ? "border-amber-300 bg-amber-50/30" : ""}
                            />
                            {limits?._overrides?.maxResponseTokens && (
                                <p className="text-xs text-amber-600">تجاوز للباقة</p>
                            )}
                        </div>
                    </CardContent>
                </Card>

                {/* Safety */}
                <Card>
                    <CardHeader>
                        <CardTitle className="text-base flex items-center gap-2">
                            <Shield className="h-5 w-5" />
                            الأمان والتصعيد
                        </CardTitle>
                        <CardDescription>إعدادات الأمان والتصعيد التلقائي</CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-4">
                        <div className="grid gap-2">
                            <div className="flex items-center justify-between">
                                <Label>مستوى تصفية المحتوى</Label>
                                {limits?._overrides?.contentFilterLevel && (
                                    <Button
                                        variant="ghost"
                                        size="sm"
                                        className="h-6 text-xs text-amber-600 hover:text-amber-700"
                                        onClick={() => handleClearField("contentFilterLevel")}
                                        disabled={saving}
                                    >
                                        <RotateCcw className="h-3 w-3 ml-1" />
                                        إعادة للباقة
                                    </Button>
                                )}
                            </div>
                            <Select
                                value={getValue("contentFilterLevel")}
                                onValueChange={(v) => updateField("contentFilterLevel", v)}
                                disabled={!canEdit}
                            >
                                <SelectTrigger className={limits?._overrides?.contentFilterLevel ? "border-amber-300 bg-amber-50/30" : ""}>
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="off">إيقاف</SelectItem>
                                    <SelectItem value="standard">قياسي</SelectItem>
                                    <SelectItem value="strict">صارم</SelectItem>
                                </SelectContent>
                            </Select>
                            {limits?._overrides?.contentFilterLevel && (
                                <p className="text-xs text-amber-600">تجاوز للباقة</p>
                            )}
                        </div>
                        <div className="grid gap-2">
                            <div className="flex items-center justify-between">
                                <Label>التصعيد التلقائي بعد (دورات)</Label>
                                {limits?._overrides?.autoEscalateAfterTurns && (
                                    <Button
                                        variant="ghost"
                                        size="sm"
                                        className="h-5 text-xs text-amber-600 hover:text-amber-700 px-1"
                                        onClick={() => handleClearField("autoEscalateAfterTurns")}
                                        disabled={saving}
                                    >
                                        <RotateCcw className="h-3 w-3" />
                                    </Button>
                                )}
                            </div>
                            <Input
                                type="number"
                                min={1}
                                max={50}
                                placeholder="غير مفعل"
                                value={getValue("autoEscalateAfterTurns") ?? ""}
                                onChange={(e) => updateField("autoEscalateAfterTurns", e.target.value ? parseInt(e.target.value) : null)}
                                disabled={!canEdit}
                                className={limits?._overrides?.autoEscalateAfterTurns ? "border-amber-300 bg-amber-50/30" : ""}
                            />
                            {limits?._overrides?.autoEscalateAfterTurns && (
                                <p className="text-xs text-amber-600">تجاوز للباقة</p>
                            )}
                        </div>
                        <div className="flex items-center justify-between">
                            <div className="space-y-0.5">
                                <div className="flex items-center gap-2">
                                    <Label>التصعيد عند المشاعر السلبية</Label>
                                    {limits?._overrides?.escalateOnNegativeSentiment && (
                                        <Button
                                            variant="ghost"
                                            size="sm"
                                            className="h-5 text-xs text-amber-600 hover:text-amber-700 px-1"
                                            onClick={() => handleClearField("escalateOnNegativeSentiment")}
                                            disabled={saving}
                                        >
                                            <RotateCcw className="h-3 w-3" />
                                        </Button>
                                    )}
                                </div>
                                <p className="text-xs text-muted-foreground">
                                    تصعيد تلقائي عند اكتشاف غضب
                                </p>
                            </div>
                            <Switch
                                checked={getValue("escalateOnNegativeSentiment")}
                                onCheckedChange={(v) => updateField("escalateOnNegativeSentiment", v)}
                                disabled={!canEdit}
                                className={limits?._overrides?.escalateOnNegativeSentiment ? "data-[state=checked]:bg-amber-500" : ""}
                            />
                        </div>
                        <div className="flex items-center justify-between">
                            <div className="space-y-0.5">
                                <div className="flex items-center gap-2">
                                    <Label>تفعيل الذكاء الاصطناعي</Label>
                                    {limits?._overrides?.aiEnabled && (
                                        <Button
                                            variant="ghost"
                                            size="sm"
                                            className="h-5 text-xs text-amber-600 hover:text-amber-700 px-1"
                                            onClick={() => handleClearField("aiEnabled")}
                                            disabled={saving}
                                        >
                                            <RotateCcw className="h-3 w-3" />
                                        </Button>
                                    )}
                                </div>
                                <p className="text-xs text-muted-foreground">
                                    تشغيل/إيقاف AI للمستأجر
                                </p>
                            </div>
                            <Switch
                                checked={getValue("aiEnabled")}
                                onCheckedChange={(v) => updateField("aiEnabled", v)}
                                disabled={!canEdit}
                                className={limits?._overrides?.aiEnabled ? "data-[state=checked]:bg-amber-500" : ""}
                            />
                        </div>
                        <div className="flex items-center justify-between">
                            <div className="space-y-0.5">
                                <div className="flex items-center gap-2">
                                    <Label>استخدام مفاتيح API خاصة</Label>
                                    {limits?._overrides?.useOwnApiKeys && (
                                        <Button
                                            variant="ghost"
                                            size="sm"
                                            className="h-5 text-xs text-amber-600 hover:text-amber-700 px-1"
                                            onClick={() => handleClearField("useOwnApiKeys")}
                                            disabled={saving}
                                        >
                                            <RotateCcw className="h-3 w-3" />
                                        </Button>
                                    )}
                                </div>
                                <p className="text-xs text-muted-foreground">
                                    استخدام مفاتيح المستأجر بدلاً من مفاتيح المنصة
                                </p>
                            </div>
                            <Switch
                                checked={getValue("useOwnApiKeys")}
                                onCheckedChange={(v) => updateField("useOwnApiKeys", v)}
                                disabled={!canEdit}
                                className={limits?._overrides?.useOwnApiKeys ? "data-[state=checked]:bg-amber-500" : ""}
                            />
                        </div>
                    </CardContent>
                </Card>

                {/* Features */}
                <Card className="md:col-span-2">
                    <CardHeader>
                        <CardTitle className="text-base flex items-center gap-2">
                            <Brain className="h-5 w-5" />
                            الميزات المتقدمة
                        </CardTitle>
                        <CardDescription>تفعيل/إيقاف ميزات الذكاء الاصطناعي (20 ميزة)</CardDescription>
                    </CardHeader>
                    <CardContent>
                        <div className="grid gap-x-8 gap-y-1 md:grid-cols-2">
                            <p className="text-xs font-medium text-muted-foreground col-span-full mb-2">الأساسيات</p>
                            {[
                                { key: "enableKnowledgeBase", label: "قاعدة المعرفة" },
                                { key: "enableTicketCreation", label: "إنشاء التذاكر" },
                                { key: "enableHumanHandoff", label: "التحويل للبشر" },
                                { key: "enableDuplicateDetection", label: "كشف التكرار" },
                            ].map(({ key, label }) => (
                                <div key={key} className="flex items-center justify-between py-1">
                                    <div className="flex items-center gap-2">
                                        <Label className="font-normal">{label}</Label>
                                        {limits?._overrides?.[key as keyof OverrideStatus] && (
                                            <Button
                                                variant="ghost"
                                                size="sm"
                                                className="h-5 text-xs text-amber-600 hover:text-amber-700 px-1"
                                                onClick={() => handleClearField(key)}
                                                disabled={saving}
                                            >
                                                <RotateCcw className="h-3 w-3" />
                                            </Button>
                                        )}
                                    </div>
                                    <Switch
                                        checked={getValue(key as keyof TenantAILimits) as boolean}
                                        onCheckedChange={(v) => updateField(key as keyof TenantAILimits, v as never)}
                                        disabled={!canEdit}
                                        className={limits?._overrides?.[key as keyof OverrideStatus] ? "data-[state=checked]:bg-amber-500" : ""}
                                    />
                                </div>
                            ))}

                            <p className="text-xs font-medium text-muted-foreground col-span-full mb-2 mt-4">المعالجة الذكية</p>
                            {[
                                { key: "enableEntityExtraction", label: "استخراج الكيانات" },
                                { key: "enableConversationState", label: "حالة المحادثة" },
                                { key: "enableProblemRefinement", label: "تحسين المشكلة" },
                                { key: "enableConversationSummary", label: "ملخص المحادثة" },
                                { key: "enableMultiProblemDetection", label: "كشف مشاكل متعددة" },
                                { key: "enableCustomerProfile", label: "ملف العميل" },
                            ].map(({ key, label }) => (
                                <div key={key} className="flex items-center justify-between py-1">
                                    <div className="flex items-center gap-2">
                                        <Label className="font-normal">{label}</Label>
                                        {limits?._overrides?.[key as keyof OverrideStatus] && (
                                            <Button
                                                variant="ghost"
                                                size="sm"
                                                className="h-5 text-xs text-amber-600 hover:text-amber-700 px-1"
                                                onClick={() => handleClearField(key)}
                                                disabled={saving}
                                            >
                                                <RotateCcw className="h-3 w-3" />
                                            </Button>
                                        )}
                                    </div>
                                    <Switch
                                        checked={getValue(key as keyof TenantAILimits) as boolean}
                                        onCheckedChange={(v) => updateField(key as keyof TenantAILimits, v as never)}
                                        disabled={!canEdit}
                                        className={limits?._overrides?.[key as keyof OverrideStatus] ? "data-[state=checked]:bg-amber-500" : ""}
                                    />
                                </div>
                            ))}

                            <p className="text-xs font-medium text-muted-foreground col-span-full mb-2 mt-4">السياق</p>
                            {[
                                { key: "enableSmartContext", label: "السياق الذكي" },
                                { key: "enableCategoryContext", label: "سياق الفئات" },
                                { key: "enableServiceContext", label: "سياق الخدمات" },
                                { key: "enableProductContext", label: "سياق المنتجات" },
                                { key: "enableDistrictContext", label: "سياق المناطق" },
                                { key: "enableBusinessHoursContext", label: "ساعات العمل" },
                            ].map(({ key, label }) => (
                                <div key={key} className="flex items-center justify-between py-1">
                                    <div className="flex items-center gap-2">
                                        <Label className="font-normal">{label}</Label>
                                        {limits?._overrides?.[key as keyof OverrideStatus] && (
                                            <Button
                                                variant="ghost"
                                                size="sm"
                                                className="h-5 text-xs text-amber-600 hover:text-amber-700 px-1"
                                                onClick={() => handleClearField(key)}
                                                disabled={saving}
                                            >
                                                <RotateCcw className="h-3 w-3" />
                                            </Button>
                                        )}
                                    </div>
                                    <Switch
                                        checked={getValue(key as keyof TenantAILimits) as boolean}
                                        onCheckedChange={(v) => updateField(key as keyof TenantAILimits, v as never)}
                                        disabled={!canEdit}
                                        className={limits?._overrides?.[key as keyof OverrideStatus] ? "data-[state=checked]:bg-amber-500" : ""}
                                    />
                                </div>
                            ))}

                            <p className="text-xs font-medium text-muted-foreground col-span-full mb-2 mt-4">متقدم</p>
                            {[
                                { key: "enableIntentClassification", label: "تصنيف النية" },
                                { key: "enableFewShotLearning", label: "التعلم Few-Shot" },
                                { key: "enableStructuredOutput", label: "مخرجات منظمة" },
                                { key: "enableServices", label: "الخدمات" },
                            ].map(({ key, label }) => (
                                <div key={key} className="flex items-center justify-between py-1">
                                    <div className="flex items-center gap-2">
                                        <Label className="font-normal">{label}</Label>
                                        {limits?._overrides?.[key as keyof OverrideStatus] && (
                                            <Button
                                                variant="ghost"
                                                size="sm"
                                                className="h-5 text-xs text-amber-600 hover:text-amber-700 px-1"
                                                onClick={() => handleClearField(key)}
                                                disabled={saving}
                                            >
                                                <RotateCcw className="h-3 w-3" />
                                            </Button>
                                        )}
                                    </div>
                                    <Switch
                                        checked={getValue(key as keyof TenantAILimits) as boolean}
                                        onCheckedChange={(v) => updateField(key as keyof TenantAILimits, v as never)}
                                        disabled={!canEdit}
                                        className={limits?._overrides?.[key as keyof OverrideStatus] ? "data-[state=checked]:bg-amber-500" : ""}
                                    />
                                </div>
                            ))}
                        </div>
                    </CardContent>
                </Card>
                {/* Advanced Overrides - Collapsible Sections */}
                {canEdit && (
                    <Card className="md:col-span-2">
                        <CardHeader>
                            <CardTitle className="text-base flex items-center gap-2">
                                <Settings2 className="h-5 w-5" />
                                إعدادات متقدمة (تجاوز الباقة)
                            </CardTitle>
                            <CardDescription>تخصيص إعدادات إضافية لهذا المستأجر — اتركها فارغة لاستخدام القيم الافتراضية للباقة</CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-6">
                            {/* Model Names */}
                            <details className="group">
                                <summary className="cursor-pointer text-sm font-medium text-muted-foreground hover:text-foreground flex items-center gap-1">
                                    <span className="group-open:rotate-90 transition-transform">▶</span>
                                    أسماء النماذج
                                </summary>
                                <div className="grid gap-3 mt-3 md:grid-cols-2">
                                    {[
                                        { key: "geminiModel", label: "نموذج Gemini", ph: "gemini-2.0-flash" },
                                        { key: "groqModel", label: "نموذج Groq", ph: "llama-3.3-70b-versatile" },
                                        { key: "openaiModel", label: "نموذج OpenAI", ph: "gpt-4o-mini" },
                                        { key: "anthropicModel", label: "نموذج Anthropic", ph: "claude-3-haiku-20240307" },
                                        { key: "embeddingModel", label: "نموذج Embedding", ph: "embedding-001" },
                                    ].map(({ key, label, ph }) => (
                                        <div key={key} className="grid gap-1">
                                            <div className="flex items-center justify-between">
                                                <Label className="text-xs">{label}</Label>
                                                {limits?._overrides?.[key as keyof OverrideStatus] && (
                                                    <Button
                                                        variant="ghost"
                                                        size="sm"
                                                        className="h-5 text-xs text-amber-600 hover:text-amber-700 px-1"
                                                        onClick={() => handleClearField(key)}
                                                        disabled={saving}
                                                    >
                                                        <RotateCcw className="h-3 w-3" />
                                                    </Button>
                                                )}
                                            </div>
                                            <Input
                                                placeholder={ph}
                                                value={(form.getValues() as Record<string, unknown>)[key] as string ?? ""}
                                                onChange={(e) => updateField(key as keyof TenantAILimits, (e.target.value || undefined) as never)}
                                                className={limits?._overrides?.[key as keyof OverrideStatus] ? "border-amber-300 bg-amber-50/30" : ""}
                                            />
                                        </div>
                                    ))}
                                    <div className="grid gap-1">
                                        <div className="flex items-center justify-between">
                                            <Label className="text-xs">مزود Embedding</Label>
                                            {limits?._overrides?.embeddingProvider && (
                                                <Button
                                                    variant="ghost"
                                                    size="sm"
                                                    className="h-5 text-xs text-amber-600 hover:text-amber-700 px-1"
                                                    onClick={() => handleClearField("embeddingProvider")}
                                                    disabled={saving}
                                                >
                                                    <RotateCcw className="h-3 w-3" />
                                                </Button>
                                            )}
                                        </div>
                                        <Select
                                            value={getValue("embeddingProvider" as keyof TenantAILimits) as string || ""}
                                            onValueChange={(v) => updateField("embeddingProvider" as keyof TenantAILimits, v as never)}
                                        >
                                            <SelectTrigger className={limits?._overrides?.embeddingProvider ? "border-amber-300 bg-amber-50/30" : ""}><SelectValue placeholder="الافتراضي" /></SelectTrigger>
                                            <SelectContent>
                                                <SelectItem value="gemini">Gemini</SelectItem>
                                                <SelectItem value="openai">OpenAI</SelectItem>
                                            </SelectContent>
                                        </Select>
                                    </div>
                                </div>
                            </details>

                            {/* Task Temperatures & Tokens */}
                            <details className="group">
                                <summary className="cursor-pointer text-sm font-medium text-muted-foreground hover:text-foreground flex items-center gap-1">
                                    <span className="group-open:rotate-90 transition-transform">▶</span>
                                    درجات الحرارة والتوكنات حسب المهمة
                                </summary>
                                <div className="grid gap-3 mt-3 md:grid-cols-3">
                                    {[
                                        { key: "classificationTemperature", label: "حرارة التصنيف", ph: "0.1" },
                                        { key: "summarizationTemperature", label: "حرارة التلخيص", ph: "0.3" },
                                        { key: "analysisTemperature", label: "حرارة التحليل", ph: "0.2" },
                                        { key: "classificationMaxTokens", label: "توكنات التصنيف", ph: "100" },
                                        { key: "summarizationMaxTokens", label: "توكنات التلخيص", ph: "200" },
                                        { key: "analysisMaxTokens", label: "توكنات التحليل", ph: "1000" },
                                    ].map(({ key, label, ph }) => (
                                        <div key={key} className="grid gap-1">
                                            <div className="flex items-center justify-between">
                                                <Label className="text-xs">{label}</Label>
                                                {limits?._overrides?.[key as keyof OverrideStatus] && (
                                                    <Button
                                                        variant="ghost"
                                                        size="sm"
                                                        className="h-5 text-xs text-amber-600 hover:text-amber-700 px-1"
                                                        onClick={() => handleClearField(key)}
                                                        disabled={saving}
                                                    >
                                                        <RotateCcw className="h-3 w-3" />
                                                    </Button>
                                                )}
                                            </div>
                                            <Input
                                                type="number"
                                                step={key.includes("Temperature") ? 0.05 : 1}
                                                min={0}
                                                placeholder={ph}
                                                value={(form.getValues() as Record<string, unknown>)[key] as string ?? ""}
                                                onChange={(e) => updateField(key as keyof TenantAILimits, (e.target.value ? Number(e.target.value) : undefined) as never)}
                                                className={limits?._overrides?.[key as keyof OverrideStatus] ? "border-amber-300 bg-amber-50/30" : ""}
                                            />
                                        </div>
                                    ))}
                                </div>
                            </details>

                            {/* Retry & Failover */}
                            <details className="group">
                                <summary className="cursor-pointer text-sm font-medium text-muted-foreground hover:text-foreground flex items-center gap-1">
                                    <span className="group-open:rotate-90 transition-transform">▶</span>
                                    إعادة المحاولة والتبديل
                                </summary>
                                <div className="grid gap-3 mt-3 md:grid-cols-3">
                                    {[
                                        { key: "maxRetries", label: "أقصى محاولات", ph: "3" },
                                        { key: "initialRetryDelayMs", label: "تأخير المحاولة (مللي ثانية)", ph: "1000" },
                                        { key: "keyCooldownMs", label: "تبريد المفتاح (مللي ثانية)", ph: "300000" },
                                    ].map(({ key, label, ph }) => (
                                        <div key={key} className="grid gap-1">
                                            <div className="flex items-center justify-between">
                                                <Label className="text-xs">{label}</Label>
                                                {limits?._overrides?.[key as keyof OverrideStatus] && (
                                                    <Button
                                                        variant="ghost"
                                                        size="sm"
                                                        className="h-5 text-xs text-amber-600 hover:text-amber-700 px-1"
                                                        onClick={() => handleClearField(key)}
                                                        disabled={saving}
                                                    >
                                                        <RotateCcw className="h-3 w-3" />
                                                    </Button>
                                                )}
                                            </div>
                                            <Input
                                                type="number" min={0} placeholder={ph}
                                                value={(form.getValues() as Record<string, unknown>)[key] as string ?? ""}
                                                onChange={(e) => updateField(key as keyof TenantAILimits, (e.target.value ? parseInt(e.target.value) : undefined) as never)}
                                                className={limits?._overrides?.[key as keyof OverrideStatus] ? "border-amber-300 bg-amber-50/30" : ""}
                                            />
                                        </div>
                                    ))}
                                </div>
                            </details>

                            {/* Context & History */}
                            <details className="group">
                                <summary className="cursor-pointer text-sm font-medium text-muted-foreground hover:text-foreground flex items-center gap-1">
                                    <span className="group-open:rotate-90 transition-transform">▶</span>
                                    السياق والتاريخ
                                </summary>
                                <div className="grid gap-3 mt-3 md:grid-cols-3">
                                    {[
                                        { key: "maxHistoryMessages", label: "أقصى رسائل تاريخية", ph: "20" },
                                        { key: "maxContextChars", label: "أقصى أحرف السياق", ph: "32000" },
                                        { key: "maxMessagesPerSession", label: "أقصى رسائل/جلسة", ph: "100" },
                                        { key: "maxHistoryCharsPerMessage", label: "أحرف/رسالة", ph: "1500" },
                                        { key: "recentMessagesToKeep", label: "رسائل حديثة", ph: "6" },
                                        { key: "charsPerToken", label: "أحرف/توكن", ph: "4" },
                                        { key: "maxRelevantOlderMessages", label: "رسائل قديمة مرتبطة", ph: "4" },
                                        { key: "maxInputMessageLength", label: "أقصى طول الرسالة", ph: "5000" },
                                    ].map(({ key, label, ph }) => (
                                        <div key={key} className="grid gap-1">
                                            <div className="flex items-center justify-between">
                                                <Label className="text-xs">{label}</Label>
                                                {limits?._overrides?.[key as keyof OverrideStatus] && (
                                                    <Button
                                                        variant="ghost"
                                                        size="sm"
                                                        className="h-5 text-xs text-amber-600 hover:text-amber-700 px-1"
                                                        onClick={() => handleClearField(key)}
                                                        disabled={saving}
                                                    >
                                                        <RotateCcw className="h-3 w-3" />
                                                    </Button>
                                                )}
                                            </div>
                                            <Input
                                                type="number" min={0} placeholder={ph}
                                                value={(form.getValues() as Record<string, unknown>)[key] as string ?? ""}
                                                onChange={(e) => updateField(key as keyof TenantAILimits, (e.target.value ? parseInt(e.target.value) : undefined) as never)}
                                                className={limits?._overrides?.[key as keyof OverrideStatus] ? "border-amber-300 bg-amber-50/30" : ""}
                                            />
                                        </div>
                                    ))}
                                    <div className="grid gap-1">
                                        <div className="flex items-center justify-between">
                                            <Label className="text-xs">عتبة الملاءمة (0-1)</Label>
                                            {limits?._overrides?.relevanceThreshold && (
                                                <Button
                                                    variant="ghost"
                                                    size="sm"
                                                    className="h-5 text-xs text-amber-600 hover:text-amber-700 px-1"
                                                    onClick={() => handleClearField("relevanceThreshold")}
                                                    disabled={saving}
                                                >
                                                    <RotateCcw className="h-3 w-3" />
                                                </Button>
                                            )}
                                        </div>
                                        <Input
                                            type="number" min={0} max={1} step={0.05} placeholder="0.3"
                                            value={(form.getValues() as Record<string, unknown>)["relevanceThreshold"] as string ?? ""}
                                            onChange={(e) => updateField("relevanceThreshold" as keyof TenantAILimits, (e.target.value ? parseFloat(e.target.value) : undefined) as never)}
                                            className={limits?._overrides?.relevanceThreshold ? "border-amber-300 bg-amber-50/30" : ""}
                                        />
                                    </div>
                                </div>
                            </details>

                            {/* KB Search & Duplicate Detection */}
                            <details className="group">
                                <summary className="cursor-pointer text-sm font-medium text-muted-foreground hover:text-foreground flex items-center gap-1">
                                    <span className="group-open:rotate-90 transition-transform">▶</span>
                                    البحث في قاعدة المعرفة وكشف التكرار
                                </summary>
                                <div className="grid gap-3 mt-3 md:grid-cols-3">
                                    {[
                                        { key: "kbMatchCount", label: "نتائج البحث", ph: "5" },
                                        { key: "duplicateCheckHoursBack", label: "ساعات الفحص", ph: "24" },
                                        { key: "duplicateBlockHours", label: "ساعات الحظر", ph: "2" },
                                    ].map(({ key, label, ph }) => (
                                        <div key={key} className="grid gap-1">
                                            <div className="flex items-center justify-between">
                                                <Label className="text-xs">{label}</Label>
                                                {limits?._overrides?.[key as keyof OverrideStatus] && (
                                                    <Button
                                                        variant="ghost"
                                                        size="sm"
                                                        className="h-5 text-xs text-amber-600 hover:text-amber-700 px-1"
                                                        onClick={() => handleClearField(key)}
                                                        disabled={saving}
                                                    >
                                                        <RotateCcw className="h-3 w-3" />
                                                    </Button>
                                                )}
                                            </div>
                                            <Input
                                                type="number" min={0} placeholder={ph}
                                                value={(form.getValues() as Record<string, unknown>)[key] as string ?? ""}
                                                onChange={(e) => updateField(key as keyof TenantAILimits, (e.target.value ? parseInt(e.target.value) : undefined) as never)}
                                                className={limits?._overrides?.[key as keyof OverrideStatus] ? "border-amber-300 bg-amber-50/30" : ""}
                                            />
                                        </div>
                                    ))}
                                    {[
                                        { key: "kbMatchThreshold", label: "عتبة المطابقة", ph: "0.7" },
                                        { key: "duplicateSimilarityThreshold", label: "عتبة التشابه", ph: "0.4" },
                                        { key: "duplicateBlockThreshold", label: "عتبة الحظر", ph: "0.6" },
                                    ].map(({ key, label, ph }) => (
                                        <div key={key} className="grid gap-1">
                                            <div className="flex items-center justify-between">
                                                <Label className="text-xs">{label} (0-1)</Label>
                                                {limits?._overrides?.[key as keyof OverrideStatus] && (
                                                    <Button
                                                        variant="ghost"
                                                        size="sm"
                                                        className="h-5 text-xs text-amber-600 hover:text-amber-700 px-1"
                                                        onClick={() => handleClearField(key)}
                                                        disabled={saving}
                                                    >
                                                        <RotateCcw className="h-3 w-3" />
                                                    </Button>
                                                )}
                                            </div>
                                            <Input
                                                type="number" min={0} max={1} step={0.05} placeholder={ph}
                                                value={(form.getValues() as Record<string, unknown>)[key] as string ?? ""}
                                                onChange={(e) => updateField(key as keyof TenantAILimits, (e.target.value ? parseFloat(e.target.value) : undefined) as never)}
                                                className={limits?._overrides?.[key as keyof OverrideStatus] ? "border-amber-300 bg-amber-50/30" : ""}
                                            />
                                        </div>
                                    ))}
                                </div>
                            </details>

                            {/* Context Display Limits */}
                            <details className="group">
                                <summary className="cursor-pointer text-sm font-medium text-muted-foreground hover:text-foreground flex items-center gap-1">
                                    <span className="group-open:rotate-90 transition-transform">▶</span>
                                    حدود عرض السياق
                                </summary>
                                <div className="grid gap-3 mt-3 md:grid-cols-3">
                                    {[
                                        { key: "maxServicesInContext", label: "خدمات في السياق", ph: "15" },
                                        { key: "maxDistrictsInContext", label: "مناطق في السياق", ph: "20" },
                                        { key: "maxProductCategoriesInContext", label: "فئات منتجات", ph: "10" },
                                        { key: "maxProductsPerCategoryInContext", label: "منتجات/فئة", ph: "8" },
                                        { key: "customerProfileTicketLimit", label: "تذاكر الملف الشخصي", ph: "5" },
                                        { key: "summaryMaxChars", label: "أقصى أحرف الملخص", ph: "500" },
                                        { key: "embeddingMaxInputChars", label: "أقصى أحرف Embedding", ph: "2000" },
                                        { key: "minMessagesForTicketAnalysis", label: "رسائل قبل تحليل التذكرة", ph: "3" },
                                    ].map(({ key, label, ph }) => (
                                        <div key={key} className="grid gap-1">
                                            <div className="flex items-center justify-between">
                                                <Label className="text-xs">{label}</Label>
                                                {limits?._overrides?.[key as keyof OverrideStatus] && (
                                                    <Button
                                                        variant="ghost"
                                                        size="sm"
                                                        className="h-5 text-xs text-amber-600 hover:text-amber-700 px-1"
                                                        onClick={() => handleClearField(key)}
                                                        disabled={saving}
                                                    >
                                                        <RotateCcw className="h-3 w-3" />
                                                    </Button>
                                                )}
                                            </div>
                                            <Input
                                                type="number" min={0} placeholder={ph}
                                                value={(form.getValues() as Record<string, unknown>)[key] as string ?? ""}
                                                onChange={(e) => updateField(key as keyof TenantAILimits, (e.target.value ? parseInt(e.target.value) : undefined) as never)}
                                                className={limits?._overrides?.[key as keyof OverrideStatus] ? "border-amber-300 bg-amber-50/30" : ""}
                                            />
                                        </div>
                                    ))}
                                    <div className="grid gap-1">
                                        <div className="flex items-center justify-between">
                                            <Label className="text-xs">عتبة ثقة المشاكل (0-1)</Label>
                                            {limits?._overrides?.multiProblemConfidenceThreshold && (
                                                <Button
                                                    variant="ghost"
                                                    size="sm"
                                                    className="h-5 text-xs text-amber-600 hover:text-amber-700 px-1"
                                                    onClick={() => handleClearField("multiProblemConfidenceThreshold")}
                                                    disabled={saving}
                                                >
                                                    <RotateCcw className="h-3 w-3" />
                                                </Button>
                                            )}
                                        </div>
                                        <Input
                                            type="number" min={0} max={1} step={0.05} placeholder="0.3"
                                            value={(form.getValues() as Record<string, unknown>)["multiProblemConfidenceThreshold"] as string ?? ""}
                                            onChange={(e) => updateField("multiProblemConfidenceThreshold" as keyof TenantAILimits, (e.target.value ? parseFloat(e.target.value) : undefined) as never)}
                                            className={limits?._overrides?.multiProblemConfidenceThreshold ? "border-amber-300 bg-amber-50/30" : ""}
                                        />
                                    </div>
                                </div>
                            </details>

                            {/* Rate Limits & Channels */}
                            <details className="group">
                                <summary className="cursor-pointer text-sm font-medium text-muted-foreground hover:text-foreground flex items-center gap-1">
                                    <span className="group-open:rotate-90 transition-transform">▶</span>
                                    حدود المعدل والقنوات
                                </summary>
                                <div className="grid gap-3 mt-3 md:grid-cols-3">
                                    {[
                                        { key: "cooldownAfterLimitSeconds", label: "فترة التهدئة (ثواني)", ph: "60" },
                                        { key: "contactMessagesPerDay", label: "رسائل/جهة اتصال/يوم", ph: "30" },
                                        { key: "maxChannels", label: "أقصى عدد قنوات", ph: "2" },
                                    ].map(({ key, label, ph }) => (
                                        <div key={key} className="grid gap-1">
                                            <div className="flex items-center justify-between">
                                                <Label className="text-xs">{label}</Label>
                                                {limits?._overrides?.[key as keyof OverrideStatus] && (
                                                    <Button
                                                        variant="ghost"
                                                        size="sm"
                                                        className="h-5 text-xs text-amber-600 hover:text-amber-700 px-1"
                                                        onClick={() => handleClearField(key)}
                                                        disabled={saving}
                                                    >
                                                        <RotateCcw className="h-3 w-3" />
                                                    </Button>
                                                )}
                                            </div>
                                            <Input
                                                type="number" min={0} placeholder={ph}
                                                value={(form.getValues() as Record<string, unknown>)[key] as string ?? ""}
                                                onChange={(e) => updateField(key as keyof TenantAILimits, (e.target.value ? parseInt(e.target.value) : undefined) as never)}
                                                className={limits?._overrides?.[key as keyof OverrideStatus] ? "border-amber-300 bg-amber-50/30" : ""}
                                            />
                                        </div>
                                    ))}
                                </div>
                            </details>
                        </CardContent>
                    </Card>
                )}
            </div>
                </TabsContent>
            </Tabs>

            {/* Reset Options Dialog */}
            <AlertDialog open={showResetDialog} onOpenChange={setShowResetDialog}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>إعادة الحدود للقيم الافتراضية</AlertDialogTitle>
                        <AlertDialogDescription>
                            اختر نوع الإعادة المطلوبة. سيتم الحفاظ على إحصائيات الاستخدام والعدادات ما لم تختر خلاف ذلك.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <div className="space-y-4 py-4">
                        <div className="flex items-center space-x-2 space-x-reverse">
                            <input
                                type="radio"
                                id="reset-overrides-only"
                                name="reset-type"
                                checked={!resetWithUsage}
                                onChange={() => setResetWithUsage(false)}
                                className="h-4 w-4"
                            />
                            <Label htmlFor="reset-overrides-only" className="cursor-pointer">
                                إعادة الحدود فقط (المحافظة على الاستخدام)
                            </Label>
                        </div>
                        <div className="flex items-center space-x-2 space-x-reverse">
                            <input
                                type="radio"
                                id="reset-all"
                                name="reset-type"
                                checked={resetWithUsage}
                                onChange={() => setResetWithUsage(true)}
                                className="h-4 w-4"
                            />
                            <Label htmlFor="reset-all" className="cursor-pointer text-red-600">
                                إعادة الحدود والعدادات (إعادة ضبط كاملة)
                            </Label>
                        </div>
                        {resetWithUsage && (
                            <p className="text-xs text-red-500 bg-red-50 p-2 rounded">
                                تحذير: سيتم إعادة ضبط عدادات اليوم والشهر والإحصائيات التاريخية!
                            </p>
                        )}
                    </div>
                    <AlertDialogFooter>
                        <AlertDialogCancel onClick={() => setShowResetDialog(false)}>إلغاء</AlertDialogCancel>
                        <AlertDialogAction 
                            onClick={() => handleReset(resetWithUsage)}
                            className={resetWithUsage ? "bg-red-600 hover:bg-red-700" : ""}
                        >
                            {saving ? <Loader2 className="h-4 w-4 animate-spin ml-2" /> : null}
                            إعادة الضبط
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </div>
    )
}
