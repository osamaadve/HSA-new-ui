/**
 * Manager SLA Settings Page
 * 
 * Manage SLA and escalation settings:
 * - View/edit business hours
 * - Configure escalation thresholds
 * - View pending extension requests
 * - Priority-specific SLA settings
 */

'use client'

import { useState, useEffect, useMemo } from 'react'
import { useAuth } from '@/app/providers'
import { motion } from 'framer-motion'
import {
    Clock, Settings, AlertTriangle, Calendar, RefreshCw,
    Save, Loader2, Building2, Timer, Bell, ChevronRight,
    CheckCircle2, XCircle, Search, Filter, ChevronDown, X, AlertCircle, User
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Slider } from '@/components/ui/slider'
import { Switch } from '@/components/ui/switch'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Badge } from '@/components/ui/badge'
import { Separator } from '@/components/ui/separator'
import { useToast } from '@/components/ui/use-toast'
import { createSupabaseClient } from '@/lib/supabase'
import { SLAExtensionList, PendingExtensionsBadge } from '@/components/sla'
import { SLAExtensionReviewDialog } from '@/components/sla/sla-extension-review-dialog'
import { SLAExtensionRequest } from '@/lib/types/ticket'
import { cn } from '@/lib/utils'
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select'
import {
    Collapsible,
    CollapsibleContent,
    CollapsibleTrigger,
} from '@/components/ui/collapsible'

interface BusinessSettings {
    working_days: number[]
    working_hours_start: string
    working_hours_end: string
    timezone: string
    holiday_dates: string[]
    // Note: escalation_thresholds moved to EscalationSettings
}

interface EscalationSettings {
    auto_escalation_enabled: boolean
    auto_escalation_thresholds: {
        warning_percent: number
        critical_percent: number
        response_threshold_hours: number
        resolution_threshold_hours: number
    }
}

interface Priority {
    id: string
    name: string
    level: number
    color: string
    response_time_hours: number
    resolution_time_hours: number
    is_default: boolean
}

const DAYS_OF_WEEK = [
    { value: 0, label: 'الأحد' },
    { value: 1, label: 'الاثنين' },
    { value: 2, label: 'الثلاثاء' },
    { value: 3, label: 'الأربعاء' },
    { value: 4, label: 'الخميس' },
    { value: 5, label: 'الجمعة' },
    { value: 6, label: 'السبت' },
]

