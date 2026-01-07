"use client"

import { useState, useEffect } from "react"
import { Loader2, Settings, Check, AlertCircle, Info } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Switch } from "@/components/ui/switch"
import { Label } from "@/components/ui/label"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { useToast } from "@/components/ui/use-toast"
import { Skeleton } from "@/components/ui/skeleton"
import { Alert, AlertDescription } from "@/components/ui/alert"

interface TeamEscalationSettings {
    allow_agent_escalation: boolean
    allowed_target_teams: string[]
    require_manager_approval: boolean
    auto_assign_on_receive: boolean
    notify_on_incoming_escalation: string[]
    max_escalations_per_ticket: number | null
    escalation_cooldown_minutes: number | null
}

interface Team {
    id: string
    name: string
    manager_name?: string
}

interface GlobalEscalationSettings {
    escalation_enabled: boolean
    max_escalations_per_ticket: number
    escalation_cooldown_hours: number
    require_escalation_reason: boolean
    auto_escalation_enabled: boolean
    auto_escalation_thresholds: {
        warning_percent: number
        critical_percent: number
        response_threshold_hours: number
        resolution_threshold_hours: number
    }
}

interface ManagerEscalationSettingsPanelProps {
    teamId: string
    teamName?: string
    className?: string
}

export function ManagerEscalationSettingsPanel({
    teamId,
    teamName = "",
    className,
}: ManagerEscalationSettingsPanelProps) {
    const { toast } = useToast()
    const [loading, setLoading] = useState(true)
    const [saving, setSaving] = useState(false)
    const [settings, setSettings] = useState<TeamEscalationSettings>({
        allow_agent_escalation: true,
        allowed_target_teams: [],
        require_manager_approval: false,
        auto_assign_on_receive: false,
        notify_on_incoming_escalation: ["manager"],
        max_escalations_per_ticket: null,
        escalation_cooldown_minutes: null,
    })
    const [availableTeams, setAvailableTeams] = useState<Team[]>([])
    const [displayTeamName, setDisplayTeamName] = useState(teamName)
    const [globalSettings, setGlobalSettings] = useState<GlobalEscalationSettings | null>(null)

    // Fetch current settings
    useEffect(() => {
        if (teamId) {
            fetchSettings()
        }
    }, [teamId])

    const fetchSettings = async () => {
        try {
            setLoading(true)
            const response = await fetch(
                `/api/manager/team/escalation-settings?team_id=${teamId}`
            )

            if (!response.ok) {
                const errorData = await response.json().catch(() => ({}))
                throw new Error(errorData.error || "Failed to fetch settings")
            }

            const data = await response.json()

            if (data.success && data.settings) {
                setSettings({
                    allow_agent_escalation: data.settings.allow_agent_escalation ?? true,
                    allowed_target_teams: data.settings.allowed_target_teams ?? [],
                    require_manager_approval: data.settings.require_manager_approval ?? false,
                    auto_assign_on_receive: data.settings.auto_assign_on_receive ?? false,
                    notify_on_incoming_escalation: data.settings.notify_on_incoming_escalation ?? ["manager"],
                    max_escalations_per_ticket: data.settings.max_escalations_per_ticket ?? null,
                    escalation_cooldown_minutes: data.settings.escalation_cooldown_minutes ?? null,
                })
                setDisplayTeamName(data.team_name || teamName)
            }

            // Fetch available teams for selection (from admin matrix)
            await fetchAvailableTeams()

            // Fetch global settings to show admin limits
            await fetchGlobalSettings()
        } catch (error) {
            console.error("Error fetching settings:", error)
            toast({
                title: "خطأ",
                description: error instanceof Error ? error.message : "فشل في جلب إعدادات التصعيد",
                variant: "destructive",
            })
        } finally {
            setLoading(false)
        }
    }

    const fetchAvailableTeams = async () => {
        try {
            // Fetch only teams allowed by admin matrix for this source team
            const response = await fetch(
                `/api/manager/team/allowed-escalation-targets?team_id=${teamId}`
            )
            if (response.ok) {
                const data = await response.json()
                if (data.success) {
                    setAvailableTeams(data.allowed_targets || [])

                    // If admin hasn't allowed any targets, show message
                    if (data.allowed_targets?.length === 0) {
                        console.log('No admin-allowed escalation targets for this team')
                    }
                }
            }
        } catch (error) {
            console.error("Error fetching allowed teams:", error)
        }
    }

    const fetchGlobalSettings = async () => {
        try {
            const response = await fetch('/api/manager/global-escalation-settings')
            if (response.ok) {
                const data = await response.json()
                if (data.success && data.settings) {
                    setGlobalSettings(data.settings)
                }
            }
        } catch (error) {
            console.error("Error fetching global settings:", error)
        }
    }

    const handleSave = async () => {
        try {
            setSaving(true)

            const response = await fetch(
                `/api/manager/team/escalation-settings`,
                {
                    method: "PATCH",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                        team_id: teamId,
                        ...settings
                    }),
                }
            )

            const data = await response.json()

            if (!response.ok || !data.success) {
                throw new Error(data.error || "فشل حفظ الإعدادات")
            }

            toast({
                title: "نجاح",
                description: "تم حفظ إعدادات التصعيد",
            })
        } catch (error) {
            console.error("Error saving settings:", error)
            toast({
                title: "خطأ",
                description: error instanceof Error ? error.message : "فشل حفظ الإعدادات",
                variant: "destructive",
            })
        } finally {
            setSaving(false)
        }
    }

    const toggleTeam = (teamId: string) => {
        setSettings((prev) => ({
            ...prev,
            allowed_target_teams: prev.allowed_target_teams.includes(teamId)
                ? prev.allowed_target_teams.filter((id) => id !== teamId)
                : [...prev.allowed_target_teams, teamId],
        }))
    }

    const toggleNotification = (type: string) => {
        setSettings((prev) => ({
            ...prev,
            notify_on_incoming_escalation: prev.notify_on_incoming_escalation.includes(type)
                ? prev.notify_on_incoming_escalation.filter((t) => t !== type)
                : [...prev.notify_on_incoming_escalation, type],
        }))
    }

    if (loading) {
        return (
            <Card className={className}>
                <CardHeader>
                    <Skeleton className="h-6 w-48" />
                    <Skeleton className="h-4 w-64" />
                </CardHeader>
                <CardContent className="space-y-4">
                    <Skeleton className="h-10 w-full" />
                    <Skeleton className="h-10 w-full" />
                    <Skeleton className="h-10 w-full" />
                </CardContent>
            </Card>
        )
    }

    return (
        <Card className={className}>
            <CardHeader>
                <CardTitle className="flex items-center gap-2">
                    <Settings className="h-5 w-5" />
                    إعدادات التصعيد
                </CardTitle>
                <CardDescription>
                    إعدادات التصعيد لفريق {displayTeamName}
                </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
                {/* Global Settings Info (Admin-configured) */}
                {globalSettings && (
                    <Alert className="border-blue-200 bg-blue-50">
                        <Info className="h-4 w-4 text-blue-600" />
                        <AlertDescription>
                            <div className="space-y-2 text-sm">
                                <p className="font-medium text-blue-800">الإعدادات العامة (من المسؤول)</p>
                                <div className="grid grid-cols-2 gap-2 text-blue-700">
                                    <span>التصعيد مفعل: {globalSettings.escalation_enabled ? '✓ نعم' : '✗ لا'}</span>
                                    <span>الحد الأقصى للتصعيدات: {globalSettings.max_escalations_per_ticket}</span>
                                    <span>فترة الانتظار: {globalSettings.escalation_cooldown_hours} ساعة</span>
                                    <span>سبب التصعيد مطلوب: {globalSettings.require_escalation_reason ? '✓ نعم' : '✗ لا'}</span>
                                    {globalSettings.auto_escalation_enabled && (
                                        <>
                                            <span>التصعيد التلقائي: ✓ مفعل</span>
                                            <span>تحذير عند: {globalSettings.auto_escalation_thresholds?.warning_percent}%</span>
                                        </>
                                    )}
                                </div>
                            </div>
                        </AlertDescription>
                    </Alert>
                )}
                {/* Allow Agent Escalation */}
                <div className="flex items-center justify-between">
                    <div className="space-y-0.5">
                        <Label htmlFor="allow-escalation">السماح للموظفين بالتصعيد</Label>
                        <p className="text-sm text-muted-foreground">
                            تمكين الموظفين من تصعيد التذاكر لفرق أخرى
                        </p>
                    </div>
                    <Switch
                        id="allow-escalation"
                        checked={settings.allow_agent_escalation}
                        onCheckedChange={(checked) =>
                            setSettings((prev) => ({ ...prev, allow_agent_escalation: checked }))
                        }
                    />
                </div>

                {/* Allowed Target Teams */}
                {settings.allow_agent_escalation && (
                    <div className="space-y-3">
                        <Label>الفرق المسموح التصعيد إليها</Label>
                        <div className="rounded-lg border p-3 space-y-2 max-h-48 overflow-y-auto">
                            {availableTeams.length === 0 ? (
                                <div className="text-center py-4">
                                    <Alert variant="default" className="border-amber-200 bg-amber-50">
                                        <AlertCircle className="h-4 w-4" />
                                        <AlertDescription>
                                            <p className="text-sm text-amber-800">
                                                لا توجد فرق متاحة للتصعيد
                                            </p>
                                            <p className="text-xs text-amber-600 mt-1">
                                                يجب على المسؤول إضافة مسارات التصعيد في مصفوفة التصعيد أولاً
                                            </p>
                                        </AlertDescription>
                                    </Alert>
                                </div>
                            ) : (
                                availableTeams.map((team) => (
                                    <div
                                        key={team.id}
                                        className="flex items-center space-x-2 space-x-reverse"
                                    >
                                        <Checkbox
                                            id={`team-${team.id}`}
                                            checked={settings.allowed_target_teams.includes(team.id)}
                                            onCheckedChange={() => toggleTeam(team.id)}
                                        />
                                        <Label
                                            htmlFor={`team-${team.id}`}
                                            className="flex-1 cursor-pointer"
                                        >
                                            {team.name}
                                            {team.manager_name && (
                                                <span className="text-xs text-muted-foreground mr-2">
                                                    ({team.manager_name})
                                                </span>
                                            )}
                                        </Label>
                                    </div>
                                ))
                            )}
                        </div>
                        <p className="text-xs text-muted-foreground">
                            ملاحظة: يمكنك تفعيل الفرق من القائمة أعلاه فقط (مقيدة بإعدادات المسؤول)
                        </p>
                    </div>
                )}

                {/* Require Manager Approval */}
                <div className="flex items-center justify-between">
                    <div className="space-y-0.5">
                        <Label htmlFor="require-approval">طلب موافقة المدير</Label>
                        <p className="text-sm text-muted-foreground">
                            يجب أن يوافق المدير قبل إتمام التصعيد
                        </p>
                    </div>
                    <Switch
                        id="require-approval"
                        checked={settings.require_manager_approval}
                        onCheckedChange={(checked) =>
                            setSettings((prev) => ({ ...prev, require_manager_approval: checked }))
                        }
                    />
                </div>

                {/* Auto Assign on Receive */}
                <div className="flex items-center justify-between">
                    <div className="space-y-0.5">
                        <Label htmlFor="auto-assign">تعيين تلقائي للتذاكر الواردة</Label>
                        <p className="text-sm text-muted-foreground">
                            تعيين التذاكر المصعدة تلقائياً لموظف متاح
                        </p>
                    </div>
                    <Switch
                        id="auto-assign"
                        checked={settings.auto_assign_on_receive}
                        onCheckedChange={(checked) =>
                            setSettings((prev) => ({ ...prev, auto_assign_on_receive: checked }))
                        }
                    />
                </div>

                {/* Notification Preferences */}
                <div className="space-y-3">
                    <Label>إشعارات التذاكر الواردة</Label>
                    <div className="space-y-2">
                        <div className="flex items-center space-x-2 space-x-reverse">
                            <Checkbox
                                id="notify-manager"
                                checked={settings.notify_on_incoming_escalation.includes("manager")}
                                onCheckedChange={() => toggleNotification("manager")}
                            />
                            <Label htmlFor="notify-manager" className="cursor-pointer">
                                المدير
                            </Label>
                        </div>
                        <div className="flex items-center space-x-2 space-x-reverse">
                            <Checkbox
                                id="notify-agents"
                                checked={settings.notify_on_incoming_escalation.includes("all_agents")}
                                onCheckedChange={() => toggleNotification("all_agents")}
                            />
                            <Label htmlFor="notify-agents" className="cursor-pointer">
                                جميع الموظفين
                            </Label>
                        </div>
                    </div>
                </div>

                {/* Escalation Limits Section */}
                <div className="space-y-4 pt-4 border-t">
                    <div className="space-y-1">
                        <Label className="text-base font-semibold">حدود التصعيد</Label>
                        <p className="text-sm text-muted-foreground">
                            تخصيص حدود التصعيد لهذا الفريق (اتركها فارغة لاستخدام الإعدادات العامة)
                        </p>
                    </div>

                    {/* Max Escalations Per Ticket */}
                    <div className="space-y-2">
                        <Label htmlFor="max-escalations">الحد الأقصى من التصعيدات لكل تذكرة</Label>
                        <Input
                            id="max-escalations"
                            type="number"
                            min={1}
                            max={10}
                            placeholder="الإعداد العام (3)"
                            value={settings.max_escalations_per_ticket ?? ''}
                            onChange={(e) => {
                                const value = e.target.value === '' ? null : parseInt(e.target.value, 10)
                                setSettings((prev) => ({
                                    ...prev,
                                    max_escalations_per_ticket: value
                                }))
                            }}
                            className="w-full max-w-xs"
                        />
                        <p className="text-xs text-muted-foreground">
                            عدد المرات المسموح بها لتصعيد التذكرة الواحدة (1-10)
                        </p>
                    </div>

                    {/* Escalation Cooldown Minutes */}
                    <div className="space-y-2">
                        <Label htmlFor="cooldown-minutes">فترة الانتظار بين التصعيدات (بالدقائق)</Label>
                        <Input
                            id="cooldown-minutes"
                            type="number"
                            min={0}
                            max={1440}
                            placeholder="الإعداد العام (60)"
                            value={settings.escalation_cooldown_minutes ?? ''}
                            onChange={(e) => {
                                const value = e.target.value === '' ? null : parseInt(e.target.value, 10)
                                setSettings((prev) => ({
                                    ...prev,
                                    escalation_cooldown_minutes: value
                                }))
                            }}
                            className="w-full max-w-xs"
                        />
                        <p className="text-xs text-muted-foreground">
                            الوقت الذي يجب انتظاره بين كل تصعيد والآخر (0-1440 دقيقة = 24 ساعة)
                        </p>
                    </div>
                </div>

                {/* Save Button */}
                <div className="flex justify-end pt-4 border-t">
                    <Button onClick={handleSave} disabled={saving}>
                        {saving && <Loader2 className="ml-2 h-4 w-4 animate-spin" />}
                        <Check className="ml-2 h-4 w-4" />
                        حفظ الإعدادات
                    </Button>
                </div>
            </CardContent>
        </Card>
    )
}
