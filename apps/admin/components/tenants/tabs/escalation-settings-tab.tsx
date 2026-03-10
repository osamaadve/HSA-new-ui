"use client"

import { useState, useEffect } from "react"
import { Loader2, Settings, Save, AlertTriangle, Check, X } from "lucide-react"
import { useAdminPermissions } from "@/lib/hooks/use-admin-permissions"

import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Switch } from "@/components/ui/switch"
import { Label } from "@/components/ui/label"
import { Input } from "@/components/ui/input"
import { useToast } from "@/components/ui/use-toast"
import { Skeleton } from "@/components/ui/skeleton"
import { Alert, AlertDescription } from "@/components/ui/alert"
import {
    Command,
    CommandEmpty,
    CommandGroup,
    CommandInput,
    CommandItem,
    CommandList,
} from "@/components/ui/command"
import { Badge } from "@/components/ui/badge"
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog"

interface GlobalEscalationSettings {
    // Manual escalation settings
    escalation_enabled: boolean
    require_escalation_reason: boolean
    notify_source_manager_on_escalation: boolean
    max_escalations_per_ticket: number
    escalation_cooldown_hours: number
    allowed_escalation_matrix: {
        allowed_paths: Array<{ from: string; to: string[] }>
    }
    // Auto-escalation settings (moved from business_settings)
    auto_escalation_enabled: boolean
    auto_escalation_thresholds: {
        response_threshold_hours: number
        resolution_threshold_hours: number
        warning_percent: number
        critical_percent: number
    }
    notify_requester_on_escalation: boolean
}

interface Team {
    id: string
    name: string
    manager_name?: string
}

interface EscalationSettingsTabProps {
    tenantId: string
}

