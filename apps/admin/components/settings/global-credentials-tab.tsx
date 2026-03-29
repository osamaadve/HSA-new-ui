"use client"

import { useState, useEffect, useCallback } from "react"
import { useForm, type Resolver } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { credentialAddSchema, credentialEditSchema, type CredentialAddFormValues, type CredentialEditFormValues } from "@/lib/validations/ai-settings"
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
import {
    Form,
    FormControl,
    FormField,
    FormItem,
    FormLabel,
    FormMessage,
    FormDescription,
} from "@/components/ui/form"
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
    Pencil,
} from "lucide-react"
import { useToast } from "@/components/ui/use-toast"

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
    tokensUsedThisMonth: number
    lastUsedAt: string | null
    lastFailedAt: string | null
    failureCount: number
    cooldownUntil: string | null
    allowedModels: string[] | null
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
    gemini: "bg-primary/10 text-primary",
    groq: "bg-warning/10 text-warning",
    openai: "bg-success/10 text-success",
    anthropic: "bg-accent/10 text-accent",
    embedding: "bg-muted text-muted-foreground",
}

export function GlobalCredentialsTab() {
    const { toast } = useToast()
    const [loading, setLoading] = useState(true)
    const [credentials, setCredentials] = useState<Credential[]>([])
    const [addDialogOpen, setAddDialogOpen] = useState(false)
    const [deleteDialogOpen, setDeleteDialogOpen] = useState(false)
    const [editDialogOpen, setEditDialogOpen] = useState(false)
    const [selectedCredential, setSelectedCredential] = useState<Credential | null>(null)
    const [saving, setSaving] = useState(false)

    const addForm = useForm<CredentialAddFormValues>({
        resolver: zodResolver(credentialAddSchema) as Resolver<CredentialAddFormValues>,
        defaultValues: {
            provider: "gemini",
            apiKey: "",
            keyName: null,
            priority: 1,
            dailyLimit: null,
            hourlyLimit: null,
            monthlyTokenLimit: null,
        },
    })

    const editForm = useForm<CredentialEditFormValues>({
        resolver: zodResolver(credentialEditSchema) as Resolver<CredentialEditFormValues>,
        defaultValues: {
            keyName: null,
            priority: 1,
            dailyLimit: null,
            hourlyLimit: null,
            monthlyTokenLimit: null,
        },
    })

    const fetchCredentials = useCallback(async () => {
        try {
            setLoading(true)
            const response = await fetch("/api/admin/ai-settings/global-credentials")
            if (!response.ok) throw new Error("Failed to fetch")
            const data = await response.json()
            const list = data.credentials
            setCredentials(Array.isArray(list) ? list : [])
        } catch {
            toast({
                title: "خطأ",
                description: "فشل في تحميل مفاتيح API العامة",
                variant: "destructive",
            })
        } finally {
            setLoading(false)
        }
    }, [toast])

    useEffect(() => {
        fetchCredentials()
    }, [fetchCredentials])

    const handleAddCredential = async (values: CredentialAddFormValues) => {
        setSaving(true)
        try {
            const response = await fetch("/api/admin/ai-settings/global-credentials", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(values),
            })

            if (!response.ok) throw new Error("Failed to add")

            toast({
                title: "تم الإضافة",
                description: "تم إضافة مفتاح API العام بنجاح",
            })

            setAddDialogOpen(false)
            addForm.reset()
            await fetchCredentials()
        } catch {
            toast({
                title: "خطأ",
                description: "فشل في إضافة مفتاح API العام",
                variant: "destructive",
            })
        } finally {
            setSaving(false)
        }
    }

    const handleToggleCredential = async (credential: Credential, isActive: boolean) => {
        try {
            const response = await fetch(
                `/api/admin/ai-settings/global-credentials/${credential.id}`,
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
                `/api/admin/ai-settings/global-credentials/${selectedCredential.id}`,
                { method: "DELETE" }
            )

            if (!response.ok) throw new Error("Failed to delete")

            toast({
                title: "تم الحذف",
                description: "تم حذف مفتاح API العام بنجاح",
            })

            setDeleteDialogOpen(false)
            setSelectedCredential(null)
            await fetchCredentials()
        } catch {
            toast({
                title: "خطأ",
                description: "فشل في حذف مفتاح API العام",
                variant: "destructive",
            })
        } finally {
            setSaving(false)
        }
    }

    const handleEditCredential = async (values: CredentialEditFormValues) => {
        if (!selectedCredential) return

        setSaving(true)
        try {
            const response = await fetch(
                `/api/admin/ai-settings/global-credentials/${selectedCredential.id}`,
                {
                    method: "PUT",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify(values),
                }
            )

            if (!response.ok) throw new Error("Failed to update")

            toast({
                title: "تم التحديث",
                description: "تم تحديث مفتاح API العام بنجاح",
            })

            setEditDialogOpen(false)
            setSelectedCredential(null)
            await fetchCredentials()
        } catch {
            toast({
                title: "خطأ",
                description: "فشل في تحديث مفتاح API العام",
                variant: "destructive",
            })
        } finally {
            setSaving(false)
        }
    }

    const openEditDialog = (credential: Credential) => {
        setSelectedCredential(credential)
        editForm.reset({
            keyName: credential.keyName || null,
            priority: credential.priority,
            dailyLimit: credential.dailyRequestLimit,
            hourlyLimit: credential.hourlyRequestLimit,
            monthlyTokenLimit: credential.monthlyTokenLimit,
            allowedModels: credential.allowedModels || null,
        })
        setEditDialogOpen(true)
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
            <Card>
                <CardHeader>
                    <div className="flex items-center justify-between">
                        <div className="flex items-center gap-3">
                            <div
                                className="p-2 rounded-lg"
                                style={{ background: 'linear-gradient(135deg, var(--brand-gradient-from, hsl(38 92% 50%)), var(--brand-gradient-to, hsl(25 95% 53%)))' }}
                            >
                                <Key className="h-6 w-6 text-primary-foreground" />
                            </div>
                            <div>
                                <CardTitle>مفاتيح API العامة للمنصة</CardTitle>
                                <CardDescription>
                                    إدارة مفاتيح API المستخدمة كمفاتيح افتراضية لجميع المستأجرين الذين لا يملكون مفاتيح خاصة
                                </CardDescription>
                            </div>
                        </div>
                        <Button onClick={() => setAddDialogOpen(true)}>
                            <Plus className="h-4 w-4 ml-2" />
                            إضافة مفتاح
                        </Button>
                    </div>
                </CardHeader>
            </Card>

            {/* Credentials List */}
            {credentials.length === 0 ? (
                <Card className="border-dashed">
                    <CardContent className="py-12 text-center">
                        <Key className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
                        <h3 className="font-medium mb-2">لا توجد مفاتيح API عامة</h3>
                        <p className="text-sm text-muted-foreground mb-4">
                            أضف مفاتيح API عامة ليستخدمها المستأجرون الذين لا يملكون مفاتيح خاصة. يتم تدوير المفاتيح تلقائياً حسب الأولوية.
                        </p>
                        <Button onClick={() => setAddDialogOpen(true)}>
                            <Plus className="h-4 w-4 ml-2" />
                            إضافة أول مفتاح
                        </Button>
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
                                    />
                                </div>
                            </CardHeader>
                            <CardContent className="space-y-3">
                                {/* Status */}
                                <div className="flex items-center gap-2 text-sm">
                                    {credential.cooldownUntil && new Date(credential.cooldownUntil) > new Date() ? (
                                        <>
                                            <AlertCircle className="h-4 w-4 text-warning" />
                                            <span className="text-warning">في فترة تهدئة</span>
                                        </>
                                    ) : credential.failureCount > 0 ? (
                                        <>
                                            <XCircle className="h-4 w-4 text-destructive" />
                                            <span className="text-destructive">
                                                {credential.failureCount} أخطاء
                                            </span>
                                        </>
                                    ) : credential.lastUsedAt ? (
                                        <>
                                            <CheckCircle2 className="h-4 w-4 text-success" />
                                            <span className="text-success">يعمل</span>
                                        </>
                                    ) : (
                                        <>
                                            <AlertCircle className="h-4 w-4 text-muted-foreground" />
                                            <span className="text-muted-foreground">لم يُستخدم بعد</span>
                                        </>
                                    )}
                                </div>

                                {/* Usage Stats */}
                                <div className="grid grid-cols-3 gap-2 text-xs">
                                    <div className="text-center p-2 bg-muted rounded">
                                        <div className="font-bold">{credential.requestsToday}</div>
                                        <div className="text-muted-foreground">اليوم</div>
                                        {credential.dailyRequestLimit && (
                                            <div className="text-muted-foreground">/ {credential.dailyRequestLimit}</div>
                                        )}
                                    </div>
                                    <div className="text-center p-2 bg-muted rounded">
                                        <div className="font-bold">{credential.requestsThisHour}</div>
                                        <div className="text-muted-foreground">الساعة</div>
                                        {credential.hourlyRequestLimit && (
                                            <div className="text-muted-foreground">/ {credential.hourlyRequestLimit}</div>
                                        )}
                                    </div>
                                    <div className="text-center p-2 bg-muted rounded">
                                        <div className="font-bold">{(credential.tokensUsedThisMonth ?? 0).toLocaleString()}</div>
                                        <div className="text-muted-foreground">توكن/شهر</div>
                                        {credential.monthlyTokenLimit != null && (
                                            <div className="text-muted-foreground">/ {credential.monthlyTokenLimit.toLocaleString()}</div>
                                        )}
                                    </div>
                                </div>

                                {/* Allowed Models */}
                                {Array.isArray(credential.allowedModels) && credential.allowedModels.length > 0 && (
                                    <div className="flex flex-wrap gap-1">
                                        {credential.allowedModels.map((model) => (
                                            <Badge key={model} variant="outline" className="text-xs font-mono">
                                                {model}
                                            </Badge>
                                        ))}
                                    </div>
                                )}

                                {/* Actions */}
                                <div className="flex justify-end gap-2 pt-2">
                                    <Button
                                        variant="ghost"
                                        size="sm"
                                        onClick={() => openEditDialog(credential)}
                                    >
                                        <Pencil className="h-4 w-4 ml-1" />
                                        تعديل
                                    </Button>
                                    <Button
                                        variant="ghost"
                                        size="sm"
                                        className="text-destructive hover:text-destructive hover:bg-destructive/10"
                                        onClick={() => {
                                            setSelectedCredential(credential)
                                            setDeleteDialogOpen(true)
                                        }}
                                    >
                                        <Trash2 className="h-4 w-4 ml-1" />
                                        حذف
                                    </Button>
                                </div>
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
            <Dialog open={addDialogOpen} onOpenChange={(open) => { setAddDialogOpen(open); if (!open) addForm.reset() }}>
                <DialogContent className="max-w-md">
                    <DialogHeader>
                        <DialogTitle>إضافة مفتاح API عام</DialogTitle>
                        <DialogDescription>
                            أضف مفتاح API عام للمنصة — يُستخدم كمفتاح افتراضي لجميع المستأجرين
                        </DialogDescription>
                    </DialogHeader>

                    <Form {...addForm}>
                        <form onSubmit={addForm.handleSubmit(handleAddCredential)} className="space-y-4 py-4">
                            <FormField
                                control={addForm.control}
                                name="provider"
                                render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>المزود</FormLabel>
                                        <Select value={field.value} onValueChange={field.onChange}>
                                            <FormControl>
                                                <SelectTrigger>
                                                    <SelectValue />
                                                </SelectTrigger>
                                            </FormControl>
                                            <SelectContent>
                                                <SelectItem value="gemini">Google Gemini</SelectItem>
                                                <SelectItem value="groq">Groq (Llama)</SelectItem>
                                                <SelectItem value="openai">OpenAI</SelectItem>
                                                <SelectItem value="anthropic">Anthropic (Claude)</SelectItem>
                                                <SelectItem value="embedding">Embedding Provider</SelectItem>
                                            </SelectContent>
                                        </Select>
                                        <FormMessage />
                                    </FormItem>
                                )}
                            />

                            <FormField
                                control={addForm.control}
                                name="apiKey"
                                render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>مفتاح API</FormLabel>
                                        <FormControl>
                                            <Input type="password" placeholder="sk-..." {...field} />
                                        </FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )}
                            />

                            <FormField
                                control={addForm.control}
                                name="keyName"
                                render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>اسم المفتاح (اختياري)</FormLabel>
                                        <FormControl>
                                            <Input placeholder="مفتاح الإنتاج الرئيسي" {...field} value={field.value ?? ""} />
                                        </FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )}
                            />

                            <FormField
                                control={addForm.control}
                                name="priority"
                                render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>الأولوية</FormLabel>
                                        <FormControl>
                                            <Input type="number" min={1} max={10} {...field} onChange={(e) => field.onChange(e.target.value)} />
                                        </FormControl>
                                        <FormDescription>المفاتيح ذات الأولوية الأقل تُستخدم أولاً (1 = الأعلى)</FormDescription>
                                        <FormMessage />
                                    </FormItem>
                                )}
                            />

                            <div className="grid grid-cols-2 gap-4">
                                <FormField
                                    control={addForm.control}
                                    name="dailyLimit"
                                    render={({ field }) => (
                                        <FormItem>
                                            <FormLabel>حد يومي</FormLabel>
                                            <FormControl>
                                                <Input type="number" placeholder="غير محدود" {...field} value={field.value ?? ""} onChange={(e) => field.onChange(e.target.value)} />
                                            </FormControl>
                                            <FormMessage />
                                        </FormItem>
                                    )}
                                />
                                <FormField
                                    control={addForm.control}
                                    name="hourlyLimit"
                                    render={({ field }) => (
                                        <FormItem>
                                            <FormLabel>حد ساعي</FormLabel>
                                            <FormControl>
                                                <Input type="number" placeholder="غير محدود" {...field} value={field.value ?? ""} onChange={(e) => field.onChange(e.target.value)} />
                                            </FormControl>
                                            <FormMessage />
                                        </FormItem>
                                    )}
                                />
                            </div>

                            <FormField
                                control={addForm.control}
                                name="monthlyTokenLimit"
                                render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>حد التوكنات الشهري</FormLabel>
                                        <FormControl>
                                            <Input type="number" placeholder="غير محدود" {...field} value={field.value ?? ""} onChange={(e) => field.onChange(e.target.value)} />
                                        </FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )}
                            />

                            <FormField
                                control={addForm.control}
                                name="allowedModels"
                                render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>النماذج المسموحة</FormLabel>
                                        <FormControl>
                                            <Input
                                                placeholder="الكل (اتركه فارغًا)"
                                                value={(field.value || []).join(", ")}
                                                onChange={(e) => {
                                                    const val = e.target.value
                                                    field.onChange(val ? val.split(",").map(s => s.trim()).filter(Boolean) : null)
                                                }}
                                            />
                                        </FormControl>
                                        <FormDescription>أسماء النماذج المسموحة مفصولة بفاصلة (فارغ = الكل)</FormDescription>
                                        <FormMessage />
                                    </FormItem>
                                )}
                            />

                            <DialogFooter>
                                <Button type="button" variant="outline" onClick={() => setAddDialogOpen(false)}>
                                    إلغاء
                                </Button>
                                <Button type="submit" disabled={saving}>
                                    {saving && <Loader2 className="h-4 w-4 ml-2 animate-spin" />}
                                    إضافة
                                </Button>
                            </DialogFooter>
                        </form>
                    </Form>
                </DialogContent>
            </Dialog>

            {/* Delete Confirmation Dialog */}
            <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>حذف مفتاح API عام</AlertDialogTitle>
                        <AlertDialogDescription>
                            هل أنت متأكد من حذف هذا المفتاح؟ سيؤثر ذلك على جميع المستأجرين الذين يعتمدون على مفاتيح المنصة.
                            لا يمكن التراجع عن هذا الإجراء.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>إلغاء</AlertDialogCancel>
                        <AlertDialogAction
                            onClick={handleDeleteCredential}
                            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                        >
                            {saving && <Loader2 className="h-4 w-4 ml-2 animate-spin" />}
                            حذف
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>

            {/* Edit Credential Dialog */}
            <Dialog open={editDialogOpen} onOpenChange={setEditDialogOpen}>
                <DialogContent className="max-w-md">
                    <DialogHeader>
                        <DialogTitle>تعديل مفتاح API عام</DialogTitle>
                        <DialogDescription>
                            تعديل إعدادات المفتاح (لا يمكن تغيير المفتاح نفسه)
                        </DialogDescription>
                    </DialogHeader>

                    {selectedCredential && (
                        <Form {...editForm}>
                            <form onSubmit={editForm.handleSubmit(handleEditCredential)} className="space-y-4 py-4">
                                <div className="flex items-center gap-2 p-3 bg-muted rounded-lg">
                                    <Badge className={PROVIDER_COLORS[selectedCredential.provider]}>
                                        {PROVIDER_LABELS[selectedCredential.provider]}
                                    </Badge>
                                    <span className="font-mono text-xs text-muted-foreground">
                                        {selectedCredential.keyHint}
                                    </span>
                                </div>

                                <FormField
                                    control={editForm.control}
                                    name="keyName"
                                    render={({ field }) => (
                                        <FormItem>
                                            <FormLabel>اسم المفتاح</FormLabel>
                                            <FormControl>
                                                <Input placeholder="مفتاح الإنتاج الرئيسي" {...field} value={field.value ?? ""} />
                                            </FormControl>
                                            <FormMessage />
                                        </FormItem>
                                    )}
                                />

                                <FormField
                                    control={editForm.control}
                                    name="priority"
                                    render={({ field }) => (
                                        <FormItem>
                                            <FormLabel>الأولوية</FormLabel>
                                            <FormControl>
                                                <Input type="number" min={1} max={10} {...field} onChange={(e) => field.onChange(e.target.value)} />
                                            </FormControl>
                                            <FormDescription>المفاتيح ذات الأولوية الأقل تُستخدم أولاً (1 = الأعلى)</FormDescription>
                                            <FormMessage />
                                        </FormItem>
                                    )}
                                />

                                <div className="grid grid-cols-2 gap-4">
                                    <FormField
                                        control={editForm.control}
                                        name="dailyLimit"
                                        render={({ field }) => (
                                            <FormItem>
                                                <FormLabel>حد يومي</FormLabel>
                                                <FormControl>
                                                    <Input type="number" placeholder="غير محدود" {...field} value={field.value ?? ""} onChange={(e) => field.onChange(e.target.value)} />
                                                </FormControl>
                                                <FormMessage />
                                            </FormItem>
                                        )}
                                    />
                                    <FormField
                                        control={editForm.control}
                                        name="hourlyLimit"
                                        render={({ field }) => (
                                            <FormItem>
                                                <FormLabel>حد ساعي</FormLabel>
                                                <FormControl>
                                                    <Input type="number" placeholder="غير محدود" {...field} value={field.value ?? ""} onChange={(e) => field.onChange(e.target.value)} />
                                                </FormControl>
                                                <FormMessage />
                                            </FormItem>
                                        )}
                                    />
                                </div>

                                <FormField
                                    control={editForm.control}
                                    name="monthlyTokenLimit"
                                    render={({ field }) => (
                                        <FormItem>
                                            <FormLabel>حد التوكنات الشهري</FormLabel>
                                            <FormControl>
                                                <Input type="number" placeholder="غير محدود" {...field} value={field.value ?? ""} onChange={(e) => field.onChange(e.target.value)} />
                                            </FormControl>
                                            <FormMessage />
                                        </FormItem>
                                    )}
                                />

                                <FormField
                                    control={editForm.control}
                                    name="allowedModels"
                                    render={({ field }) => (
                                        <FormItem>
                                            <FormLabel>النماذج المسموحة</FormLabel>
                                            <FormControl>
                                                <Input
                                                    placeholder="الكل (اتركه فارغًا)"
                                                    value={(field.value || []).join(", ")}
                                                    onChange={(e) => {
                                                        const val = e.target.value
                                                        field.onChange(val ? val.split(",").map(s => s.trim()).filter(Boolean) : null)
                                                    }}
                                                />
                                            </FormControl>
                                            <FormDescription>أسماء النماذج المسموحة مفصولة بفاصلة (فارغ = الكل)</FormDescription>
                                            <FormMessage />
                                        </FormItem>
                                    )}
                                />

                                <DialogFooter>
                                    <Button type="button" variant="outline" onClick={() => setEditDialogOpen(false)}>
                                        إلغاء
                                    </Button>
                                    <Button type="submit" disabled={saving}>
                                        {saving && <Loader2 className="h-4 w-4 ml-2 animate-spin" />}
                                        حفظ التغييرات
                                    </Button>
                                </DialogFooter>
                            </form>
                        </Form>
                    )}
                </DialogContent>
            </Dialog>
        </div>
    )
}
