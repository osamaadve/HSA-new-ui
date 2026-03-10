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
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog"
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import {
    Loader2,
    Plus,
    Key,
    Trash2,
    AlertCircle,
    CheckCircle2,
    XCircle,
    RefreshCw,
} from "lucide-react"
import { useToast } from "@/components/ui/use-toast"

interface AICredentialsTabProps {
    tenant: Tenant
}

interface Credential {
    id: string
    provider: string
    keyHint: string
    keyName: string | null
    priority: number
    isActive: boolean
    dailyRequestLimit: number | null
    hourlyRequestLimit: number | null
    monthlyTokenLimit: number | null
    requestsToday: number
    requestsThisHour: number
    tokensThisMonth: number
    lastUsedAt: string | null
    lastFailedAt: string | null
    failureCount: number
    createdAt: string
}

const PROVIDER_LABELS: Record<string, string> = {
    gemini: "Google Gemini",
    groq: "Groq (Llama)",
    openai: "OpenAI",
    anthropic: "Anthropic (Claude)",
    embedding: "Embedding Provider",
}

const PROVIDER_COLORS: Record<string, string> = {
    gemini: "bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200",
    groq: "bg-orange-100 text-orange-800 dark:bg-orange-900 dark:text-orange-200",
    openai: "bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200",
    anthropic: "bg-purple-100 text-purple-800 dark:bg-purple-900 dark:text-purple-200",
    embedding: "bg-gray-100 text-gray-800 dark:bg-gray-900 dark:text-gray-200",
}