export function EscalationSettingsTab({ tenantId }: EscalationSettingsTabProps) {
    const { toast } = useToast()
    const { hasPermission } = useAdminPermissions()
    const canEdit = hasPermission('tenant_settings.escalations')
    const [loading, setLoading] = useState(true)
    const [saving, setSaving] = useState(false)
    const [confirmDisableOpen, setConfirmDisableOpen] = useState(false)
    const [teams, setTeams] = useState<Team[]>([])
    const [settings, setSettings] = useState<GlobalEscalationSettings>({
        escalation_enabled: true,
        require_escalation_reason: true,
        notify_source_manager_on_escalation: true,
        max_escalations_per_ticket: 3,
        escalation_cooldown_hours: 1,
        allowed_escalation_matrix: { allowed_paths: [] },
        // Auto-escalation defaults
        auto_escalation_enabled: false,
        auto_escalation_thresholds: {
            response_threshold_hours: 24,
            resolution_threshold_hours: 72,
            warning_percent: 50,
            critical_percent: 80,
        },
        notify_requester_on_escalation: false,
    })
    const [matrix, setMatrix] = useState<Record<string, Set<string>>>({})
    const [selectedTeamId, setSelectedTeamId] = useState<string | null>(null)

    // Fetch settings when tenant changes
    useEffect(() => {
        if (tenantId) {
            fetchData()
        }
    }, [tenantId])

    const fetchData = async () => {
        try {
            setLoading(true)

            // Fetch teams
            const teamsRes = await fetch(`/api/admin/tenants/${tenantId}/teams`)
            if (teamsRes.ok) {
                const teamsData = await teamsRes.json()
                const teamsList = teamsData.teams?.map((t: { id: string; name: string; manager?: { full_name?: string } }) => ({
                    id: t.id,
                    name: t.name,
                    manager_name: t.manager?.full_name,
                })) || []
                setTeams(teamsList)
                if (teamsList.length > 0) {
                    setSelectedTeamId(teamsList[0].id)
                }
            }

            // Fetch global settings
            const settingsRes = await fetch(`/api/admin/tenants/${tenantId}/escalation-settings`)
            if (settingsRes.ok) {
                const settingsData = await settingsRes.json()
                if (settingsData.success && settingsData.settings) {
                    setSettings(settingsData.settings)

                    // Build matrix from settings
                    const newMatrix: Record<string, Set<string>> = {}
                    settingsData.settings.allowed_escalation_matrix?.allowed_paths?.forEach(
                        (path: { from: string; to: string[] }) => {
                            newMatrix[path.from] = new Set(path.to)
                        }
                    )
                    setMatrix(newMatrix)
                }
            }
        } catch (error) {
            console.error("Error fetching data:", error)
            toast({
                title: "خطأ",
                description: "فشل في جلب الإعدادات",
                variant: "destructive",
            })
        } finally {
            setLoading(false)
        }
    }

    const handleSave = async () => {
        try {
            setSaving(true)

            // Convert matrix to allowed_paths format
            const allowed_paths = Object.entries(matrix)
                .filter(([targets]) => (targets as Set<string>).size > 0)
                .map(([from, targets]) => ({
                    from,
                    to: Array.from(targets as Set<string>),
                }))

            const payload = {
                ...settings,
                allowed_escalation_matrix: { allowed_paths },
            }

            const response = await fetch(
                `/api/admin/tenants/${tenantId}/escalation-settings`,
                {
                    method: "PATCH",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify(payload),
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

    const toggleTargetTeam = (sourceId: string, targetId: string) => {
        setMatrix((prev) => {
            const newMatrix = { ...prev }
            const currentSet = newMatrix[sourceId] || new Set<string>()

            if (currentSet.has(targetId)) {
                const newSet = new Set(currentSet)
                newSet.delete(targetId)
                newMatrix[sourceId] = newSet
            } else {
                newMatrix[sourceId] = new Set([...currentSet, targetId])
            }

            return newMatrix
        })
    }

    const selectAllForTeam = (sourceId: string) => {
        setMatrix((prev) => {
            const newMatrix = { ...prev }
            const otherTeams = teams.filter(t => t.id !== sourceId).map(t => t.id)
            newMatrix[sourceId] = new Set(otherTeams)
            return newMatrix
        })
    }

    const clearAllForTeam = (sourceId: string) => {
        setMatrix((prev) => {
            const newMatrix = { ...prev }
            newMatrix[sourceId] = new Set()
            return newMatrix
        })
    }

    const handleToggleEnabled = (checked: boolean) => {
        if (!checked && settings.escalation_enabled) {
            setConfirmDisableOpen(true)
        } else {
            setSettings((prev) => ({ ...prev, escalation_enabled: checked }))
        }
    }

    if (loading) {
        return (
            <div className="space-y-6">
                <Skeleton className="h-48 w-full" />
                <Skeleton className="h-96 w-full" />
            </div>
        )
    }

    return (
        <div className="space-y-6">
            {/* Header with Save Button */}
            <div className="flex items-center justify-between">
                <div>
                    <h3 className="text-lg font-medium">إعدادات التصعيد</h3>
                    <p className="text-sm text-muted-foreground">
                        إدارة سياسات التصعيد ومصفوفة المسارات المسموحة
                    </p>
                </div>
                {canEdit && (
                    <Button onClick={handleSave} disabled={saving}>
                        {saving && <Loader2 className="ml-2 h-4 w-4 animate-spin" />}
                        <Save className="ml-2 h-4 w-4" />
                        حفظ الإعدادات
                    </Button>
                )}
            </div>

            {/* Global Settings Card */}
            <Card>
                <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                        <Settings className="h-5 w-5" />
                        الإعدادات العامة
                    </CardTitle>
                    <CardDescription>
                        التحكم في سياسات التصعيد على مستوى النظام
                    </CardDescription>
                </CardHeader>
                <CardContent className="space-y-6">
                    {/* Enable/Disable Escalation */}
                    <div className="flex items-center justify-between rounded-lg border p-4">
                        <div className="space-y-0.5">
                            <Label className="text-base">تفعيل نظام التصعيد</Label>
                            <p className="text-sm text-muted-foreground">
                                السماح بتصعيد التذاكر بين الفرق
                            </p>
                        </div>
                        <Switch
                            checked={settings.escalation_enabled}
                            onCheckedChange={handleToggleEnabled}
                            disabled={!canEdit}
                        />
                    </div>

                    {settings.escalation_enabled && (
                        <>
                            <div className="grid gap-4 sm:grid-cols-2">
                                {/* Max Escalations */}
                                <div className="space-y-2">
                                    <Label>الحد الأقصى للتصعيدات لكل تذكرة</Label>
                                    <Input
                                        type="number"
                                        min={1}
                                        max={10}
                                        value={settings.max_escalations_per_ticket}
                                        onChange={(e) =>
                                            setSettings((prev) => ({
                                                ...prev,
                                                max_escalations_per_ticket: parseInt(e.target.value) || 3,
                                            }))
                                        }
                                    />
                                </div>

                                {/* Cooldown Hours */}
                                <div className="space-y-2">
                                    <Label>فترة الانتظار بين التصعيدات (ساعات)</Label>
                                    <Input
                                        type="number"
                                        min={0}
                                        max={168}
                                        value={settings.escalation_cooldown_hours}
                                        onChange={(e) =>
                                            setSettings((prev) => ({
                                                ...prev,
                                                escalation_cooldown_hours: parseInt(e.target.value) || 1,
                                            }))
                                        }
                                    />
                                </div>
                            </div>

                            {/* Toggle Options */}
                            <div className="space-y-4">
                                <div className="flex items-center space-x-2 space-x-reverse">
                                    <Switch
                                        id="require-reason"
                                        checked={settings.require_escalation_reason}
                                        onCheckedChange={(checked) =>
                                            setSettings((prev) => ({
                                                ...prev,
                                                require_escalation_reason: checked,
                                            }))
                                        }
                                    />
                                    <Label htmlFor="require-reason">
                                        طلب سبب التصعيد (إلزامي)
                                    </Label>
                                </div>

                                <div className="flex items-center space-x-2 space-x-reverse">
                                    <Switch
                                        id="notify-manager"
                                        checked={settings.notify_source_manager_on_escalation}
                                        onCheckedChange={(checked) =>
                                            setSettings((prev) => ({
                                                ...prev,
                                                notify_source_manager_on_escalation: checked,
                                            }))
                                        }
                                    />
                                    <Label htmlFor="notify-manager">
                                        إشعار مدير الفريق المصدر عند التصعيد
                                    </Label>
                                </div>
                                <div className="flex items-center space-x-2 space-x-reverse">
                                    <Switch
                                        id="notify-requester"
                                        checked={settings.notify_requester_on_escalation}
                                        onCheckedChange={(checked) =>
                                            setSettings((prev) => ({
                                                ...prev,
                                                notify_requester_on_escalation: checked,
                                            }))
                                        }
                                    />
                                    <Label htmlFor="notify-requester">
                                        إشعار مقدم الطلب عند التصعيد
                                    </Label>
                                </div>
                            </div>
                        </>
                    )}
                </CardContent>
            </Card>

            {/* Auto-Escalation Settings */}
            <Card>
                <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                        <AlertTriangle className="h-5 w-5" />
                        التصعيد التلقائي
                    </CardTitle>
                    <CardDescription>
                        تصعيد التذاكر تلقائياً عند اقتراب موعد انتهاء SLA
                    </CardDescription>
                </CardHeader>
                <CardContent className="space-y-6">
                    <div className="flex items-center justify-between rounded-lg border p-4">
                        <div className="space-y-0.5">
                            <Label className="text-base">تفعيل التصعيد التلقائي</Label>
                            <p className="text-sm text-muted-foreground">
                                تصعيد التذاكر تلقائياً عند تجاوز الحدود الزمنية
                            </p>
                        </div>
                        <Switch
                            checked={settings.auto_escalation_enabled}
                            onCheckedChange={(checked) =>
                                setSettings((prev) => ({
                                    ...prev,
                                    auto_escalation_enabled: checked,
                                }))
                            }
                        />
                    </div>

                    {settings.auto_escalation_enabled && (
                        <div className="grid gap-4 sm:grid-cols-2">
                            <div className="space-y-2">
                                <Label>حد الاستجابة (ساعات)</Label>
                                <Input
                                    type="number"
                                    min={1}
                                    max={168}
                                    value={settings.auto_escalation_thresholds?.response_threshold_hours || 24}
                                    onChange={(e) =>
                                        setSettings((prev) => ({
                                            ...prev,
                                            auto_escalation_thresholds: {
                                                ...prev.auto_escalation_thresholds,
                                                response_threshold_hours: parseInt(e.target.value) || 24,
                                            },
                                        }))
                                    }
                                />
                                <p className="text-xs text-muted-foreground">
                                    التصعيد التلقائي إذا لم يتم الرد خلال هذه الفترة
                                </p>
                            </div>
                            <div className="space-y-2">
                                <Label>حد الحل (ساعات)</Label>
                                <Input
                                    type="number"
                                    min={1}
                                    max={720}
                                    value={settings.auto_escalation_thresholds?.resolution_threshold_hours || 72}
                                    onChange={(e) =>
                                        setSettings((prev) => ({
                                            ...prev,
                                            auto_escalation_thresholds: {
                                                ...prev.auto_escalation_thresholds,
                                                resolution_threshold_hours: parseInt(e.target.value) || 72,
                                            },
                                        }))
                                    }
                                />
                                <p className="text-xs text-muted-foreground">
                                    التصعيد التلقائي إذا لم يتم الحل خلال هذه الفترة
                                </p>
                            </div>
                            <div className="space-y-2">
                                <Label>نسبة التحذير (%)</Label>
                                <Input
                                    type="number"
                                    min={0}
                                    max={100}
                                    value={settings.auto_escalation_thresholds?.warning_percent || 50}
                                    onChange={(e) =>
                                        setSettings((prev) => ({
                                            ...prev,
                                            auto_escalation_thresholds: {
                                                ...prev.auto_escalation_thresholds,
                                                warning_percent: parseInt(e.target.value) || 50,
                                            },
                                        }))
                                    }
                                />
                                <p className="text-xs text-muted-foreground">
                                    إرسال تحذير عند الوصول لهذه النسبة من SLA
                                </p>
                            </div>
                            <div className="space-y-2">
                                <Label>نسبة الحرجة (%)</Label>
                                <Input
                                    type="number"
                                    min={0}
                                    max={100}
                                    value={settings.auto_escalation_thresholds?.critical_percent || 80}
                                    onChange={(e) =>
                                        setSettings((prev) => ({
                                            ...prev,
                                            auto_escalation_thresholds: {
                                                ...prev.auto_escalation_thresholds,
                                                critical_percent: parseInt(e.target.value) || 80,
                                            },
                                        }))
                                    }
                                />
                                <p className="text-xs text-muted-foreground">
                                    تصعيد تلقائي عند الوصول لهذه النسبة من SLA
                                </p>
                            </div>
                        </div>
                    )}
                </CardContent>
            </Card>

            {/* Escalation Matrix - Master/Detail View */}
            {settings.escalation_enabled && (
                <Card className="h-[600px] flex flex-col">
                    <CardHeader>
                        <CardTitle>مصفوفة مسارات التصعيد</CardTitle>
                        <CardDescription>
                            حدد الفرق المسموح لها بتصعيد التذاكر إلى فرق أخرى
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="flex-1 overflow-hidden p-0">
                        {teams.length < 2 ? (
                            <div className="p-6">
                                <Alert>
                                    <AlertTriangle className="h-4 w-4" />
                                    <AlertDescription>
                                        يجب وجود فريقين على الأقل لإعداد مصفوفة التصعيد
                                    </AlertDescription>
                                </Alert>
                            </div>
                        ) : (
                            <div className="flex h-full w-full">
                                {/* Left Panel: Source Team List */}
                                <div className="w-1/3 border-l h-full flex flex-col bg-muted/10">
                                    <div className="p-4 border-b bg-muted/40 font-medium text-sm flex items-center justify-between h-[60px]">
                                        <span>الفريق المصدر</span>
                                        <Badge variant="outline" className="text-xs font-normal">
                                            {teams.length} فريق
                                        </Badge>
                                    </div>
                                    <div className="p-2">
                                        <Command className="bg-transparent border rounded-md shadow-none">
                                            <CommandInput placeholder="بحث عن فريق..." className="text-right" />
                                            <CommandList>
                                                <CommandEmpty>لا توجد نتائج</CommandEmpty>
                                                <CommandGroup>
                                                    {teams.map((team) => (
                                                        <CommandItem
                                                            key={team.id}
                                                            onSelect={() => setSelectedTeamId(team.id)}
                                                            className={`cursor-pointer flex items-center justify-between p-3 rounded-md mb-1 ${selectedTeamId === team.id
                                                                ? "bg-primary/10 text-primary font-medium"
                                                                : "hover:bg-muted/50"
                                                                }`}
                                                        >
                                                            <div className="flex flex-col gap-0.5">
                                                                <span>{team.name}</span>
                                                                {team.manager_name && (
                                                                    <span className="text-[10px] text-muted-foreground">
                                                                        {team.manager_name}
                                                                    </span>
                                                                )}
                                                            </div>
                                                            {matrix[team.id]?.size > 0 && (
                                                                <Badge variant="secondary" className="mr-2 h-5 min-w-5 flex items-center justify-center p-0 text-[10px]">
                                                                    {matrix[team.id].size}
                                                                </Badge>
                                                            )}
                                                        </CommandItem>
                                                    ))}
                                                </CommandGroup>
                                            </CommandList>
                                        </Command>
                                    </div>
                                </div>

                                {/* Right Panel: Target Configuration */}
                                <div className="flex-1 h-full flex flex-col bg-background">
                                    {selectedTeamId ? (
                                        <>
                                            <div className="p-4 border-b h-[60px] flex items-center justify-between bg-muted/5">
                                                <div className="flex items-center gap-2">
                                                    <span className="text-sm font-medium">الفرق المسموح بالتصعيد إليها من:</span>
                                                    <Badge variant="outline" className="font-bold text-primary">
                                                        {teams.find(t => t.id === selectedTeamId)?.name}
                                                    </Badge>
                                                </div>
                                                <div className="flex items-center gap-2">
                                                    <Button
                                                        variant="ghost"
                                                        size="sm"
                                                        onClick={() => selectAllForTeam(selectedTeamId)}
                                                        className="h-8 text-xs"
                                                    >
                                                        <Check className="w-3 h-3 ml-1" />
                                                        تحديد الكل
                                                    </Button>
                                                    <Button
                                                        variant="ghost"
                                                        size="sm"
                                                        onClick={() => clearAllForTeam(selectedTeamId)}
                                                        className="h-8 text-xs text-destructive hover:text-destructive"
                                                    >
                                                        <X className="w-3 h-3 ml-1" />
                                                        تفريغ
                                                    </Button>
                                                </div>
                                            </div>

                                            <div className="flex-1 p-4 overflow-hidden">
                                                <Command className="h-full border rounded-md shadow-sm">
                                                    <CommandInput placeholder="بحث عن فريق هدف..." className="text-right" />
                                                    <CommandList className="max-h-full"> {/* Allow taking full height */}
                                                        <CommandEmpty>لا توجد نتائج</CommandEmpty>
                                                        <CommandGroup className="overflow-y-auto max-h-[400px]">
                                                            {teams
                                                                .filter(t => t.id !== selectedTeamId)
                                                                .map((targetTeam) => {
                                                                    const isSelected = matrix[selectedTeamId]?.has(targetTeam.id) || false

                                                                    return (
                                                                        <CommandItem
                                                                            key={targetTeam.id}
                                                                            onSelect={() => toggleTargetTeam(selectedTeamId, targetTeam.id)}
                                                                            className="cursor-pointer flex items-center p-3 aria-selected:bg-muted/30"
                                                                        >
                                                                            <div className={`
                                                                                flex items-center h-5 w-5 rounded border mr-3 justify-center transition-colors
                                                                                ${isSelected ? "bg-primary border-primary text-primary-foreground" : "border-input bg-transparent"}
                                                                            `}>
                                                                                {isSelected && <Check className="h-3.5 w-3.5" />}
                                                                            </div>

                                                                            <div className="flex flex-col gap-0.5 flex-1">
                                                                                <span className={isSelected ? "font-medium" : ""}>{targetTeam.name}</span>
                                                                                {targetTeam.manager_name && (
                                                                                    <span className="text-[10px] text-muted-foreground">
                                                                                        {targetTeam.manager_name}
                                                                                    </span>
                                                                                )}
                                                                            </div>
                                                                        </CommandItem>
                                                                    )
                                                                })
                                                            }
                                                        </CommandGroup>
                                                    </CommandList>
                                                </Command>
                                            </div>
                                        </>
                                    ) : (
                                        <div className="h-full flex flex-col items-center justify-center text-muted-foreground p-8 text-center">
                                            <Settings className="w-12 h-12 mb-4 opacity-20" />
                                            <p>اختر فريقاً من القائمة الجانبية لتعديل مسارات التصعيد الخاصة به</p>
                                        </div>
                                    )}
                                </div>
                            </div>
                        )}
                    </CardContent>
                </Card>
            )}

            {/* Confirm Disable Dialog */}
            <Dialog open={confirmDisableOpen} onOpenChange={setConfirmDisableOpen}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle className="flex items-center gap-2 text-amber-600">
                            <AlertTriangle className="h-5 w-5" />
                            تأكيد تعطيل نظام التصعيد
                        </DialogTitle>
                        <DialogDescription>
                            سيتم تعطيل إمكانية تصعيد التذاكر لجميع الفرق. التذاكر المصعدة حالياً لن تتأثر.
                        </DialogDescription>
                    </DialogHeader>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setConfirmDisableOpen(false)}>
                            إلغاء
                        </Button>
                        <Button
                            variant="destructive"
                            onClick={() => {
                                setSettings((prev) => ({ ...prev, escalation_enabled: false }))
                                setConfirmDisableOpen(false)
                            }}
                        >
                            تعطيل التصعيد
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    )
}
