"use client"

import { useState, useEffect, useCallback } from "react"
import { Button } from "@/components/ui/button"
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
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
    Pencil,
    Trash2,
    Star,
    Gift,
    Crown,
    Sparkles,
    Zap,
    Shield,
    Users,
    GripVertical,
    CheckCircle2,
} from "lucide-react"
import { useToast } from "@/components/ui/use-toast"

interface TierMeta {
    tier: string
    displayName: string
    displayNameAr: string
    description: string | null
    descriptionAr: string | null
    icon: string
    color: string
    sortOrder: number
    isActive: boolean
    isDefault: boolean
    tenantCount: number
    createdAt: string
    updatedAt: string
}

const ICON_OPTIONS = [
    { value: "gift", label: "هدية", icon: <Gift className="h-4 w-4" /> },
    { value: "star", label: "نجمة", icon: <Star className="h-4 w-4" /> },
    { value: "sparkles", label: "لمعان", icon: <Sparkles className="h-4 w-4" /> },
    { value: "crown", label: "تاج", icon: <Crown className="h-4 w-4" /> },
    { value: "zap", label: "صاعقة", icon: <Zap className="h-4 w-4" /> },
    { value: "shield", label: "درع", icon: <Shield className="h-4 w-4" /> },
]

const COLOR_OPTIONS = [
    { value: "gray", label: "رمادي" },
    { value: "blue", label: "أزرق" },
    { value: "purple", label: "بنفسجي" },
    { value: "amber", label: "عنبري" },
    { value: "green", label: "أخضر" },
    { value: "red", label: "أحمر" },
    { value: "indigo", label: "نيلي" },
    { value: "pink", label: "وردي" },
    { value: "teal", label: "أزرق مخضر" },
    { value: "orange", label: "برتقالي" },
]

const COLOR_MAP: Record<string, string> = {
    gray: "bg-gray-100 text-gray-800 dark:bg-gray-800 dark:text-gray-200",
    blue: "bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200",
    purple: "bg-purple-100 text-purple-800 dark:bg-purple-900 dark:text-purple-200",
    amber: "bg-amber-100 text-amber-800 dark:bg-amber-900 dark:text-amber-200",
    green: "bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200",
    red: "bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-200",
    indigo: "bg-indigo-100 text-indigo-800 dark:bg-indigo-900 dark:text-indigo-200",
    pink: "bg-pink-100 text-pink-800 dark:bg-pink-900 dark:text-pink-200",
    teal: "bg-teal-100 text-teal-800 dark:bg-teal-900 dark:text-teal-200",
    orange: "bg-orange-100 text-orange-800 dark:bg-orange-900 dark:text-orange-200",
}

const ICON_MAP: Record<string, React.ReactNode> = {
    gift: <Gift className="h-4 w-4" />,
    star: <Star className="h-4 w-4" />,
    sparkles: <Sparkles className="h-4 w-4" />,
    crown: <Crown className="h-4 w-4" />,
    zap: <Zap className="h-4 w-4" />,
    shield: <Shield className="h-4 w-4" />,
}

interface TierManagementSectionProps {
    onTiersChanged?: () => void
}

