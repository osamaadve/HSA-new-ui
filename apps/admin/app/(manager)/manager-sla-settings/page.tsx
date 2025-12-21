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

import { useState, useEffect } from 'react'
import { useAuth } from '@/app/providers'
import { motion } from 'framer-motion'
import {
    Clock, Settings, AlertTriangle, Calendar, RefreshCw,
    Save, Loader2, Building2, Timer, Bell, ChevronRight,
    CheckCircle2, XCircle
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
import { cn } from '@/lib/utils'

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
    const { toast } = useToast()
    const { user } = useAuth()
    const supabase = createSupabaseClient()
    const tenantId = user?.tenant_id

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

    useEffect(() => {
        if (tenantId) {
            loadSettings()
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
                    <Card>
                        <CardHeader>
                            <CardTitle className="flex items-center gap-2">
                                <Clock className="h-5 w-5 text-amber-500" />
                                طلبات تمديد SLA
                            </CardTitle>
                            <CardDescription>
                                مراجعة والموافقة على طلبات التمديد من الموظفين
                            </CardDescription>
                        </CardHeader>
                        <CardContent>
                            <SLAExtensionList showPendingOnly />
                        </CardContent>
                    </Card>
                </TabsContent>
            </Tabs>
        </motion.div>
    )
}
