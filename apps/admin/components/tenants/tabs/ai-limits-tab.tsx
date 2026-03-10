"use client"

import { useState, useEffect, useCallback } from "react"
import { Tenant } from "@/lib/types/tenant"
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
} from "lucide-react"
import { useToast } from "@/components/ui/use-toast"

interface AILimitsTabProps {
    tenant: Tenant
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
    // Model settings
    primaryAiProvider: string
    fallbackEnabled: boolean
    modelTemperature: number
    maxResponseTokens: number
    maxInputMessageLength: number
    // Context
    maxHistoryMessages: number
    maxContextChars: number
    maxMessagesPerSession: number
    // Features
    enableConversationState: boolean
    enableMultiProblemDetection: boolean
    enableProblemRefinement: boolean
    enableEntityExtraction: boolean
    enableIntentClassification: boolean
    enableFewShotLearning: boolean
    enableSmartContext: boolean
    enableDuplicateDetection: boolean
    enableStructuredOutput: boolean
    enableCivilServices: boolean
    enableConversationSummary: boolean
    enableCustomerProfile: boolean
    enableBusinessHoursContext: boolean
    enableKnowledgeBase: boolean
    enableTicketCreation: boolean
    enableHumanHandoff: boolean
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
    // Usage
    usage: {
        messagesToday: number
        messagesThisMonth: number
        tokensThisMonth: number
        totalMessagesAllTime: number
        totalTokensAllTime: number
        totalSessionsAllTime: number
        totalTicketsCreated: number
        totalEscalations: number
    }
}