export default function ManagerSLASettingsPage() {
    const [loading, setLoading] = useState(true)
    const [saving, setSaving] = useState(false)
    const [businessSettings, setBusinessSettings] = useState<BusinessSettings | null>(null)
    const [escalationSettings, setEscalationSettings] = useState<EscalationSettings | null>(null)
    const [priorities, setPriorities] = useState<Priority[]>([])
    const [pendingCount, setPendingCount] = useState(0)

    // Extension requests states
    const [extensionRequests, setExtensionRequests] = useState<SLAExtensionRequest[]>([])
    const [extensionsLoading, setExtensionsLoading] = useState(true)
    const [filtersOpen, setFiltersOpen] = useState(false)
    const [extSearchQuery, setExtSearchQuery] = useState('')
    const [extStatusFilter, setExtStatusFilter] = useState<string>('all')
    const [extTypeFilter, setExtTypeFilter] = useState<string>('all')
    const [extDatePreset, setExtDatePreset] = useState<string>('month')
    const [extDateFrom, setExtDateFrom] = useState<string>('')
    const [extDateTo, setExtDateTo] = useState<string>('')
    const [selectedRequest, setSelectedRequest] = useState<SLAExtensionRequest | null>(null)
    const [reviewDialogOpen, setReviewDialogOpen] = useState(false)

    const { toast } = useToast()
    const { user } = useAuth()
    const supabase = createSupabaseClient()
    const tenantId = user?.tenant_id

    // Date filter presets
    const DATE_PRESETS = [
        { value: 'today', label: 'اليوم' },
        { value: 'week', label: 'آخر 7 أيام' },
        { value: 'month', label: 'آخر 30 يوم' },
        { value: 'quarter', label: 'آخر 3 أشهر' },
        { value: 'year', label: 'آخر سنة' },
        { value: 'custom', label: 'تاريخ مخصص' },
    ]

    const loadSettings = async () => {
        if (!tenantId) {
            console.error('No tenant ID available')
            setLoading(false)
            return
        }

        try {
            setLoading(true)

            // Load business settings using admin function with tenant_id
            const { data: settingsData, error: settingsError } = await supabase
                .rpc('admin_get_tenant_business_settings', { p_tenant_id: tenantId })

            if (settingsError) throw settingsError

            if (settingsData?.success) {
                setBusinessSettings(settingsData.data)
            }

            // Load escalation settings (thresholds moved here from business_settings)
            const { data: escalationData, error: escalationError } = await supabase
                .rpc('admin_get_tenant_escalation_settings', { tenant_id_param: tenantId })

            if (escalationError) {
                console.error('Failed to load escalation settings:', escalationError)
            } else if (escalationData?.success) {
                setEscalationSettings({
                    auto_escalation_enabled: escalationData.settings.auto_escalation_enabled || false,
                    auto_escalation_thresholds: escalationData.settings.auto_escalation_thresholds || {
                        warning_percent: 50,
                        critical_percent: 80,
                        response_threshold_hours: 24,
                        resolution_threshold_hours: 72
                    }
                })
            }

            // Load priorities using API route
            const prioritiesResponse = await fetch(`/api/admin/tenants/${tenantId}/priorities`)
            if (prioritiesResponse.ok) {
                const prioritiesData = await prioritiesResponse.json()
                setPriorities(prioritiesData.data || [])
            }

            // Load pending extension count
            const { data: countData } = await supabase.rpc('get_pending_extension_count')
            if (countData?.success) {
                setPendingCount(countData.count || 0)
            }

        } catch (error: any) {
            console.error('Failed to load settings:', error)
            toast({
                title: 'خطأ',
                description: 'فشل في تحميل الإعدادات',
                variant: 'destructive'
            })
        } finally {
            setLoading(false)
        }
    }

    const loadExtensionRequests = async () => {
        try {
            setExtensionsLoading(true)

            const { data, error } = await supabase.rpc('get_extension_requests', {
                p_ticket_id: null,
                p_status: null,
                p_limit: 500,
                p_offset: 0
            })

            if (error) throw error

            if (data?.success) {
                setExtensionRequests(data.requests || [])
            }
        } catch (error) {
            console.error('Failed to load extension requests:', error)
        } finally {
            setExtensionsLoading(false)
        }
    }

    // Calculate date range from preset
    const getExtDateRange = () => {
        const now = new Date()
        let from: Date | null = null
        let to: Date = now

        switch (extDatePreset) {
            case 'today':
                from = new Date(new Date().setHours(0, 0, 0, 0))
                break
            case 'week':
                from = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000)
                break
            case 'month':
                from = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000)
                break
            case 'quarter':
                from = new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000)
                break
            case 'year':
                from = new Date(now.getTime() - 365 * 24 * 60 * 60 * 1000)
                break
            case 'custom':
                from = extDateFrom ? new Date(extDateFrom) : null
                to = extDateTo ? new Date(extDateTo) : now
                break
        }

        return { from, to }
    }

    // Filter extension requests
    const filteredExtRequests = useMemo(() => {
        const { from, to } = getExtDateRange()

        return extensionRequests.filter(request => {
            // Status filter
            if (extStatusFilter !== 'all' && request.status !== extStatusFilter) {
                return false
            }

            // Date filter
            const requestDate = new Date(request.created_at)
            if (from && requestDate < from) return false
            if (to && requestDate > to) return false

            // Extension type filter
            if (extTypeFilter !== 'all' && request.extension_type !== extTypeFilter) {
                return false
            }

            // Search query
            if (extSearchQuery.trim()) {
                const query = extSearchQuery.toLowerCase()
                const ticketNumber = (request as any).ticket_number?.toLowerCase() || ''
                const ticketId = request.ticket_id.toLowerCase()
                const reason = request.reason.toLowerCase()
                const requesterName = request.requester?.full_name?.toLowerCase() || ''

                if (!ticketNumber.includes(query) &&
                    !ticketId.includes(query) &&
                    !reason.includes(query) &&
                    !requesterName.includes(query)) {
                    return false
                }
            }

            return true
        })
    }, [extensionRequests, extSearchQuery, extStatusFilter, extTypeFilter, extDatePreset, extDateFrom, extDateTo])

    const extPendingCount = filteredExtRequests.filter(r => r.status === 'pending').length
    const extApprovedCount = filteredExtRequests.filter(r => r.status === 'approved').length
    const extRejectedCount = filteredExtRequests.filter(r => r.status === 'rejected').length
    const hasActiveExtFilters = extSearchQuery || extStatusFilter !== 'all' || extTypeFilter !== 'all' || extDatePreset !== 'month'

    const clearExtFilters = () => {
        setExtSearchQuery('')
        setExtStatusFilter('all')
        setExtTypeFilter('all')
        setExtDatePreset('month')
        setExtDateFrom('')
        setExtDateTo('')
    }

    const formatExtDate = (dateStr: string) => {
        return new Date(dateStr).toLocaleString('ar-SA', {
            dateStyle: 'short',
            timeStyle: 'short'
        })
    }

    const handleRequestClick = (request: SLAExtensionRequest) => {
        if (request.status === 'pending') {
            setSelectedRequest(request)
            setReviewDialogOpen(true)
        }
    }

    useEffect(() => {
        if (tenantId) {
            loadSettings()
            loadExtensionRequests()
        }
    }, [tenantId])

    const handleSaveBusinessSettings = async () => {
        if (!businessSettings || !tenantId) return

        try {
            setSaving(true)

            const { data, error } = await supabase.rpc('admin_update_tenant_business_settings', {
                p_tenant_id: tenantId,
                p_settings: {
                    working_days: businessSettings.working_days,
                    working_hours_start: businessSettings.working_hours_start,
                    working_hours_end: businessSettings.working_hours_end,
                    timezone: businessSettings.timezone
                }
            })

            if (error) throw error

            toast({
                title: 'تم الحفظ',
                description: 'تم حفظ إعدادات العمل بنجاح'
            })
        } catch (error: any) {
            toast({
                title: 'خطأ',
                description: error.message || 'فشل في حفظ الإعدادات',
                variant: 'destructive'
            })
        } finally {
            setSaving(false)
        }
    }

    const toggleWorkingDay = (day: number) => {
        if (!businessSettings) return

        const currentDays = businessSettings.working_days
        const newDays = currentDays.includes(day)
            ? currentDays.filter(d => d !== day)
            : [...currentDays, day].sort()

        setBusinessSettings({
            ...businessSettings,
            working_days: newDays
        })
    }

    const updateEscalationThreshold = (key: keyof EscalationSettings['auto_escalation_thresholds'], value: number) => {
        if (!escalationSettings) return

        setEscalationSettings({
            ...escalationSettings,
            auto_escalation_thresholds: {
                ...escalationSettings.auto_escalation_thresholds,
                [key]: value
            }
        })
    }

    const handleSaveEscalationSettings = async () => {
        if (!escalationSettings || !tenantId) return

        try {
            setSaving(true)

            const { data, error } = await supabase.rpc('admin_update_tenant_escalation_settings', {
                tenant_id_param: tenantId,
                p_settings: {
                    auto_escalation_enabled: escalationSettings.auto_escalation_enabled,
                    auto_escalation_thresholds: escalationSettings.auto_escalation_thresholds
                }
            })

            if (error) throw error

            toast({
                title: 'تم الحفظ',
                description: 'تم حفظ إعدادات التصعيد بنجاح'
            })
        } catch (error: any) {
            toast({
                title: 'خطأ',
                description: error.message || 'فشل في حفظ الإعدادات',
                variant: 'destructive'
            })
        } finally {
            setSaving(false)
        }
    }

    if (loading) {
        return (
            <div className="flex items-center justify-center min-h-[400px]">
                <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
            </div>
        )
    }

    return (
        <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="container mx-auto py-6 space-y-6"
        >
            {/* Header */}
            <div className="flex items-center justify-between">
                <div>
                    <h1 className="text-2xl font-bold flex items-center gap-2">
                        <Clock className="h-6 w-6" />
                        إعدادات SLA والتصعيد
                    </h1>
                    <p className="text-muted-foreground mt-1">
                        إدارة إعدادات اتفاقية مستوى الخدمة وعتبات التصعيد
                    </p>
                </div>
                <div className="flex items-center gap-2">
                    {pendingCount > 0 && (
                        <Badge variant="destructive" className="gap-1">
                            <Bell className="h-3 w-3" />
                            {pendingCount} طلب تمديد معلق
                        </Badge>
                    )}
                    <Button variant="outline" size="sm" onClick={loadSettings}>
                        <RefreshCw className="h-4 w-4 ml-2" />
                        تحديث
                    </Button>
                </div>
            </div>

            <Tabs defaultValue="thresholds" className="space-y-6">
                <TabsList className="grid w-full grid-cols-4">
                    <TabsTrigger value="thresholds" className="gap-2">
                        <AlertTriangle className="h-4 w-4" />
                        عتبات التصعيد
                    </TabsTrigger>
                    <TabsTrigger value="business-hours" className="gap-2">
                        <Building2 className="h-4 w-4" />
                        ساعات العمل
                    </TabsTrigger>
                    <TabsTrigger value="priorities" className="gap-2">
                        <Timer className="h-4 w-4" />
                        أولويات SLA
                    </TabsTrigger>
                    <TabsTrigger value="extensions" className="gap-2">
                        <Clock className="h-4 w-4" />
                        طلبات التمديد
                        {pendingCount > 0 && (
                            <Badge variant="destructive" className="h-5 min-w-5 px-1 text-[10px]">
                                {pendingCount}
                            </Badge>
                        )}
                    </TabsTrigger>
                </TabsList>

                {/* Escalation Thresholds Tab */}
                <TabsContent value="thresholds" className="space-y-6">
                    <Card>
                        <CardHeader>
                            <CardTitle className="flex items-center gap-2">
                                <AlertTriangle className="h-5 w-5 text-amber-500" />
                                عتبات التصعيد
                            </CardTitle>
                            <CardDescription>
                                تحديد متى يتم إظهار تحذيرات SLA والتصعيد التلقائي
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-8">
                            {escalationSettings && (
                                <>
                                    {/* Auto-escalation toggle */}
                                    <div className="flex items-center justify-between rounded-lg border p-4">
                                        <div className="space-y-0.5">
                                            <Label className="text-base">تفعيل التصعيد التلقائي</Label>
                                            <p className="text-sm text-muted-foreground">
                                                تصعيد التذاكر تلقائياً عند تجاوز الحدود الزمنية
                                            </p>
                                        </div>
                                        <Switch
                                            checked={escalationSettings.auto_escalation_enabled}
                                            onCheckedChange={(checked) =>
                                                setEscalationSettings({
                                                    ...escalationSettings,
                                                    auto_escalation_enabled: checked,
                                                })
                                            }
                                        />
                                    </div>

                                    {/* Warning Threshold */}
                                    <div className="space-y-4">
                                        <div className="flex items-center justify-between">
                                            <div>
                                                <Label className="text-base">عتبة التحذير</Label>
                                                <p className="text-sm text-muted-foreground">
                                                    عرض تحذير عند استهلاك هذه النسبة من الوقت
                                                </p>
                                            </div>
                                            <Badge variant="outline" className="bg-amber-50 text-amber-700 border-amber-200">
                                                {escalationSettings.auto_escalation_thresholds.warning_percent}%
                                            </Badge>
                                        </div>
                                        <Slider
                                            value={[escalationSettings.auto_escalation_thresholds.warning_percent]}
                                            onValueChange={([v]) => updateEscalationThreshold('warning_percent', v)}
                                            min={10}
                                            max={90}
                                            step={5}
                                            className="py-2"
                                        />
                                        <div className="h-2 bg-muted rounded-full overflow-hidden">
                                            <div
                                                className="h-full bg-amber-500 transition-all"
                                                style={{ width: `${escalationSettings.auto_escalation_thresholds.warning_percent}%` }}
                                            />
                                        </div>
                                    </div>

                                    <Separator />

                                    {/* Critical Threshold */}
                                    <div className="space-y-4">
                                        <div className="flex items-center justify-between">
                                            <div>
                                                <Label className="text-base">عتبة الحرجة</Label>
                                                <p className="text-sm text-muted-foreground">
                                                    عرض تنبيه حرج عند استهلاك هذه النسبة
                                                </p>
                                            </div>
                                            <Badge variant="outline" className="bg-orange-50 text-orange-700 border-orange-200">
                                                {escalationSettings.auto_escalation_thresholds.critical_percent}%
                                            </Badge>
                                        </div>
                                        <Slider
                                            value={[escalationSettings.auto_escalation_thresholds.critical_percent]}
                                            onValueChange={([v]) => updateEscalationThreshold('critical_percent', v)}
                                            min={50}
                                            max={99}
                                            step={5}
                                            className="py-2"
                                        />
                                        <div className="h-2 bg-muted rounded-full overflow-hidden">
                                            <div
                                                className="h-full bg-orange-500 transition-all"
                                                style={{ width: `${escalationSettings.auto_escalation_thresholds.critical_percent}%` }}
                                            />
                                        </div>
                                    </div>

                                    <div className="flex justify-end pt-4">
                                        <Button onClick={handleSaveEscalationSettings} disabled={saving}>
                                            {saving && <Loader2 className="ml-2 h-4 w-4 animate-spin" />}
                                            <Save className="ml-2 h-4 w-4" />
                                            حفظ التغييرات
                                        </Button>
                                    </div>
                                </>
                            )}
                        </CardContent>
                    </Card>
                </TabsContent>

                {/* Business Hours Tab */}
                <TabsContent value="business-hours" className="space-y-6">
                    <Card>
                        <CardHeader>
                            <CardTitle className="flex items-center gap-2">
                                <Building2 className="h-5 w-5 text-blue-500" />
                                ساعات العمل
                            </CardTitle>
                            <CardDescription>
                                تحديد أيام وساعات العمل لحساب SLA
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-6">
                            {businessSettings && (
                                <>
                                    {/* Working Days */}
                                    <div className="space-y-3">
                                        <Label className="text-base">أيام العمل</Label>
                                        <div className="flex flex-wrap gap-2">
                                            {DAYS_OF_WEEK.map((day) => (
                                                <Button
                                                    key={day.value}
                                                    variant={businessSettings.working_days.includes(day.value) ? "default" : "outline"}
                                                    size="sm"
                                                    onClick={() => toggleWorkingDay(day.value)}
                                                    className="min-w-[80px]"
                                                >
                                                    {businessSettings.working_days.includes(day.value) && (
                                                        <CheckCircle2 className="ml-1 h-3 w-3" />
                                                    )}
                                                    {day.label}
                                                </Button>
                                            ))}
                                        </div>
                                    </div>

                                    <Separator />

                                    {/* Working Hours */}
                                    <div className="grid grid-cols-2 gap-6">
                                        <div className="space-y-2">
                                            <Label>بداية الدوام</Label>
                                            <Input
                                                type="time"
                                                value={businessSettings.working_hours_start}
                                                onChange={(e) => setBusinessSettings({
                                                    ...businessSettings,
                                                    working_hours_start: e.target.value
                                                })}
                                            />
                                        </div>
                                        <div className="space-y-2">
                                            <Label>نهاية الدوام</Label>
                                            <Input
                                                type="time"
                                                value={businessSettings.working_hours_end}
                                                onChange={(e) => setBusinessSettings({
                                                    ...businessSettings,
                                                    working_hours_end: e.target.value
                                                })}
                                            />
                                        </div>
                                    </div>

                                    <Separator />

                                    {/* Timezone */}
                                    <div className="space-y-2">
                                        <Label>المنطقة الزمنية</Label>
                                        <Input
                                            value={businessSettings.timezone}
                                            onChange={(e) => setBusinessSettings({
                                                ...businessSettings,
                                                timezone: e.target.value
                                            })}
                                            placeholder="UTC"
                                        />
                                    </div>

                                    <div className="flex justify-end pt-4">
                                        <Button onClick={handleSaveBusinessSettings} disabled={saving}>
                                            {saving && <Loader2 className="ml-2 h-4 w-4 animate-spin" />}
                                            <Save className="ml-2 h-4 w-4" />
                                            حفظ التغييرات
                                        </Button>
                                    </div>
                                </>
                            )}
                        </CardContent>
                    </Card>
                </TabsContent>

                {/* Priorities Tab */}
                <TabsContent value="priorities" className="space-y-6">
                    <Card>
                        <CardHeader>
                            <CardTitle className="flex items-center gap-2">
                                <Timer className="h-5 w-5 text-purple-500" />
                                إعدادات SLA حسب الأولوية
                            </CardTitle>
                            <CardDescription>
                                عرض مهل الاستجابة والحل لكل مستوى أولوية
                            </CardDescription>
                        </CardHeader>
                        <CardContent>
                            <div className="space-y-4">
                                {priorities.map((priority) => (
                                    <div
                                        key={priority.id}
                                        className="flex items-center justify-between p-4 border rounded-lg hover:bg-muted/50 transition-colors"
                                    >
                                        <div className="flex items-center gap-3">
                                            <div
                                                className="w-3 h-3 rounded-full"
                                                style={{ backgroundColor: priority.color || '#6b7280' }}
                                            />
                                            <div>
                                                <div className="font-medium flex items-center gap-2">
                                                    {priority.name}
                                                    {priority.is_default && (
                                                        <Badge variant="secondary" className="text-xs">افتراضي</Badge>
                                                    )}
                                                </div>
                                                <div className="text-sm text-muted-foreground">
                                                    المستوى {priority.level}
                                                </div>
                                            </div>
                                        </div>

                                        <div className="flex items-center gap-6 text-sm">
                                            <div className="text-center">
                                                <div className="text-muted-foreground">الاستجابة</div>
                                                <div className="font-medium text-blue-600">
                                                    {priority.response_time_hours} ساعة
                                                </div>
                                            </div>
                                            <div className="text-center">
                                                <div className="text-muted-foreground">الحل</div>
                                                <div className="font-medium text-green-600">
                                                    {priority.resolution_time_hours} ساعة
                                                </div>
                                            </div>
                                            <ChevronRight className="h-4 w-4 text-muted-foreground" />
                                        </div>
                                    </div>
                                ))}

                                {priorities.length === 0 && (
                                    <div className="text-center py-8 text-muted-foreground">
                                        <Timer className="h-8 w-8 mx-auto mb-2 opacity-50" />
                                        <p>لم يتم تحديد أولويات</p>
                                    </div>
                                )}
                            </div>
                        </CardContent>
                    </Card>
                </TabsContent>

                {/* Extension Requests Tab */}
                <TabsContent value="extensions" className="space-y-6">
                    {/* Advanced Filters */}
                    <Card>
                        <CardHeader
                            className="cursor-pointer hover:bg-muted/50 transition-colors"
                            onClick={() => setFiltersOpen(!filtersOpen)}
                        >
                            <div className="flex items-center justify-between">
                                <div className="flex items-center gap-2">
                                    <Filter className="h-4 w-4" />
                                    <CardTitle className="text-base">فلاتر البحث المتقدم</CardTitle>
                                    {hasActiveExtFilters && (
                                        <Badge variant="secondary" className="text-xs">
                                            فلاتر نشطة
                                        </Badge>
                                    )}
                                </div>
                                <ChevronDown className={cn(
                                    "h-4 w-4 transition-transform",
                                    filtersOpen && "rotate-180"
                                )} />
                            </div>
                        </CardHeader>
                        {filtersOpen && (
                            <CardContent className="pt-0 space-y-4">
                                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
                                    <div className="space-y-2">
                                        <Label>بحث</Label>
                                        <div className="relative">
                                            <Search className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                                            <Input
                                                placeholder="رقم التذكرة، السبب، اسم الموظف..."
                                                value={extSearchQuery}
                                                onChange={(e) => setExtSearchQuery(e.target.value)}
                                                className="pr-9"
                                            />
                                        </div>
                                    </div>
                                    <div className="space-y-2">
                                        <Label>الحالة</Label>
                                        <select
                                            value={extStatusFilter}
                                            onChange={(e) => setExtStatusFilter(e.target.value)}
                                            className="w-full h-10 px-3 rounded-md border border-input bg-background text-sm"
                                        >
                                            <option value="all">الكل</option>
                                            <option value="pending">قيد الانتظار</option>
                                            <option value="approved">موافق عليه</option>
                                            <option value="rejected">مرفوض</option>
                                        </select>
                                    </div>
                                    <div className="space-y-2">
                                        <Label>نوع التمديد</Label>
                                        <select
                                            value={extTypeFilter}
                                            onChange={(e) => setExtTypeFilter(e.target.value)}
                                            className="w-full h-10 px-3 rounded-md border border-input bg-background text-sm"
                                        >
                                            <option value="all">الكل</option>
                                            <option value="response">تمديد الرد</option>
                                            <option value="resolution">تمديد الحل</option>
                                        </select>
                                    </div>
                                    <div className="space-y-2">
                                        <Label>الفترة الزمنية</Label>
                                        <select
                                            value={extDatePreset}
                                            onChange={(e) => setExtDatePreset(e.target.value)}
                                            className="w-full h-10 px-3 rounded-md border border-input bg-background text-sm"
                                        >
                                            {DATE_PRESETS.map(preset => (
                                                <option key={preset.value} value={preset.value}>
                                                    {preset.label}
                                                </option>
                                            ))}
                                        </select>
                                    </div>
                                    <div className="space-y-2">
                                        <Label className="invisible">إجراءات</Label>
                                        <Button
                                            variant="outline"
                                            onClick={clearExtFilters}
                                            disabled={!hasActiveExtFilters}
                                            className="w-full"
                                        >
                                            <X className="h-4 w-4 ml-2" />
                                            مسح الفلاتر
                                        </Button>
                                    </div>
                                </div>
                                {extDatePreset === 'custom' && (
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t">
                                        <div className="space-y-2">
                                            <Label>من تاريخ</Label>
                                            <Input type="date" value={extDateFrom} onChange={(e) => setExtDateFrom(e.target.value)} />
                                        </div>
                                        <div className="space-y-2">
                                            <Label>إلى تاريخ</Label>
                                            <Input type="date" value={extDateTo} onChange={(e) => setExtDateTo(e.target.value)} />
                                        </div>
                                    </div>
                                )}
                                <div className="flex items-center gap-2 text-sm text-muted-foreground pt-2 border-t">
                                    <span>النتائج:</span>
                                    <Badge variant="outline">{filteredExtRequests.length} طلب</Badge>
                                    <span>من أصل</span>
                                    <Badge variant="outline">{extensionRequests.length} طلب</Badge>
                                </div>
                            </CardContent>
                        )}
                    </Card>

                    {/* Stats Cards */}
                    <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                        <Card>
                            <CardContent className="p-4">
                                <div className="flex items-center gap-3">
                                    <div className="p-2 rounded-full bg-primary/10">
                                        <Clock className="h-5 w-5 text-primary" />
                                    </div>
                                    <div>
                                        <p className="text-2xl font-bold">{filteredExtRequests.length}</p>
                                        <p className="text-sm text-muted-foreground">إجمالي الطلبات</p>
                                    </div>
                                </div>
                            </CardContent>
                        </Card>
                        <Card>
                            <CardContent className="p-4">
                                <div className="flex items-center gap-3">
                                    <div className="p-2 rounded-full bg-amber-100">
                                        <AlertCircle className="h-5 w-5 text-amber-600" />
                                    </div>
                                    <div>
                                        <p className="text-2xl font-bold">{extPendingCount}</p>
                                        <p className="text-sm text-muted-foreground">قيد الانتظار</p>
                                    </div>
                                </div>
                            </CardContent>
                        </Card>
                        <Card>
                            <CardContent className="p-4">
                                <div className="flex items-center gap-3">
                                    <div className="p-2 rounded-full bg-emerald-100">
                                        <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                                    </div>
                                    <div>
                                        <p className="text-2xl font-bold">{extApprovedCount}</p>
                                        <p className="text-sm text-muted-foreground">موافق عليها</p>
                                    </div>
                                </div>
                            </CardContent>
                        </Card>
                        <Card>
                            <CardContent className="p-4">
                                <div className="flex items-center gap-3">
                                    <div className="p-2 rounded-full bg-red-100">
                                        <XCircle className="h-5 w-5 text-red-600" />
                                    </div>
                                    <div>
                                        <p className="text-2xl font-bold">{extRejectedCount}</p>
                                        <p className="text-sm text-muted-foreground">مرفوضة</p>
                                    </div>
                                </div>
                            </CardContent>
                        </Card>
                    </div>

                    {/* Extension Requests List */}
                    <Card>
                        <CardHeader>
                            <div className="flex items-center justify-between">
                                <div>
                                    <CardTitle className="flex items-center gap-2">
                                        <Clock className="h-5 w-5 text-amber-500" />
                                        طلبات تمديد SLA
                                    </CardTitle>
                                    <CardDescription>مراجعة والموافقة على طلبات التمديد من الموظفين</CardDescription>
                                </div>
                                <Button variant="outline" size="sm" onClick={loadExtensionRequests}>
                                    <RefreshCw className="h-4 w-4 ml-2" />
                                    تحديث
                                </Button>
                            </div>
                        </CardHeader>
                        <CardContent>
                            {extensionsLoading ? (
                                <div className="flex justify-center py-12">
                                    <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
                                </div>
                            ) : filteredExtRequests.length === 0 ? (
                                <div className="text-center py-12 text-muted-foreground">
                                    <Clock className="h-12 w-12 mx-auto mb-3 opacity-50" />
                                    <p className="text-lg">لا توجد طلبات تمديد</p>
                                    {hasActiveExtFilters && (
                                        <Button variant="outline" onClick={clearExtFilters} className="mt-4">
                                            <X className="h-4 w-4 ml-2" />
                                            مسح الفلاتر
                                        </Button>
                                    )}
                                </div>
                            ) : (
                                <div className="space-y-3 max-h-[600px] overflow-y-auto">
                                    {filteredExtRequests.map((request) => (
                                        <div
                                            key={request.id}
                                            className={cn(
                                                "flex items-start gap-4 p-4 border rounded-lg transition-colors",
                                                request.status === 'pending'
                                                    ? "cursor-pointer hover:bg-amber-50/50 border-amber-200 bg-amber-50/30"
                                                    : "bg-muted/20"
                                            )}
                                            onClick={() => handleRequestClick(request)}
                                        >
                                            <div className="mt-1">
                                                {request.status === 'pending' && <AlertCircle className="h-5 w-5 text-amber-500" />}
                                                {request.status === 'approved' && <CheckCircle2 className="h-5 w-5 text-emerald-500" />}
                                                {request.status === 'rejected' && <XCircle className="h-5 w-5 text-red-500" />}
                                            </div>
                                            <div className="flex-1 min-w-0">
                                                <div className="flex items-center gap-3 mb-2 flex-wrap">
                                                    <span className="font-medium">التذكرة #{(request as any).ticket_number || request.ticket_id.slice(0, 8)}</span>
                                                    <Badge variant="secondary">{request.extension_type === 'response' ? 'تمديد الرد' : 'تمديد الحل'}</Badge>
                                                    <span className="text-sm font-medium text-primary">+{request.extension_hours} ساعة</span>
                                                    {request.status === 'pending' && <Badge variant="outline" className="bg-amber-50 text-amber-700 border-amber-200">قيد الانتظار</Badge>}
                                                    {request.status === 'approved' && <Badge variant="outline" className="bg-emerald-50 text-emerald-700 border-emerald-200">موافق عليه</Badge>}
                                                    {request.status === 'rejected' && <Badge variant="outline" className="bg-red-50 text-red-700 border-red-200">مرفوض</Badge>}
                                                </div>
                                                <p className="text-sm text-muted-foreground mb-2"><strong>السبب:</strong> {request.reason}</p>
                                                <div className="flex items-center gap-4 text-xs text-muted-foreground flex-wrap">
                                                    <span className="flex items-center gap-1"><User className="h-3 w-3" />{request.requester?.full_name}</span>
                                                    <span className="flex items-center gap-1"><Calendar className="h-3 w-3" />{formatExtDate(request.created_at)}</span>
                                                </div>
                                                {request.status !== 'pending' && request.reviewer && (
                                                    <div className="mt-3 pt-3 border-t text-sm">
                                                        <span className="text-muted-foreground">{request.status === 'approved' ? 'وافق عليه:' : 'رفضه:'} </span>
                                                        <span className="font-medium">{request.reviewer.full_name}</span>
                                                    </div>
                                                )}
                                            </div>
                                            {request.status === 'pending' && <ChevronRight className="h-5 w-5 text-muted-foreground" />}
                                        </div>
                                    ))}
                                </div>
                            )}
                        </CardContent>
                    </Card>

                    <SLAExtensionReviewDialog
                        open={reviewDialogOpen}
                        onOpenChange={setReviewDialogOpen}
                        request={selectedRequest}
                        onSuccess={loadExtensionRequests}
                    />
                </TabsContent>
            </Tabs>
        </motion.div>
    )
}
