"use client"

import { useState, useEffect } from "react"
import { Loader2, Settings, Check, AlertCircle, Info, Shield, Clock, GitPullRequest, Zap, Bell, Users, ArrowLeftRight } from "lucide-react"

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
    allow_agent_transfer: boolean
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
        allow_agent_transfer: true,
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
                    allow_agent_transfer: data.settings.allow_agent_transfer ?? true,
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
                    <Alert className="border-primary/30 bg-primary/10">
                        <Info className="h-4 w-4 text-primary" />
                        <AlertDescription>
                            <div className="space-y-2 text-sm">
                                <p className="font-medium text-primary">الإعدادات العامة (من المسؤول)</p>
                                <div className="grid grid-cols-2 gap-2 text-primary">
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
                {/* Zone 1: SLA & Velocity Control */}
                <div className="rounded-lg border bg-card text-card-foreground shadow-sm overflow-hidden">
                    <div className="flex items-center gap-2 p-4 border-b bg-muted/20 dark:bg-muted/10">
                        <Clock className="h-5 w-5 text-primary dark:text-primary" />
                        <div>
                            <h3 className="font-semibold leading-none tracking-tight">سرعة ووتيرة العمل</h3>
                            <p className="text-sm text-muted-foreground mt-1">التحكم في سرعة تدفق التذاكر وحدود التصعيد</p>
                        </div>
                    </div>
                    <div className="p-4 grid gap-6 md:grid-cols-2">
                        {/* Max Escalations */}
                        <div className="space-y-2">
                            <Label htmlFor="max-escalations" className="flex items-center justify-between">
                                <span>الحد الأقصى للتصعيدات</span>
                                {settings.max_escalations_per_ticket !== null && (
                                    <span className="text-[10px] bg-warning/10 text-warning dark:bg-warning/30 dark:text-warning px-2 py-0.5 rounded-full border border-warning/30 dark:border-warning">تخصيص</span>
                                )}
                            </Label>
                            <div className="relative">
                                <Input
                                    id="max-escalations"
                                    type="number"
                                    min={1}
                                    max={10}
                                    placeholder={`تلقائي (${globalSettings?.max_escalations_per_ticket ?? 3})`}
                                    value={settings.max_escalations_per_ticket ?? ''}
                                    onChange={(e) => {
                                        const value = e.target.value === '' ? null : parseInt(e.target.value, 10)
                                        setSettings((prev) => ({ ...prev, max_escalations_per_ticket: value }))
                                    }}
                                    className="bg-background dark:bg-background/50"
                                />
                                {settings.max_escalations_per_ticket && settings.max_escalations_per_ticket > 5 && (
                                    <p className="text-[11px] text-warning dark:text-warning mt-1 flex items-center gap-1">
                                        <AlertCircle className="h-3 w-3" />
                                        قيم عالية قد تسبب تكرار التصعيد
                                    </p>
                                )}
                            </div>
                        </div>

                        {/* Cooldown Minutes */}
                        <div className="space-y-2">
                            <Label htmlFor="cooldown-minutes" className="flex items-center justify-between">
                                <span>فترة الانتظار (دقائق)</span>
                                {settings.escalation_cooldown_minutes !== null ? (
                                    <span className="text-[10px] bg-warning/10 text-warning dark:bg-warning/30 dark:text-warning px-2 py-0.5 rounded-full border border-warning/30 dark:border-warning">تخصيص</span>
                                ) : (
                                    <span className="text-[10px] bg-primary/10 text-primary dark:bg-primary/30 dark:text-primary px-2 py-0.5 rounded-full border border-primary/30 dark:border-primary">تلقائي: {globalSettings ? globalSettings.escalation_cooldown_hours * 60 : 60} دقيقة</span>
                                )}
                            </Label>
                            <div className="relative">
                                <Input
                                    id="cooldown-minutes"
                                    type="number"
                                    min={0}
                                    max={1440}
                                    placeholder={`تلقائي (${globalSettings ? globalSettings.escalation_cooldown_hours * 60 : 60} دقيقة)`}
                                    value={settings.escalation_cooldown_minutes ?? ''}
                                    onChange={(e) => {
                                        const value = e.target.value === '' ? null : parseInt(e.target.value, 10)
                                        setSettings((prev) => ({ ...prev, escalation_cooldown_minutes: value }))
                                    }}
                                    className="bg-background dark:bg-background/50"
                                />
                            </div>
                            <p className="text-[11px] text-muted-foreground">
                                أدخل القيمة بالدقائق لتجاوز الإعداد العام ({globalSettings?.escalation_cooldown_hours ?? 1} ساعة)
                            </p>
                        </div>
                    </div>
                </div>

                {/* Zone 2: Routing Control */}
                <div className="rounded-lg border bg-card text-card-foreground shadow-sm overflow-hidden">
                    <div className="flex items-center gap-2 p-4 border-b bg-muted/20 dark:bg-muted/10">
                        <GitPullRequest className="h-5 w-5 text-primary dark:text-primary" />
                        <div>
                            <h3 className="font-semibold leading-none tracking-tight">التحكم في التوجيه</h3>
                            <p className="text-sm text-muted-foreground mt-1">تقييد الفرق التي يمكن لموظفيك التصعيد إليها</p>
                        </div>
                    </div>
                    <div className="p-4 space-y-4">
                        <Label>الفرق المسموح التصعيد إليها</Label>
                        <div className="rounded-lg border p-3 space-y-2 max-h-48 overflow-y-auto bg-background/50 /50">
                            {availableTeams.length === 0 ? (
                                <div className="text-center py-4 flex flex-col items-center justify-center text-muted-foreground">
                                    <Shield className="h-8 w-8 mb-2 opacity-20" />
                                    <p className="text-sm font-medium">لا توجد فرق متاحة</p>
                                    <p className="text-xs mt-1">لم يقم المسؤول بتعريف أي مسارات تصعيد لهذا الفريق</p>
                                </div>
                            ) : (
                                availableTeams.map((team) => (
                                    <div key={team.id} className="flex items-center p-2 rounded hover:bg-card text-card-foreground dark:hover:bg-foreground/80 transition-colors border border-transparent hover:border-border-subtle dark:hover:border-foreground/80">
                                        <Checkbox
                                            id={`team-${team.id}`}
                                            checked={settings.allowed_target_teams.includes(team.id)}
                                            onCheckedChange={() => toggleTeam(team.id)}
                                            className="ms-3"
                                        />
                                        <label htmlFor={`team-${team.id}`} className="flex-1 cursor-pointer select-none grid">
                                            <span className="text-sm font-medium text-foreground dark:text-muted-foreground/70">{team.name}</span>
                                            {team.manager_name && (
                                                <span className="text-xs text-muted-foreground dark:text-muted-foreground">مدير الفريق: {team.manager_name}</span>
                                            )}
                                        </label>
                                        {settings.allowed_target_teams.includes(team.id) && (
                                            <span className="ms-2 flex h-2 w-2 rounded-full bg-success shadow-sm shadow-green-200 dark:shadow-none" />
                                        )}
                                    </div>
                                ))
                            )}
                        </div>
                        <div className="flex items-center gap-2 text-xs text-muted-foreground bg-primary/10 dark:bg-primary/30 p-2 rounded border border-primary/30 dark:border-primary">
                            <Info className="h-3 w-3 text-primary dark:text-primary" />
                            <span>يتم عرض الفرق التي سمح بها مسؤول النظام فقط. يمكنك تقييد القائمة لتقليل الأخطاء.</span>
                        </div>
                    </div>
                </div>

                {/* Zone 3: Governance & QA */}
                <div className="rounded-lg border bg-card text-card-foreground shadow-sm overflow-hidden">
                    <div className="flex items-center gap-2 p-4 border-b bg-muted/20 dark:bg-muted/10">
                        <Shield className="h-5 w-5 text-success dark:text-success" />
                        <div>
                            <h3 className="font-semibold leading-none tracking-tight">الحوكمة وضبط الجودة</h3>
                            <p className="text-sm text-muted-foreground mt-1">صلاحيات الموظفين والموافقات</p>
                        </div>
                    </div>
                    <div className="p-4 space-y-6">
                        {/* Allow Agent Escalation */}
                        <div className="flex items-start justify-between">
                            <div className="space-y-0.5">
                                <Label htmlFor="allow-escalation" className="text-base">السماح للموظفين بالتصعيد</Label>
                                <p className="text-sm text-muted-foreground">
                                    عند التعطيل، يجب على الموظف طلب التصعيد من المدير
                                </p>
                            </div>
                            <Switch
                                id="allow-escalation"
                                checked={settings.allow_agent_escalation}
                                onCheckedChange={(checked) => setSettings((prev) => ({ ...prev, allow_agent_escalation: checked }))}
                            />
                        </div>

                        <div className="h-px bg-border/50" />

                        {/* Allow Agent Transfer */}
                        <div className="flex items-start justify-between">
                            <div className="space-y-0.5">
                                <Label htmlFor="allow-transfer" className="text-base flex items-center gap-2">
                                    <ArrowLeftRight className="h-4 w-4 text-primary" />
                                    السماح بتحويل التذاكر
                                </Label>
                                <p className="text-sm text-muted-foreground">
                                    السماح للموظفين بتحويل التذاكر لزملائهم في نفس الفريق
                                </p>
                            </div>
                            <Switch
                                id="allow-transfer"
                                checked={settings.allow_agent_transfer}
                                onCheckedChange={(checked) => setSettings((prev) => ({ ...prev, allow_agent_transfer: checked }))}
                            />
                        </div>

                        <div className="h-px bg-border/50" />

                        {/* Require Approval */}
                        <div className="flex items-start justify-between">
                            <div className="space-y-0.5">
                                <Label htmlFor="require-approval" className="text-base">مراجعة المدير (QA)</Label>
                                <p className="text-sm text-muted-foreground">
                                    تعليق التصعيدات الواردة حتى موافقة المدير
                                </p>
                            </div>
                            <Switch
                                id="require-approval"
                                checked={settings.require_manager_approval}
                                onCheckedChange={(checked) => setSettings((prev) => ({ ...prev, require_manager_approval: checked }))}
                            />
                        </div>

                        <div className="h-px bg-border/50" />

                        {/* Auto Assign */}
                        <div className="flex items-start justify-between">
                            <div className="space-y-0.5">
                                <div className="flex items-center gap-2">
                                    <Label htmlFor="auto-assign" className="text-base">التعيين التلقائي (Auto-Assign)</Label>
                                    <Zap className="h-3 w-3 text-warning" />
                                </div>
                                <p className="text-sm text-muted-foreground">
                                    التذاكر الواردة يتم تعيينها مباشرة لموظف متاح
                                </p>
                            </div>
                            <Switch
                                id="auto-assign"
                                checked={settings.auto_assign_on_receive}
                                onCheckedChange={(checked) => setSettings((prev) => ({ ...prev, auto_assign_on_receive: checked }))}
                            />
                        </div>
                    </div>
                </div>

                {/* Zone 4: Notifications */}
                <div className="rounded-lg border bg-card text-card-foreground shadow-sm overflow-hidden">
                    <div className="flex items-center gap-2 p-4 border-b bg-muted/20 dark:bg-muted/10">
                        <Bell className="h-5 w-5 text-warning dark:text-warning" />
                        <div>
                            <h3 className="font-semibold leading-none tracking-tight">التنبيهات</h3>
                            <p className="text-sm text-muted-foreground mt-1">من يتم إشعاره عند وصول تذكرة مصعدة</p>
                        </div>
                    </div>
                    <div className="p-4 grid gap-4 sm:grid-cols-2">
                        <div className={`
                            flex items-center gap-3 p-3 rounded-lg border transition-all cursor-pointer
                            ${settings.notify_on_incoming_escalation.includes("manager")
                                ? 'bg-warning/10 border-warning/30 dark:bg-warning/30 dark:border-warning'
                                : 'bg-card text-card-foreground border-border hover:border-warning/30 dark:bg-card dark:hover:border-warning'}
                        `} onClick={() => toggleNotification("manager")}>
                            <Checkbox
                                id="notify-manager"
                                checked={settings.notify_on_incoming_escalation.includes("manager")}
                                className="data-[state=checked]:bg-warning data-[state=checked]:border-warning"
                            />
                            <div className="grid">
                                <Label htmlFor="notify-manager" className="cursor-pointer font-medium">المدير المباشر</Label>
                                <span className="text-xs text-muted-foreground">إشعار فوري للمدير</span>
                            </div>
                        </div>

                        <div className={`
                            flex items-center gap-3 p-3 rounded-lg border transition-all cursor-pointer
                            ${settings.notify_on_incoming_escalation.includes("all_agents")
                                ? 'bg-warning/10 border-warning/30 dark:bg-warning/30 dark:border-warning'
                                : 'bg-card text-card-foreground border-border hover:border-warning/30 dark:bg-card dark:hover:border-warning'}
                        `} onClick={() => toggleNotification("all_agents")}>
                            <Checkbox
                                id="notify-agents"
                                checked={settings.notify_on_incoming_escalation.includes("all_agents")}
                                className="data-[state=checked]:bg-warning data-[state=checked]:border-warning"
                            />
                            <div className="grid">
                                <Label htmlFor="notify-agents" className="cursor-pointer font-medium">جميع الموظفين</Label>
                                <span className="text-xs text-muted-foreground">تنبيه الفريق بأكمله</span>
                            </div>
                        </div>
                    </div>
                </div>

                {/* Save Button */}
                <div className="flex justify-end pt-4 border-t">
                    <Button onClick={handleSave} disabled={saving}>
                        {saving && <Loader2 className="ms-2 h-4 w-4 animate-spin" />}
                        <Check className="ms-2 h-4 w-4" />
                        حفظ الإعدادات
                    </Button>
                </div>
            </CardContent>
        </Card>
    )
}
