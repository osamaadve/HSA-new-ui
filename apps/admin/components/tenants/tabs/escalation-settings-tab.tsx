"use client"

import { useState, useEffect } from "react"
import { Loader2, Settings, Save, AlertTriangle, Check, X } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Switch } from "@/components/ui/switch"
import { Label } from "@/components/ui/label"
import { Input } from "@/components/ui/input"
import { Checkbox } from "@/components/ui/checkbox"
import { useToast } from "@/components/ui/use-toast"
import { Skeleton } from "@/components/ui/skeleton"
import { Alert, AlertDescription } from "@/components/ui/alert"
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
                const teamsList = teamsData.teams?.map((t: any) => ({
                    id: t.id,
                    name: t.name,
                    manager_name: t.manager?.full_name,
                })) || []
                setTeams(teamsList)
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
                .filter(([_, targets]) => (targets as Set<string>).size > 0)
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

    const toggleMatrixCell = (fromTeamId: string, toTeamId: string) => {
        setMatrix((prev) => {
            const newMatrix = { ...prev }
            const currentSet = newMatrix[fromTeamId] || new Set<string>()
            
            // Create a NEW Set to ensure React detects the change
            if (currentSet.has(toTeamId)) {
                // Remove: create new Set without toTeamId
                newMatrix[fromTeamId] = new Set([...currentSet].filter(id => id !== toTeamId))
            } else {
                // Add: create new Set with toTeamId
                newMatrix[fromTeamId] = new Set([...currentSet, toTeamId])
            }
            
            return newMatrix
        })
    }

    const selectAllForTeam = (fromTeamId: string) => {
        setMatrix((prev) => {
            const newMatrix = { ...prev }
            newMatrix[fromTeamId] = new Set(teams.filter(t => t.id !== fromTeamId).map(t => t.id))
            return newMatrix
        })
    }

    const clearAllForTeam = (fromTeamId: string) => {
        setMatrix((prev) => {
            const newMatrix = { ...prev }
            newMatrix[fromTeamId] = new Set()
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
                <Button onClick={handleSave} disabled={saving}>
                    {saving && <Loader2 className="ml-2 h-4 w-4 animate-spin" />}
                    <Save className="ml-2 h-4 w-4" />
                    حفظ الإعدادات
                </Button>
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

            {/* Escalation Matrix */}
            {settings.escalation_enabled && (
                <Card>
                    <CardHeader>
                        <CardTitle>مصفوفة مسارات التصعيد</CardTitle>
                        <CardDescription>
                            حدد الفرق المسموح لها بتصعيد التذاكر إلى فرق أخرى
                        </CardDescription>
                    </CardHeader>
                    <CardContent>
                        {teams.length < 2 ? (
                            <Alert>
                                <AlertTriangle className="h-4 w-4" />
                                <AlertDescription>
                                    يجب وجود فريقين على الأقل لإعداد مصفوفة التصعيد
                                </AlertDescription>
                            </Alert>
                        ) : (
                            <div className="overflow-x-auto">
                                <table className="w-full border-collapse">
                                    <thead>
                                        <tr>
                                            <th className="border p-2 text-right bg-muted/50 min-w-[150px]">
                                                من \ إلى
                                            </th>
                                            {teams.map((team) => (
                                                <th
                                                    key={team.id}
                                                    className="border p-2 text-center bg-muted/50 min-w-[100px]"
                                                >
                                                    <div className="flex flex-col items-center gap-1">
                                                        <span className="text-sm font-medium">{team.name}</span>
                                                        {team.manager_name && (
                                                            <span className="text-xs text-muted-foreground">
                                                                {team.manager_name}
                                                            </span>
                                                        )}
                                                    </div>
                                                </th>
                                            ))}
                                            <th className="border p-2 text-center bg-muted/50 w-24">
                                                إجراءات
                                            </th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {teams.map((fromTeam) => (
                                            <tr key={fromTeam.id}>
                                                <td className="border p-2 font-medium bg-muted/30">
                                                    {fromTeam.name}
                                                </td>
                                                {teams.map((toTeam) => (
                                                    <td
                                                        key={toTeam.id}
                                                        className="border p-2 text-center"
                                                    >
                                                        {fromTeam.id === toTeam.id ? (
                                                            <span className="text-muted-foreground">—</span>
                                                        ) : (
                                                            <Checkbox
                                                                checked={matrix[fromTeam.id]?.has(toTeam.id) || false}
                                                                onCheckedChange={() =>
                                                                    toggleMatrixCell(fromTeam.id, toTeam.id)
                                                                }
                                                            />
                                                        )}
                                                    </td>
                                                ))}
                                                <td className="border p-2">
                                                    <div className="flex items-center justify-center gap-1">
                                                        <Button
                                                            variant="ghost"
                                                            size="sm"
                                                            onClick={() => selectAllForTeam(fromTeam.id)}
                                                            className="h-7 px-2 text-xs"
                                                        >
                                                            <Check className="h-3 w-3 ml-1" />
                                                            الكل
                                                        </Button>
                                                        <Button
                                                            variant="ghost"
                                                            size="sm"
                                                            onClick={() => clearAllForTeam(fromTeam.id)}
                                                            className="h-7 px-2 text-xs"
                                                        >
                                                            <X className="h-3 w-3 ml-1" />
                                                            مسح
                                                        </Button>
                                                    </div>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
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