export function TierManagementSection({ onTiersChanged }: TierManagementSectionProps) {
    const { toast } = useToast()
    const [loading, setLoading] = useState(true)
    const [saving, setSaving] = useState(false)
    const [tiers, setTiers] = useState<TierMeta[]>([])

    // Dialog states
    const [createOpen, setCreateOpen] = useState(false)
    const [editOpen, setEditOpen] = useState(false)
    const [deleteOpen, setDeleteOpen] = useState(false)
    const [selectedTier, setSelectedTier] = useState<TierMeta | null>(null)

    // Create form
    const [createForm, setCreateForm] = useState({
        tier: "",
        displayName: "",
        displayNameAr: "",
        description: "",
        descriptionAr: "",
        icon: "star",
        color: "blue",
        cloneFrom: "basic",
        isDefault: false,
    })

    // Edit form
    const [editForm, setEditForm] = useState({
        displayName: "",
        displayNameAr: "",
        description: "",
        descriptionAr: "",
        icon: "star",
        color: "blue",
        isActive: true,
        isDefault: false,
    })

    // Delete form
    const [migrateTo, setMigrateTo] = useState<string>("")

    const fetchTiers = useCallback(async () => {
        try {
            setLoading(true)
            const res = await fetch("/api/admin/ai-settings/subscription-tiers/manage")
            if (!res.ok) throw new Error()
            const data = await res.json()
            setTiers(data.tiers || [])
        } catch {
            toast({ title: "خطأ", description: "فشل في تحميل الباقات", variant: "destructive" })
        } finally {
            setLoading(false)
        }
    }, [toast])

    useEffect(() => { fetchTiers() }, [fetchTiers])

    const handleCreate = async () => {
        if (!createForm.tier || !createForm.displayName || !createForm.displayNameAr) {
            toast({ title: "خطأ", description: "يجب ملء الحقول المطلوبة", variant: "destructive" })
            return
        }
        setSaving(true)
        try {
            const res = await fetch("/api/admin/ai-settings/subscription-tiers/manage", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(createForm),
            })
            const data = await res.json()
            if (!res.ok || !data.success) throw new Error(data.error || "Failed")
            toast({ title: "تم الإنشاء", description: `تم إنشاء باقة ${createForm.displayNameAr} بنجاح` })
            setCreateOpen(false)
            setCreateForm({ tier: "", displayName: "", displayNameAr: "", description: "", descriptionAr: "", icon: "star", color: "blue", cloneFrom: "basic", isDefault: false })
            await fetchTiers()
            onTiersChanged?.()
        } catch (err) {
            const message = err instanceof Error ? err.message : "فشل في إنشاء الباقة"
            toast({ title: "خطأ", description: message, variant: "destructive" })
        } finally {
            setSaving(false)
        }
    }

    const handleEdit = async () => {
        if (!selectedTier) return
        setSaving(true)
        try {
            const res = await fetch("/api/admin/ai-settings/subscription-tiers/manage", {
                method: "PUT",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ tier: selectedTier.tier, ...editForm }),
            })
            const data = await res.json()
            if (!res.ok || !data.success) throw new Error(data.error || "Failed")
            toast({ title: "تم التحديث", description: `تم تحديث باقة ${editForm.displayNameAr}` })
            setEditOpen(false)
            setSelectedTier(null)
            await fetchTiers()
            onTiersChanged?.()
        } catch (err) {
            const message = err instanceof Error ? err.message : "فشل في تحديث الباقة"
            toast({ title: "خطأ", description: message, variant: "destructive" })
        } finally {
            setSaving(false)
        }
    }

    const handleDelete = async () => {
        if (!selectedTier) return
        setSaving(true)
        try {
            const res = await fetch("/api/admin/ai-settings/subscription-tiers/manage", {
                method: "DELETE",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    tier: selectedTier.tier,
                    migrateTo: migrateTo || undefined,
                }),
            })
            const data = await res.json()
            if (!res.ok || !data.success) throw new Error(data.error || "Failed")
            toast({ title: "تم الحذف", description: `تم حذف باقة ${selectedTier.displayNameAr}` })
            setDeleteOpen(false)
            setSelectedTier(null)
            setMigrateTo("")
            await fetchTiers()
            onTiersChanged?.()
        } catch (err) {
            const message = err instanceof Error ? err.message : "فشل في حذف الباقة"
            toast({ title: "خطأ", description: message, variant: "destructive" })
        } finally {
            setSaving(false)
        }
    }

    const openEdit = (tier: TierMeta) => {
        setSelectedTier(tier)
        setEditForm({
            displayName: tier.displayName,
            displayNameAr: tier.displayNameAr,
            description: tier.description || "",
            descriptionAr: tier.descriptionAr || "",
            icon: tier.icon,
            color: tier.color,
            isActive: tier.isActive,
            isDefault: tier.isDefault,
        })
        setEditOpen(true)
    }

    const openDelete = (tier: TierMeta) => {
        setSelectedTier(tier)
        setMigrateTo("")
        setDeleteOpen(true)
    }

    if (loading) {
        return (
            <div className="flex items-center justify-center py-8">
                <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
        )
    }

    return (
        <>
            <Card>
                <CardHeader>
                    <div className="flex items-center justify-between">
                        <div>
                            <CardTitle className="text-base">إدارة الباقات</CardTitle>
                            <CardDescription>إنشاء وتعديل وحذف باقات الاشتراك</CardDescription>
                        </div>
                        <Button size="sm" onClick={() => setCreateOpen(true)}>
                            <Plus className="h-4 w-4 ml-2" />
                            إضافة باقة
                        </Button>
                    </div>
                </CardHeader>
                <CardContent>
                    <div className="space-y-3">
                        {tiers.map((tier) => (
                            <div
                                key={tier.tier}
                                className={`flex items-center justify-between p-3 rounded-lg border ${!tier.isActive ? "opacity-50" : ""}`}
                            >
                                <div className="flex items-center gap-3">
                                    <GripVertical className="h-4 w-4 text-muted-foreground" />
                                    <Badge className={COLOR_MAP[tier.color] || COLOR_MAP.blue}>
                                        {ICON_MAP[tier.icon] || <Star className="h-4 w-4" />}
                                        <span className="mr-1">{tier.displayNameAr}</span>
                                    </Badge>
                                    <span className="text-xs text-muted-foreground font-mono">{tier.tier}</span>
                                    {tier.isDefault && (
                                        <Badge variant="outline" className="text-xs">
                                            <CheckCircle2 className="h-3 w-3 ml-1" />
                                            افتراضي
                                        </Badge>
                                    )}
                                    {!tier.isActive && (
                                        <Badge variant="secondary" className="text-xs">معطل</Badge>
                                    )}
                                </div>
                                <div className="flex items-center gap-2">
                                    <span className="text-xs text-muted-foreground flex items-center gap-1">
                                        <Users className="h-3 w-3" />
                                        {tier.tenantCount}
                                    </span>
                                    <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => openEdit(tier)}>
                                        <Pencil className="h-3.5 w-3.5" />
                                    </Button>
                                    <Button
                                        variant="ghost"
                                        size="icon"
                                        className="h-7 w-7 text-red-600 hover:text-red-700 hover:bg-red-50"
                                        onClick={() => openDelete(tier)}
                                        disabled={tier.isDefault}
                                    >
                                        <Trash2 className="h-3.5 w-3.5" />
                                    </Button>
                                </div>
                            </div>
                        ))}
                    </div>
                </CardContent>
            </Card>

            {/* Create Tier Dialog */}
            <Dialog open={createOpen} onOpenChange={(open) => { setCreateOpen(open); if (!open) setCreateForm({ tier: "", displayName: "", displayNameAr: "", description: "", descriptionAr: "", icon: "star", color: "blue", cloneFrom: "basic", isDefault: false }) }}>
                <DialogContent className="max-w-lg">
                    <DialogHeader>
                        <DialogTitle>إنشاء باقة جديدة</DialogTitle>
                        <DialogDescription>
                            سيتم نسخ إعدادات AI من الباقة المصدر
                        </DialogDescription>
                    </DialogHeader>
                    <div className="space-y-4 py-4">
                        <div className="grid grid-cols-2 gap-4">
                            <div className="space-y-2">
                                <Label>معرّف الباقة (إنجليزي، صغير)</Label>
                                <Input
                                    placeholder="premium"
                                    value={createForm.tier}
                                    onChange={(e) => setCreateForm({ ...createForm, tier: e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, '') })}
                                />
                            </div>
                            <div className="space-y-2">
                                <Label>نسخ الإعدادات من</Label>
                                <Select value={createForm.cloneFrom} onValueChange={(v) => setCreateForm({ ...createForm, cloneFrom: v })}>
                                    <SelectTrigger><SelectValue /></SelectTrigger>
                                    <SelectContent>
                                        {tiers.map(t => (
                                            <SelectItem key={t.tier} value={t.tier}>{t.displayNameAr}</SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </div>
                        </div>
                        <div className="grid grid-cols-2 gap-4">
                            <div className="space-y-2">
                                <Label>الاسم (إنجليزي)</Label>
                                <Input placeholder="Premium" value={createForm.displayName} onChange={(e) => setCreateForm({ ...createForm, displayName: e.target.value })} />
                            </div>
                            <div className="space-y-2">
                                <Label>الاسم (عربي)</Label>
                                <Input placeholder="مميز" value={createForm.displayNameAr} onChange={(e) => setCreateForm({ ...createForm, displayNameAr: e.target.value })} />
                            </div>
                        </div>
                        <div className="grid grid-cols-2 gap-4">
                            <div className="space-y-2">
                                <Label>الوصف (إنجليزي)</Label>
                                <Input placeholder="Premium features..." value={createForm.description} onChange={(e) => setCreateForm({ ...createForm, description: e.target.value })} />
                            </div>
                            <div className="space-y-2">
                                <Label>الوصف (عربي)</Label>
                                <Input placeholder="ميزات مميزة..." value={createForm.descriptionAr} onChange={(e) => setCreateForm({ ...createForm, descriptionAr: e.target.value })} />
                            </div>
                        </div>
                        <div className="grid grid-cols-2 gap-4">
                            <div className="space-y-2">
                                <Label>الأيقونة</Label>
                                <Select value={createForm.icon} onValueChange={(v) => setCreateForm({ ...createForm, icon: v })}>
                                    <SelectTrigger><SelectValue /></SelectTrigger>
                                    <SelectContent>
                                        {ICON_OPTIONS.map(opt => (
                                            <SelectItem key={opt.value} value={opt.value}>
                                                <span className="flex items-center gap-2">{opt.icon} {opt.label}</span>
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </div>
                            <div className="space-y-2">
                                <Label>اللون</Label>
                                <Select value={createForm.color} onValueChange={(v) => setCreateForm({ ...createForm, color: v })}>
                                    <SelectTrigger><SelectValue /></SelectTrigger>
                                    <SelectContent>
                                        {COLOR_OPTIONS.map(opt => (
                                            <SelectItem key={opt.value} value={opt.value}>
                                                <span className="flex items-center gap-2">
                                                    <span className={`w-3 h-3 rounded-full ${COLOR_MAP[opt.value]?.split(' ')[0]}`} />
                                                    {opt.label}
                                                </span>
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </div>
                        </div>
                        {/* Preview */}
                        {createForm.tier && (
                            <div className="flex items-center gap-2 p-3 bg-muted rounded-lg">
                                <span className="text-xs text-muted-foreground">معاينة:</span>
                                <Badge className={COLOR_MAP[createForm.color] || COLOR_MAP.blue}>
                                    {ICON_MAP[createForm.icon] || <Star className="h-4 w-4" />}
                                    <span className="mr-1">{createForm.displayNameAr || createForm.tier}</span>
                                </Badge>
                            </div>
                        )}
                    </div>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setCreateOpen(false)}>إلغاء</Button>
                        <Button onClick={handleCreate} disabled={saving || !createForm.tier || !createForm.displayName || !createForm.displayNameAr}>
                            {saving && <Loader2 className="h-4 w-4 ml-2 animate-spin" />}
                            إنشاء
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* Edit Tier Dialog */}
            <Dialog open={editOpen} onOpenChange={setEditOpen}>
                <DialogContent className="max-w-lg">
                    <DialogHeader>
                        <DialogTitle>تعديل باقة {selectedTier?.displayNameAr}</DialogTitle>
                        <DialogDescription>
                            تعديل البيانات الوصفية للباقة (المعرّف لا يمكن تغييره)
                        </DialogDescription>
                    </DialogHeader>
                    {selectedTier && (
                        <div className="space-y-4 py-4">
                            <div className="flex items-center gap-2 p-3 bg-muted rounded-lg">
                                <span className="text-xs text-muted-foreground">المعرّف:</span>
                                <span className="font-mono text-sm">{selectedTier.tier}</span>
                                {selectedTier.tenantCount > 0 && (
                                    <Badge variant="outline" className="text-xs mr-auto">
                                        <Users className="h-3 w-3 ml-1" />
                                        {selectedTier.tenantCount} مستأجر
                                    </Badge>
                                )}
                            </div>
                            <div className="grid grid-cols-2 gap-4">
                                <div className="space-y-2">
                                    <Label>الاسم (إنجليزي)</Label>
                                    <Input value={editForm.displayName} onChange={(e) => setEditForm({ ...editForm, displayName: e.target.value })} />
                                </div>
                                <div className="space-y-2">
                                    <Label>الاسم (عربي)</Label>
                                    <Input value={editForm.displayNameAr} onChange={(e) => setEditForm({ ...editForm, displayNameAr: e.target.value })} />
                                </div>
                            </div>
                            <div className="grid grid-cols-2 gap-4">
                                <div className="space-y-2">
                                    <Label>الوصف (إنجليزي)</Label>
                                    <Input value={editForm.description} onChange={(e) => setEditForm({ ...editForm, description: e.target.value })} />
                                </div>
                                <div className="space-y-2">
                                    <Label>الوصف (عربي)</Label>
                                    <Input value={editForm.descriptionAr} onChange={(e) => setEditForm({ ...editForm, descriptionAr: e.target.value })} />
                                </div>
                            </div>
                            <div className="grid grid-cols-2 gap-4">
                                <div className="space-y-2">
                                    <Label>الأيقونة</Label>
                                    <Select value={editForm.icon} onValueChange={(v) => setEditForm({ ...editForm, icon: v })}>
                                        <SelectTrigger><SelectValue /></SelectTrigger>
                                        <SelectContent>
                                            {ICON_OPTIONS.map(opt => (
                                                <SelectItem key={opt.value} value={opt.value}>
                                                    <span className="flex items-center gap-2">{opt.icon} {opt.label}</span>
                                                </SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                </div>
                                <div className="space-y-2">
                                    <Label>اللون</Label>
                                    <Select value={editForm.color} onValueChange={(v) => setEditForm({ ...editForm, color: v })}>
                                        <SelectTrigger><SelectValue /></SelectTrigger>
                                        <SelectContent>
                                            {COLOR_OPTIONS.map(opt => (
                                                <SelectItem key={opt.value} value={opt.value}>
                                                    <span className="flex items-center gap-2">
                                                        <span className={`w-3 h-3 rounded-full ${COLOR_MAP[opt.value]?.split(' ')[0]}`} />
                                                        {opt.label}
                                                    </span>
                                                </SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                </div>
                            </div>
                            <div className="flex items-center justify-between">
                                <div className="flex items-center gap-3">
                                    <Switch checked={editForm.isActive} onCheckedChange={(v) => setEditForm({ ...editForm, isActive: v })} />
                                    <Label>مفعّلة</Label>
                                </div>
                                <div className="flex items-center gap-3">
                                    <Switch checked={editForm.isDefault} onCheckedChange={(v) => setEditForm({ ...editForm, isDefault: v })} />
                                    <Label>الباقة الافتراضية</Label>
                                </div>
                            </div>
                            {/* Preview */}
                            <div className="flex items-center gap-2 p-3 bg-muted rounded-lg">
                                <span className="text-xs text-muted-foreground">معاينة:</span>
                                <Badge className={COLOR_MAP[editForm.color] || COLOR_MAP.blue}>
                                    {ICON_MAP[editForm.icon] || <Star className="h-4 w-4" />}
                                    <span className="mr-1">{editForm.displayNameAr}</span>
                                </Badge>
                            </div>
                        </div>
                    )}
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setEditOpen(false)}>إلغاء</Button>
                        <Button onClick={handleEdit} disabled={saving}>
                            {saving && <Loader2 className="h-4 w-4 ml-2 animate-spin" />}
                            حفظ التغييرات
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* Delete Tier Dialog */}
            <AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>حذف باقة {selectedTier?.displayNameAr}</AlertDialogTitle>
                        <AlertDialogDescription>
                            {selectedTier?.tenantCount && selectedTier.tenantCount > 0 ? (
                                <>
                                    هذه الباقة لديها <strong>{selectedTier.tenantCount}</strong> مستأجر نشط.
                                    يجب تحديد باقة بديلة لنقل المستأجرين إليها قبل الحذف.
                                </>
                            ) : (
                                <>هل أنت متأكد من حذف هذه الباقة؟ لا يمكن التراجع عن هذا الإجراء.</>
                            )}
                        </AlertDialogDescription>
                    </AlertDialogHeader>

                    {selectedTier && selectedTier.tenantCount > 0 && (
                        <div className="space-y-2 py-2">
                            <Label>نقل المستأجرين إلى:</Label>
                            <Select value={migrateTo} onValueChange={setMigrateTo}>
                                <SelectTrigger><SelectValue placeholder="اختر باقة بديلة" /></SelectTrigger>
                                <SelectContent>
                                    {tiers.filter(t => t.tier !== selectedTier.tier && t.isActive).map(t => (
                                        <SelectItem key={t.tier} value={t.tier}>{t.displayNameAr}</SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                    )}

                    <AlertDialogFooter>
                        <AlertDialogCancel>إلغاء</AlertDialogCancel>
                        <AlertDialogAction
                            onClick={handleDelete}
                            className="bg-red-600 hover:bg-red-700"
                            disabled={saving || (selectedTier?.tenantCount ? selectedTier.tenantCount > 0 && !migrateTo : false)}
                        >
                            {saving && <Loader2 className="h-4 w-4 ml-2 animate-spin" />}
                            حذف
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </>
    )
}
