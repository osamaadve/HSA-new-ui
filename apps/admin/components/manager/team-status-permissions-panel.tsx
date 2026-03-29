"use client"

import { useState, useEffect } from "react"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Switch } from "@/components/ui/switch"
import { Label } from "@/components/ui/label"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { useToast } from "@/components/ui/use-toast"
import {
    ShieldCheck,
    Clock,
    XCircle,
    Loader2,
    Save,
    AlertTriangle
} from "lucide-react"
import { cn } from "@/lib/utils"

interface TeamStatusPermissionsPanelProps {
    teamId: string
    teamName: string
    onSaved?: () => void
}

interface Permissions {
    allow_agent_pending: boolean
    allow_agent_close: boolean
}

export function TeamStatusPermissionsPanel({
    teamId,
    teamName,
    onSaved
}: TeamStatusPermissionsPanelProps) {
    const { toast } = useToast()
    const [loading, setLoading] = useState(true)
    const [saving, setSaving] = useState(false)
    const [permissions, setPermissions] = useState<Permissions>({
        allow_agent_pending: true,
        allow_agent_close: false
    })
    const [hasChanges, setHasChanges] = useState(false)
    const [originalPermissions, setOriginalPermissions] = useState<Permissions | null>(null)

    const fetchPermissions = async () => {
        try {
            setLoading(true)
            const response = await fetch(`/api/manager/team-permissions/${teamId}`)
            const data = await response.json()

            if (data.success) {
                const perms = data.permissions || { allow_agent_pending: true, allow_agent_close: false }
                setPermissions(perms)
                setOriginalPermissions(perms)
            }
        } catch (error) {
            console.error('Error fetching permissions:', error)
        } finally {
            setLoading(false)
        }
    }

    useEffect(() => {
        fetchPermissions()
    }, [teamId])

    useEffect(() => {
        if (originalPermissions) {
            setHasChanges(
                permissions.allow_agent_pending !== originalPermissions.allow_agent_pending ||
                permissions.allow_agent_close !== originalPermissions.allow_agent_close
            )
        }
    }, [permissions, originalPermissions])

    const handleSave = async () => {
        try {
            setSaving(true)

            const response = await fetch(`/api/manager/team-permissions/${teamId}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(permissions)
            })

            const data = await response.json()

            if (!response.ok) {
                throw new Error(data.error || 'Failed to save')
            }

            toast({
                title: 'تم الحفظ',
                description: 'تم حفظ إعدادات صلاحيات الفريق بنجاح',
            })

            setOriginalPermissions(permissions)
            setHasChanges(false)
            onSaved?.()

        } catch (error: unknown) {
            toast({
                title: 'خطأ',
                description: error instanceof Error ? error.message : "Operation failed",
                variant: 'destructive'
            })
        } finally {
            setSaving(false)
        }
    }

    if (loading) {
        return (
            <Card>
                <CardContent className="flex items-center justify-center py-8">
                    <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                </CardContent>
            </Card>
        )
    }

    return (
        <Card>
            <CardHeader>
                <div className="flex items-center justify-between">
                    <div>
                        <CardTitle className="flex items-center gap-2 text-lg">
                            <ShieldCheck className="h-5 w-5 text-primary" />
                            صلاحيات تغيير الحالة
                        </CardTitle>
                        <CardDescription>
                            التحكم في صلاحيات الوكلاء في فريق "{teamName}"
                        </CardDescription>
                    </div>
                    {hasChanges && (
                        <Badge variant="outline" className="bg-warning/10 text-warning border-warning/30">
                            تغييرات غير محفوظة
                        </Badge>
                    )}
                </div>
            </CardHeader>
            <CardContent className="space-y-6">
                {/* Allow Pending */}
                <div className="flex items-center justify-between p-4 rounded-lg border bg-slate-50/50 dark:bg-slate-900/50">
                    <div className="flex items-start gap-3">
                        <Clock className="h-5 w-5 text-warning mt-0.5" />
                        <div className="space-y-1">
                            <Label htmlFor="allow-pending" className="font-medium">
                                السماح للوكلاء بتعليق التذاكر
                            </Label>
                            <p className="text-sm text-muted-foreground">
                                عند التفعيل، يستطيع الوكيل تغيير حالة التذكرة إلى "معلقة" مع تقديم سبب.
                                سيتم إشعارك بكل طلب تعليق.
                            </p>
                        </div>
                    </div>
                    <Switch
                        id="allow-pending"
                        checked={permissions.allow_agent_pending}
                        onCheckedChange={(checked) => setPermissions(prev => ({
                            ...prev,
                            allow_agent_pending: checked
                        }))}
                    />
                </div>

                {/* Allow Close */}
                <div className="flex items-center justify-between p-4 rounded-lg border bg-slate-50/50 dark:bg-slate-900/50">
                    <div className="flex items-start gap-3">
                        <XCircle className="h-5 w-5 text-destructive mt-0.5" />
                        <div className="space-y-1">
                            <Label htmlFor="allow-close" className="font-medium flex items-center gap-2">
                                السماح للوكلاء بإغلاق التذاكر
                                <Badge variant="outline" className="text-xs bg-destructive/10 text-destructive border-destructive/30">
                                    احتياطي
                                </Badge>
                            </Label>
                            <p className="text-sm text-muted-foreground">
                                عند التفعيل، يستطيع الوكيل إغلاق التذاكر مباشرة.
                                <strong className="text-warning"> يُنصح بإبقاء هذا معطلاً</strong> لضمان مراجعة المدير.
                            </p>
                        </div>
                    </div>
                    <Switch
                        id="allow-close"
                        checked={permissions.allow_agent_close}
                        onCheckedChange={(checked) => setPermissions(prev => ({
                            ...prev,
                            allow_agent_close: checked
                        }))}
                    />
                </div>

                {/* Warning when close is enabled */}
                {permissions.allow_agent_close && (
                    <div className="flex items-start gap-2 p-3 rounded-md bg-warning/10 dark:bg-warning/30 border border-warning/30 dark:border-warning text-sm">
                        <AlertTriangle className="h-4 w-4 text-warning mt-0.5" />
                        <div className="text-warning dark:text-warning">
                            <strong>تحذير:</strong> تفعيل هذا الخيار يسمح للوكلاء بإغلاق التذاكر دون موافقة المدير.
                            قد يؤثر ذلك على جودة الخدمة وتتبع الأداء.
                        </div>
                    </div>
                )}

                {/* Save Button */}
                <div className="flex justify-end pt-4 border-t">
                    <Button
                        onClick={handleSave}
                        disabled={saving || !hasChanges}
                        className={cn(
                            "gap-2",
                            hasChanges && "bg-primary hover:bg-primary"
                        )}
                    >
                        {saving ? (
                            <>
                                <Loader2 className="h-4 w-4 animate-spin" />
                                جاري الحفظ...
                            </>
                        ) : (
                            <>
                                <Save className="h-4 w-4" />
                                حفظ الإعدادات
                            </>
                        )}
                    </Button>
                </div>
            </CardContent>
        </Card>
    )
}