export function AILimitsTab({ tenant }: AILimitsTabProps) {
    const { toast } = useToast()
    const { hasPermission } = useAdminPermissions()
    const canEdit = hasPermission('tenant_settings.ai_limits_edit')
    const [loading, setLoading] = useState(true)
    const [saving, setSaving] = useState(false)
    const [limits, setLimits] = useState<TenantAILimits | null>(null)
    const [editLimits, setEditLimits] = useState<Partial<TenantAILimits>>({})

    const fetchLimits = useCallback(async () => {
        try {
            setLoading(true)
            const response = await fetch(`/api/tenants/${tenant.id}/ai-limits`)
            if (!response.ok) throw new Error("Failed to fetch")
            const data = await response.json()
            setLimits(data.limits)
            setEditLimits({})
        } catch {
            toast({
                title: "خطأ",
                description: "فشل في تحميل حدود الذكاء الاصطناعي",
                variant: "destructive",
            })
        } finally {
            setLoading(false)
        }
    }, [tenant.id, toast])

    useEffect(() => {
        fetchLimits()
    }, [fetchLimits])

    const handleSave = async () => {
        if (Object.keys(editLimits).length === 0) return

        setSaving(true)
        try {
            const response = await fetch(`/api/tenants/${tenant.id}/ai-limits`, {
                method: "PUT",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(editLimits),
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

    const handleReset = async () => {
        setSaving(true)
        try {
            const response = await fetch(`/api/tenants/${tenant.id}/ai-limits`, {
                method: "DELETE",
            })

            if (!response.ok) throw new Error("Failed to reset")

            toast({
                title: "تمت الإعادة",
                description: "تمت إعادة الحدود للإعدادات الافتراضية للباقة",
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
        }
    }

    const updateField = <K extends keyof TenantAILimits>(
        field: K,
        value: TenantAILimits[K]
    ) => {
        setEditLimits(prev => ({ ...prev, [field]: value }))
    }

    const getValue = <K extends keyof TenantAILimits>(field: K): TenantAILimits[K] => {
        return field in editLimits
            ? (editLimits[field] as TenantAILimits[K])
            : (limits?.[field] as TenantAILimits[K])
    }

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

    const hasChanges = Object.keys(editLimits).length > 0

    return (
        <div className="space-y-6">
            {/* Header with Save/Reset */}
            <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                    <div className="p-2 rounded-lg bg-gradient-to-br from-violet-500 to-purple-600">
                        <Zap className="h-6 w-6 text-white" />
                    </div>
                    <div>
                        <h2 className="text-lg font-semibold">حدود الذكاء الاصطناعي</h2>
                        <p className="text-sm text-muted-foreground">
                            الباقة: <Badge variant="outline">{limits.subscriptionTier}</Badge>
                        </p>
                    </div>
                </div>
                {canEdit && (
                    <div className="flex gap-2">
                        <Button
                            variant="outline"
                            onClick={handleReset}
                            disabled={saving}
                        >
                            <RotateCcw className="h-4 w-4 ml-2" />
                            إعادة للباقة
                        </Button>
                        <Button
                            onClick={handleSave}
                            disabled={saving || !hasChanges}
                        >
                            {saving ? (
                                <Loader2 className="h-4 w-4 ml-2 animate-spin" />
                            ) : (
                                <Save className="h-4 w-4 ml-2" />
                            )}
                            حفظ التغييرات
                        </Button>
                    </div>
                )}
            </div>

            {/* Usage Stats */}
            <div className="grid gap-4 md:grid-cols-4">
                <Card>
                    <CardHeader className="pb-2">
                        <CardTitle className="text-sm font-medium flex items-center gap-2">
                            <MessageSquare className="h-4 w-4" />
                            رسائل اليوم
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
                        <CardTitle className="text-sm font-medium flex items-center gap-2">
                            <TrendingUp className="h-4 w-4" />
                            رسائل الشهر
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

            {/* Main Settings */}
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
                            <Label>رسائل يومية</Label>
                            <Input
                                type="number"
                                min={0}
                                placeholder={String(limits.messagesPerDay || "غير محدود")}
                                value={editLimits.messagesPerDay ?? ""}
                                onChange={(e) => updateField("messagesPerDay", e.target.value ? parseInt(e.target.value) : null)}
                                disabled={!canEdit}
                            />
                        </div>
                        <div className="grid gap-2">
                            <Label>رسائل شهرية</Label>
                            <Input
                                type="number"
                                min={0}
                                placeholder={String(limits.messagesPerMonth || "غير محدود")}
                                value={editLimits.messagesPerMonth ?? ""}
                                onChange={(e) => updateField("messagesPerMonth", e.target.value ? parseInt(e.target.value) : null)}
                                disabled={!canEdit}
                            />
                        </div>
                        <div className="grid gap-2">
                            <Label>رسائل في الدقيقة</Label>
                            <Input
                                type="number"
                                min={1}
                                max={60}
                                value={getValue("messagesPerMinute")}
                                onChange={(e) => updateField("messagesPerMinute", parseInt(e.target.value))}
                                disabled={!canEdit}
                            />
                        </div>
                        <div className="grid gap-2">
                            <Label>رسائل في الساعة</Label>
                            <Input
                                type="number"
                                min={1}
                                max={1000}
                                value={getValue("messagesPerHour")}
                                onChange={(e) => updateField("messagesPerHour", parseInt(e.target.value))}
                                disabled={!canEdit}
                            />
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
                            <Label>مزود AI الأساسي</Label>
                            <Select
                                value={getValue("primaryAiProvider")}
                                onValueChange={(v) => updateField("primaryAiProvider", v)}
                                disabled={!canEdit}
                            >
                                <SelectTrigger>
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="groq">Groq (Llama 3.3 - مجاني)</SelectItem>
                                    <SelectItem value="gemini">Google Gemini</SelectItem>
                                </SelectContent>
                            </Select>
                        </div>
                        <div className="flex items-center justify-between">
                            <div className="space-y-0.5">
                                <Label>تفعيل المزود الاحتياطي</Label>
                                <p className="text-xs text-muted-foreground">
                                    استخدام مزود بديل عند الفشل
                                </p>
                            </div>
                            <Switch
                                checked={getValue("fallbackEnabled")}
                                onCheckedChange={(v) => updateField("fallbackEnabled", v)}
                                disabled={!canEdit}
                            />
                        </div>
                        <div className="grid gap-2">
                            <Label>درجة الحرارة ({getValue("modelTemperature")})</Label>
                            <Input
                                type="range"
                                min={0}
                                max={2}
                                step={0.1}
                                value={getValue("modelTemperature")}
                                onChange={(e) => updateField("modelTemperature", parseFloat(e.target.value))}
                                disabled={!canEdit}
                            />
                            <p className="text-xs text-muted-foreground">
                                0 = حتمي، 2 = إبداعي
                            </p>
                        </div>
                        <div className="grid gap-2">
                            <Label>الحد الأقصى لرموز الرد</Label>
                            <Input
                                type="number"
                                min={128}
                                max={8192}
                                value={getValue("maxResponseTokens")}
                                onChange={(e) => updateField("maxResponseTokens", parseInt(e.target.value))}
                                disabled={!canEdit}
                            />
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
                            <Label>مستوى تصفية المحتوى</Label>
                            <Select
                                value={getValue("contentFilterLevel")}
                                onValueChange={(v) => updateField("contentFilterLevel", v)}
                                disabled={!canEdit}
                            >
                                <SelectTrigger>
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="off">إيقاف</SelectItem>
                                    <SelectItem value="standard">قياسي</SelectItem>
                                    <SelectItem value="strict">صارم</SelectItem>
                                </SelectContent>
                            </Select>
                        </div>
                        <div className="grid gap-2">
                            <Label>التصعيد التلقائي بعد (دورات)</Label>
                            <Input
                                type="number"
                                min={1}
                                max={50}
                                placeholder="غير مفعل"
                                value={getValue("autoEscalateAfterTurns") ?? ""}
                                onChange={(e) => updateField("autoEscalateAfterTurns", e.target.value ? parseInt(e.target.value) : null)}
                                disabled={!canEdit}
                            />
                        </div>
                        <div className="flex items-center justify-between">
                            <div className="space-y-0.5">
                                <Label>التصعيد عند المشاعر السلبية</Label>
                                <p className="text-xs text-muted-foreground">
                                    تصعيد تلقائي عند اكتشاف غضب
                                </p>
                            </div>
                            <Switch
                                checked={getValue("escalateOnNegativeSentiment")}
                                onCheckedChange={(v) => updateField("escalateOnNegativeSentiment", v)}
                                disabled={!canEdit}
                            />
                        </div>
                        <div className="flex items-center justify-between">
                            <div className="space-y-0.5">
                                <Label>تفعيل الذكاء الاصطناعي</Label>
                                <p className="text-xs text-muted-foreground">
                                    تشغيل/إيقاف AI للمستأجر
                                </p>
                            </div>
                            <Switch
                                checked={getValue("aiEnabled")}
                                onCheckedChange={(v) => updateField("aiEnabled", v)}
                                disabled={!canEdit}
                            />
                        </div>
                    </CardContent>
                </Card>

                {/* Features */}
                <Card>
                    <CardHeader>
                        <CardTitle className="text-base flex items-center gap-2">
                            <Brain className="h-5 w-5" />
                            الميزات المتقدمة
                        </CardTitle>
                        <CardDescription>تفعيل/إيقاف ميزات الذكاء الاصطناعي</CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-3">
                        {[
                            { key: "enableKnowledgeBase", label: "قاعدة المعرفة" },
                            { key: "enableTicketCreation", label: "إنشاء التذاكر" },
                            { key: "enableHumanHandoff", label: "التحويل للبشر" },
                            { key: "enableDuplicateDetection", label: "كشف التكرار" },
                            { key: "enableEntityExtraction", label: "استخراج الكيانات" },
                            { key: "enableConversationSummary", label: "ملخص المحادثة" },
                            { key: "enableSmartContext", label: "السياق الذكي" },
                            { key: "enableFewShotLearning", label: "التعلم Few-Shot" },
                        ].map(({ key, label }) => (
                            <div key={key} className="flex items-center justify-between py-1">
                                <Label className="font-normal">{label}</Label>
                                <Switch
                                    checked={getValue(key as keyof TenantAILimits) as boolean}
                                    onCheckedChange={(v) => updateField(key as keyof TenantAILimits, v as never)}
                                    disabled={!canEdit}
                                />
                            </div>
                        ))}
                    </CardContent>
                </Card>
            </div>

            {/* Suspension Warning */}
            {limits.suspendedUntil && new Date(limits.suspendedUntil) > new Date() && (
                <Card className="border-red-200 bg-red-50 dark:bg-red-950/20">
                    <CardHeader>
                        <CardTitle className="text-base text-red-700 dark:text-red-400 flex items-center gap-2">
                            <AlertCircle className="h-5 w-5" />
                            الذكاء الاصطناعي معلق
                        </CardTitle>
                    </CardHeader>
                    <CardContent>
                        <p className="text-sm text-red-600 dark:text-red-300">
                            معلق حتى: {new Date(limits.suspendedUntil).toLocaleDateString("ar-SA")}
                        </p>
                        {limits.suspensionReason && (
                            <p className="text-sm text-red-600 dark:text-red-300 mt-1">
                                السبب: {limits.suspensionReason}
                            </p>
                        )}
                    </CardContent>
                </Card>
            )}
        </div>
    )
}