export function AICredentialsTab({ tenant }: AICredentialsTabProps) {
    const { toast } = useToast()
    const { hasPermission } = useAdminPermissions()
    const canEdit = hasPermission('tenant_settings.ai_credentials_edit')
    const [loading, setLoading] = useState(true)
    const [credentials, setCredentials] = useState<Credential[]>([])
    const [addDialogOpen, setAddDialogOpen] = useState(false)
    const [deleteDialogOpen, setDeleteDialogOpen] = useState(false)
    const [selectedCredential, setSelectedCredential] = useState<Credential | null>(null)
    const [saving, setSaving] = useState(false)

    // New credential form state
    const [newCredential, setNewCredential] = useState({
        provider: "gemini",
        apiKey: "",
        keyName: "",
        priority: 1,
        dailyLimit: "",
        hourlyLimit: "",
        monthlyTokenLimit: "",
    })

    const fetchCredentials = useCallback(async () => {
        try {
            setLoading(true)
            const response = await fetch(`/api/tenants/${tenant.id}/ai-credentials`)
            if (!response.ok) throw new Error("Failed to fetch")
            const data = await response.json()
            setCredentials(data.credentials || [])
        } catch {
            toast({
                title: "خطأ",
                description: "فشل في تحميل مفاتيح API",
                variant: "destructive",
            })
        } finally {
            setLoading(false)
        }
    }, [tenant.id, toast])

    useEffect(() => {
        fetchCredentials()
    }, [fetchCredentials])

    const handleAddCredential = async () => {
        if (!newCredential.apiKey || !newCredential.provider) {
            toast({
                title: "خطأ",
                description: "يرجى إدخال المزود ومفتاح API",
                variant: "destructive",
            })
            return
        }

        setSaving(true)
        try {
            const response = await fetch(`/api/tenants/${tenant.id}/ai-credentials`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    provider: newCredential.provider,
                    apiKey: newCredential.apiKey,
                    keyName: newCredential.keyName || null,
                    priority: newCredential.priority,
                    dailyLimit: newCredential.dailyLimit ? parseInt(newCredential.dailyLimit) : null,
                    hourlyLimit: newCredential.hourlyLimit ? parseInt(newCredential.hourlyLimit) : null,
                    monthlyTokenLimit: newCredential.monthlyTokenLimit ? parseInt(newCredential.monthlyTokenLimit) : null,
                }),
            })

            if (!response.ok) throw new Error("Failed to add")

            toast({
                title: "تم الإضافة",
                description: "تم إضافة مفتاح API بنجاح",
            })

            setAddDialogOpen(false)
            setNewCredential({
                provider: "gemini",
                apiKey: "",
                keyName: "",
                priority: 1,
                dailyLimit: "",
                hourlyLimit: "",
                monthlyTokenLimit: "",
            })
            await fetchCredentials()
        } catch {
            toast({
                title: "خطأ",
                description: "فشل في إضافة مفتاح API",
                variant: "destructive",
            })
        } finally {
            setSaving(false)
        }
    }

    const handleToggleCredential = async (credential: Credential, isActive: boolean) => {
        try {
            const response = await fetch(
                `/api/tenants/${tenant.id}/ai-credentials/${credential.id}`,
                {
                    method: "PATCH",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ isActive }),
                }
            )

            if (!response.ok) throw new Error("Failed to toggle")

            setCredentials(prev =>
                prev.map(c => c.id === credential.id ? { ...c, isActive } : c)
            )

            toast({
                title: isActive ? "تم التفعيل" : "تم الإيقاف",
                description: `تم ${isActive ? "تفعيل" : "إيقاف"} المفتاح`,
            })
        } catch {
            toast({
                title: "خطأ",
                description: "فشل في تحديث حالة المفتاح",
                variant: "destructive",
            })
        }
    }

    const handleDeleteCredential = async () => {
        if (!selectedCredential) return

        setSaving(true)
        try {
            const response = await fetch(
                `/api/tenants/${tenant.id}/ai-credentials/${selectedCredential.id}`,
                { method: "DELETE" }
            )

            if (!response.ok) throw new Error("Failed to delete")

            toast({
                title: "تم الحذف",
                description: "تم حذف مفتاح API بنجاح",
            })

            setDeleteDialogOpen(false)
            setSelectedCredential(null)
            await fetchCredentials()
        } catch {
            toast({
                title: "خطأ",
                description: "فشل في حذف مفتاح API",
                variant: "destructive",
            })
        } finally {
            setSaving(false)
        }
    }

    if (loading) {
        return (
            <div className="flex items-center justify-center py-12">
                <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
            </div>
        )
    }

    return (
        <div className="space-y-6">
            {/* Header */}
            <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                    <div className="p-2 rounded-lg bg-gradient-to-br from-amber-500 to-orange-600">
                        <Key className="h-6 w-6 text-white" />
                    </div>
                    <div>
                        <h2 className="text-lg font-semibold">مفاتيح API الخاصة</h2>
                        <p className="text-sm text-muted-foreground">
                            إدارة مفاتيح API الخاصة بالمستأجر لمزودي الذكاء الاصطناعي
                        </p>
                    </div>
                </div>
                {canEdit && (
                    <Button onClick={() => setAddDialogOpen(true)}>
                        <Plus className="h-4 w-4 ml-2" />
                        إضافة مفتاح
                    </Button>
                )}
            </div>

            {/* Info Card */}
            {credentials.length === 0 ? (
                <Card className="border-dashed">
                    <CardContent className="py-12 text-center">
                        <Key className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
                        <h3 className="font-medium mb-2">لا توجد مفاتيح API</h3>
                        <p className="text-sm text-muted-foreground mb-4">
                            يستخدم هذا المستأجر مفاتيح المنصة الافتراضية. أضف مفاتيح خاصة لاستخدام حصص منفصلة.
                        </p>
                        {canEdit && (
                            <Button onClick={() => setAddDialogOpen(true)}>
                                <Plus className="h-4 w-4 ml-2" />
                                إضافة أول مفتاح
                            </Button>
                        )}
                    </CardContent>
                </Card>
            ) : (
                <div className="grid gap-4 md:grid-cols-2">
                    {credentials.map((credential) => (
                        <Card key={credential.id} className={!credential.isActive ? "opacity-60" : ""}>
                            <CardHeader className="pb-3">
                                <div className="flex items-start justify-between">
                                    <div className="space-y-1">
                                        <div className="flex items-center gap-2">
                                            <Badge className={PROVIDER_COLORS[credential.provider]}>
                                                {PROVIDER_LABELS[credential.provider]}
                                            </Badge>
                                            <Badge variant="outline">
                                                أولوية {credential.priority}
                                            </Badge>
                                        </div>
                                        <CardTitle className="text-base">
                                            {credential.keyName || `مفتاح ${credential.provider}`}
                                        </CardTitle>
                                        <CardDescription className="font-mono text-xs">
                                            {credential.keyHint}
                                        </CardDescription>
                                    </div>
                                    <Switch
                                        checked={credential.isActive}
                                        onCheckedChange={(checked) =>
                                            handleToggleCredential(credential, checked)
                                        }
                                        disabled={!canEdit}
                                    />
                                </div>
                            </CardHeader>
                            <CardContent className="space-y-3">
                                {/* Status */}
                                <div className="flex items-center gap-2 text-sm">
                                    {credential.failureCount > 0 ? (
                                        <>
                                            <XCircle className="h-4 w-4 text-red-500" />
                                            <span className="text-red-600">
                                                {credential.failureCount} أخطاء
                                            </span>
                                        </>
                                    ) : credential.lastUsedAt ? (
                                        <>
                                            <CheckCircle2 className="h-4 w-4 text-green-500" />
                                            <span className="text-green-600">يعمل</span>
                                        </>
                                    ) : (
                                        <>
                                            <AlertCircle className="h-4 w-4 text-yellow-500" />
                                            <span className="text-yellow-600">لم يُستخدم بعد</span>
                                        </>
                                    )}
                                </div>

                                {/* Usage Stats */}
                                <div className="grid grid-cols-3 gap-2 text-xs">
                                    <div className="text-center p-2 bg-muted rounded">
                                        <div className="font-bold">{credential.requestsToday}</div>
                                        <div className="text-muted-foreground">اليوم</div>
                                    </div>
                                    <div className="text-center p-2 bg-muted rounded">
                                        <div className="font-bold">{credential.requestsThisHour}</div>
                                        <div className="text-muted-foreground">الساعة</div>
                                    </div>
                                    <div className="text-center p-2 bg-muted rounded">
                                        <div className="font-bold">{credential.tokensThisMonth.toLocaleString()}</div>
                                        <div className="text-muted-foreground">توكن/شهر</div>
                                    </div>
                                </div>

                                {/* Actions */}
                                {canEdit && (
                                    <div className="flex justify-end pt-2">
                                        <Button
                                            variant="ghost"
                                            size="sm"
                                            className="text-red-600 hover:text-red-700 hover:bg-red-50"
                                            onClick={() => {
                                                setSelectedCredential(credential)
                                                setDeleteDialogOpen(true)
                                            }}
                                        >
                                            <Trash2 className="h-4 w-4 ml-1" />
                                            حذف
                                        </Button>
                                    </div>
                                )}
                            </CardContent>
                        </Card>
                    ))}
                </div>
            )}

            {/* Refresh Button */}
            {credentials.length > 0 && (
                <div className="flex justify-center">
                    <Button variant="outline" onClick={fetchCredentials} disabled={loading}>
                        <RefreshCw className={`h-4 w-4 ml-2 ${loading ? "animate-spin" : ""}`} />
                        تحديث
                    </Button>
                </div>
            )}

            {/* Add Credential Dialog */}
            <Dialog open={addDialogOpen} onOpenChange={setAddDialogOpen}>
                <DialogContent className="max-w-md">
                    <DialogHeader>
                        <DialogTitle>إضافة مفتاح API</DialogTitle>
                        <DialogDescription>
                            أضف مفتاح API خاص لمزود ذكاء اصطناعي
                        </DialogDescription>
                    </DialogHeader>

                    <div className="space-y-4 py-4">
                        <div className="grid gap-2">
                            <Label>المزود</Label>
                            <Select
                                value={newCredential.provider}
                                onValueChange={(v) => setNewCredential({ ...newCredential, provider: v })}
                            >
                                <SelectTrigger>
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="gemini">Google Gemini</SelectItem>
                                    <SelectItem value="groq">Groq (Llama)</SelectItem>
                                    <SelectItem value="openai">OpenAI</SelectItem>
                                    <SelectItem value="anthropic">Anthropic (Claude)</SelectItem>
                                    <SelectItem value="embedding">Embedding Provider</SelectItem>
                                </SelectContent>
                            </Select>
                        </div>

                        <div className="grid gap-2">
                            <Label>مفتاح API</Label>
                            <Input
                                type="password"
                                placeholder="sk-..."
                                value={newCredential.apiKey}
                                onChange={(e) => setNewCredential({ ...newCredential, apiKey: e.target.value })}
                            />
                        </div>

                        <div className="grid gap-2">
                            <Label>اسم المفتاح (اختياري)</Label>
                            <Input
                                placeholder="مفتاح الإنتاج"
                                value={newCredential.keyName}
                                onChange={(e) => setNewCredential({ ...newCredential, keyName: e.target.value })}
                            />
                        </div>

                        <div className="grid gap-2">
                            <Label>الأولوية</Label>
                            <Input
                                type="number"
                                min={1}
                                max={10}
                                value={newCredential.priority}
                                onChange={(e) => setNewCredential({ ...newCredential, priority: parseInt(e.target.value) || 1 })}
                            />
                            <p className="text-xs text-muted-foreground">
                                المفاتيح ذات الأولوية الأقل تُستخدم أولاً
                            </p>
                        </div>

                        <div className="grid grid-cols-2 gap-4">
                            <div className="grid gap-2">
                                <Label>حد يومي</Label>
                                <Input
                                    type="number"
                                    placeholder="غير محدود"
                                    value={newCredential.dailyLimit}
                                    onChange={(e) => setNewCredential({ ...newCredential, dailyLimit: e.target.value })}
                                />
                            </div>
                            <div className="grid gap-2">
                                <Label>حد ساعي</Label>
                                <Input
                                    type="number"
                                    placeholder="غير محدود"
                                    value={newCredential.hourlyLimit}
                                    onChange={(e) => setNewCredential({ ...newCredential, hourlyLimit: e.target.value })}
                                />
                            </div>
                        </div>
                    </div>

                    <DialogFooter>
                        <Button variant="outline" onClick={() => setAddDialogOpen(false)}>
                            إلغاء
                        </Button>
                        <Button onClick={handleAddCredential} disabled={saving}>
                            {saving && <Loader2 className="h-4 w-4 ml-2 animate-spin" />}
                            إضافة
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* Delete Confirmation Dialog */}
            <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>حذف مفتاح API</AlertDialogTitle>
                        <AlertDialogDescription>
                            هل أنت متأكد من حذف هذا المفتاح؟ لا يمكن التراجع عن هذا الإجراء.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>إلغاء</AlertDialogCancel>
                        <AlertDialogAction
                            onClick={handleDeleteCredential}
                            className="bg-red-600 hover:bg-red-700"
                        >
                            {saving && <Loader2 className="h-4 w-4 ml-2 animate-spin" />}
                            حذف
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </div>
    )
}
