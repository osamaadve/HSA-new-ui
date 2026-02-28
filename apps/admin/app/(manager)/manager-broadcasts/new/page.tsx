"use client"

import { useState, useEffect, useCallback } from "react"
import { createSupabaseClient } from "@/lib/supabase"
import { Card, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Switch } from "@/components/ui/switch"
import { Badge } from "@/components/ui/badge"
import { Skeleton } from "@/components/ui/skeleton"
import { Checkbox } from "@/components/ui/checkbox"
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select"
import {
    Megaphone,
    ArrowRight,
    ArrowLeft,
    Users,
    MessageSquare,
    Calendar,
    CheckCircle,
    Loader2,
    Send,
    Clock,
} from "lucide-react"
import { useToast } from "@/components/ui/use-toast"
import { useRouter } from "next/navigation"
import { cn } from "@/lib/utils"

// =====================================================
// TYPES
// =====================================================

interface ContactList {
    id: string
    name: string
    contact_count: number
    list_type: string
}

interface BroadcastDraft {
    name: string
    description: string
    list_id: string | null
    audience_type: "list" | "segment" | "all"
    message_text: string
    subject: string
    channels: string[]
    schedule_type: "immediate" | "scheduled"
    scheduled_at: string
    timezone: string
    messages_per_second: number
    respect_quiet_hours: boolean
    quiet_start_time: string
    quiet_end_time: string
}

const STEPS = [
    { id: "audience", label: "الجمهور", icon: Users },
    { id: "message", label: "الرسالة", icon: MessageSquare },
    { id: "schedule", label: "الجدولة", icon: Calendar },
    { id: "review", label: "المراجعة", icon: CheckCircle },
]

const CHANNELS = [
    { id: "whatsapp", label: "واتساب", color: "bg-green-500" },
    { id: "messenger", label: "ماسنجر", color: "bg-blue-500" },
    { id: "instagram", label: "انستجرام", color: "bg-pink-500" },
    { id: "telegram", label: "تليجرام", color: "bg-sky-500" },
    { id: "email", label: "بريد إلكتروني", color: "bg-gray-500" },
]

const DEFAULT_DRAFT: BroadcastDraft = {
    name: "",
    description: "",
    list_id: null,
    audience_type: "list",
    message_text: "",
    subject: "",
    channels: ["whatsapp"],
    schedule_type: "immediate",
    scheduled_at: "",
    timezone: "Asia/Riyadh",
    messages_per_second: 10,
    respect_quiet_hours: true,
    quiet_start_time: "21:00",
    quiet_end_time: "08:00",
}

// =====================================================
// MAIN COMPONENT
// =====================================================

export default function NewBroadcastPage() {
    const [step, setStep] = useState(0)
    const [draft, setDraft] = useState<BroadcastDraft>(DEFAULT_DRAFT)
    const [contactLists, setContactLists] = useState<ContactList[]>([])
    const [loading, setLoading] = useState(true)
    const [submitting, setSubmitting] = useState(false)
    const [tenantId, setTenantId] = useState<string | null>(null)
    const [userId, setUserId] = useState<string | null>(null)

    const { toast } = useToast()
    const router = useRouter()
    const supabase = createSupabaseClient()

    // =====================================================
    // FETCH DATA
    // =====================================================

    const fetchData = useCallback(async () => {
        try {
            const { data: { user } } = await supabase.auth.getUser()
            if (!user) return

            const { data: userData } = await supabase
                .from("users")
                .select("tenant_id")
                .eq("id", user.id)
                .single()

            if (!userData?.tenant_id) return
            setTenantId(userData.tenant_id)
            setUserId(user.id)

            // Fetch contact lists
            const response = await fetch(`/api/contact-lists?tenantId=${userData.tenant_id}`)
            if (response.ok) {
                const data = await response.json()
                setContactLists(data.lists || [])
            }

        } catch (err) {
            console.error("Error fetching data:", err)
        } finally {
            setLoading(false)
        }
    }, [supabase])

    useEffect(() => {
        fetchData()
    }, [fetchData])

    // =====================================================
    // VALIDATION
    // =====================================================

    const validateStep = (stepIndex: number): boolean => {
        switch (stepIndex) {
            case 0: // Audience
                if (!draft.name.trim()) {
                    toast({ variant: "destructive", title: "خطأ", description: "يرجى إدخال اسم الحملة" })
                    return false
                }
                if (draft.audience_type === "list" && !draft.list_id) {
                    toast({ variant: "destructive", title: "خطأ", description: "يرجى اختيار قائمة جهات الاتصال" })
                    return false
                }
                return true

            case 1: // Message
                if (!draft.message_text.trim()) {
                    toast({ variant: "destructive", title: "خطأ", description: "يرجى إدخال نص الرسالة" })
                    return false
                }
                if (draft.channels.length === 0) {
                    toast({ variant: "destructive", title: "خطأ", description: "يرجى اختيار قناة واحدة على الأقل" })
                    return false
                }
                if (draft.channels.includes("email") && !draft.subject.trim()) {
                    toast({ variant: "destructive", title: "خطأ", description: "يرجى إدخال عنوان البريد الإلكتروني" })
                    return false
                }
                return true

            case 2: // Schedule
                if (draft.schedule_type === "scheduled" && !draft.scheduled_at) {
                    toast({ variant: "destructive", title: "خطأ", description: "يرجى تحديد موعد الإرسال" })
                    return false
                }
                return true

            default:
                return true
        }
    }

    const handleNext = () => {
        if (validateStep(step)) {
            setStep(step + 1)
        }
    }

    const handleBack = () => {
        setStep(step - 1)
    }

    // =====================================================
    // SUBMIT
    // =====================================================

    const handleSubmit = async (startImmediately: boolean = false) => {
        if (!tenantId) return
        setSubmitting(true)

        try {
            // Create broadcast
            const response = await fetch("/api/broadcasts", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    tenant_id: tenantId,
                    created_by: userId,
                    ...draft,
                }),
            })

            const data = await response.json()

            if (!response.ok) throw new Error(data.error)

            // Start immediately if requested
            if (startImmediately && data.broadcast_id) {
                const startResponse = await fetch(`/api/broadcasts/${data.broadcast_id}/start`, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ tenant_id: tenantId }),
                })

                if (!startResponse.ok) {
                    const startData = await startResponse.json()
                    throw new Error(startData.error)
                }

                toast({
                    title: "تم البدء",
                    description: "تم إنشاء الحملة وبدء الإرسال",
                })
            } else {
                toast({
                    title: "تم الإنشاء",
                    description: "تم إنشاء الحملة بنجاح",
                })
            }

            router.push("/manager-broadcasts")

        } catch (err) {
            toast({
                variant: "destructive",
                title: "خطأ",
                description: err instanceof Error ? err.message : "فشل في إنشاء الحملة",
            })
        } finally {
            setSubmitting(false)
        }
    }

    // =====================================================
    // RENDER
    // =====================================================

    if (loading) {
        return (
            <div className="container mx-auto py-6 space-y-6">
                <Skeleton className="h-10 w-64" />
                <Skeleton className="h-[600px] w-full" />
            </div>
        )
    }

    const selectedList = contactLists.find(l => l.id === draft.list_id)

    return (
        <div className="container mx-auto py-6 space-y-6 max-w-4xl">
            {/* Header */}
            <div>
                <h1 className="text-2xl font-bold flex items-center gap-2">
                    <Megaphone className="h-6 w-6 text-primary" />
                    حملة جديدة
                </h1>
                <p className="text-muted-foreground">
                    إنشاء حملة رسائل جماعية جديدة
                </p>
            </div>

            {/* Progress Steps */}
            <div className="flex justify-between mb-8">
                {STEPS.map((s, i) => {
                    const Icon = s.icon
                    return (
                        <div
                            key={s.id}
                            className={cn(
                                "flex items-center gap-2",
                                i <= step ? "text-primary" : "text-muted-foreground"
                            )}
                        >
                            <div
                                className={cn(
                                    "w-10 h-10 rounded-full flex items-center justify-center border-2 transition-colors",
                                    i < step ? "bg-primary border-primary text-primary-foreground" :
                                    i === step ? "border-primary text-primary" :
                                    "border-muted text-muted-foreground"
                                )}
                            >
                                {i < step ? <CheckCircle className="h-5 w-5" /> : <Icon className="h-5 w-5" />}
                            </div>
                            <span className="hidden sm:inline font-medium">{s.label}</span>
                            {i < STEPS.length - 1 && (
                                <div className={cn(
                                    "hidden sm:block w-12 h-0.5 mx-2",
                                    i < step ? "bg-primary" : "bg-muted"
                                )} />
                            )}
                        </div>
                    )
                })}
            </div>

            {/* Step Content */}
            <Card>
                <CardContent className="pt-6">
                    {/* Step 0: Audience */}
                    {step === 0 && (
                        <div className="space-y-6">
                            <div className="space-y-2">
                                <Label>اسم الحملة *</Label>
                                <Input
                                    placeholder="مثال: حملة رمضان 2026"
                                    value={draft.name}
                                    onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                                />
                            </div>

                            <div className="space-y-2">
                                <Label>الوصف (اختياري)</Label>
                                <Textarea
                                    placeholder="وصف مختصر للحملة..."
                                    value={draft.description}
                                    onChange={(e) => setDraft({ ...draft, description: e.target.value })}
                                    rows={2}
                                />
                            </div>

                            <div className="space-y-2">
                                <Label>قائمة جهات الاتصال *</Label>
                                <Select
                                    value={draft.list_id || ""}
                                    onValueChange={(value) => setDraft({ ...draft, list_id: value })}
                                >
                                    <SelectTrigger>
                                        <SelectValue placeholder="اختر قائمة..." />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {contactLists.length === 0 ? (
                                            <div className="p-4 text-center text-muted-foreground">
                                                <p>لا توجد قوائم</p>
                                                <Button
                                                    variant="link"
                                                    size="sm"
                                                    onClick={() => router.push("/manager-contact-lists")}
                                                >
                                                    إنشاء قائمة جديدة
                                                </Button>
                                            </div>
                                        ) : (
                                            contactLists.map((list) => (
                                                <SelectItem key={list.id} value={list.id}>
                                                    <div className="flex items-center justify-between w-full">
                                                        <span>{list.name}</span>
                                                        <Badge variant="secondary" className="mr-2">
                                                            {list.contact_count} جهة اتصال
                                                        </Badge>
                                                    </div>
                                                </SelectItem>
                                            ))
                                        )}
                                    </SelectContent>
                                </Select>
                                {selectedList && (
                                    <p className="text-sm text-muted-foreground">
                                        سيتم الإرسال إلى {selectedList.contact_count} جهة اتصال
                                    </p>
                                )}
                            </div>
                        </div>
                    )}

                    {/* Step 1: Message */}
                    {step === 1 && (
                        <div className="space-y-6">
                            <div className="space-y-2">
                                <Label>القنوات *</Label>
                                <div className="flex flex-wrap gap-3">
                                    {CHANNELS.map((channel) => (
                                        <label
                                            key={channel.id}
                                            className={cn(
                                                "flex items-center gap-2 px-4 py-2 rounded-lg border cursor-pointer transition-colors",
                                                draft.channels.includes(channel.id)
                                                    ? "border-primary bg-primary/5"
                                                    : "border-muted hover:border-muted-foreground"
                                            )}
                                        >
                                            <Checkbox
                                                checked={draft.channels.includes(channel.id)}
                                                onCheckedChange={(checked) => {
                                                    if (checked) {
                                                        setDraft({ ...draft, channels: [...draft.channels, channel.id] })
                                                    } else {
                                                        setDraft({ ...draft, channels: draft.channels.filter(c => c !== channel.id) })
                                                    }
                                                }}
                                            />
                                            <div className={cn("w-3 h-3 rounded-full", channel.color)} />
                                            <span>{channel.label}</span>
                                        </label>
                                    ))}
                                </div>
                            </div>

                            {draft.channels.includes("email") && (
                                <div className="space-y-2">
                                    <Label>عنوان البريد الإلكتروني *</Label>
                                    <Input
                                        placeholder="عنوان الرسالة..."
                                        value={draft.subject}
                                        onChange={(e) => setDraft({ ...draft, subject: e.target.value })}
                                    />
                                </div>
                            )}

                            <div className="space-y-2">
                                <Label>نص الرسالة *</Label>
                                <Textarea
                                    placeholder="اكتب رسالتك هنا..."
                                    value={draft.message_text}
                                    onChange={(e) => setDraft({ ...draft, message_text: e.target.value })}
                                    rows={6}
                                    dir="rtl"
                                />
                                <p className="text-sm text-muted-foreground">
                                    {draft.message_text.length} حرف
                                </p>
                            </div>
                        </div>
                    )}

                    {/* Step 2: Schedule */}
                    {step === 2 && (
                        <div className="space-y-6">
                            <div className="space-y-4">
                                <Label>موعد الإرسال</Label>
                                <div className="grid grid-cols-2 gap-4">
                                    <label
                                        className={cn(
                                            "flex items-center gap-3 p-4 rounded-lg border cursor-pointer transition-colors",
                                            draft.schedule_type === "immediate"
                                                ? "border-primary bg-primary/5"
                                                : "border-muted hover:border-muted-foreground"
                                        )}
                                    >
                                        <input
                                            type="radio"
                                            name="schedule_type"
                                            checked={draft.schedule_type === "immediate"}
                                            onChange={() => setDraft({ ...draft, schedule_type: "immediate" })}
                                            className="sr-only"
                                        />
                                        <Send className="h-5 w-5" />
                                        <div>
                                            <p className="font-medium">إرسال فوري</p>
                                            <p className="text-sm text-muted-foreground">البدء فور الإنشاء</p>
                                        </div>
                                    </label>

                                    <label
                                        className={cn(
                                            "flex items-center gap-3 p-4 rounded-lg border cursor-pointer transition-colors",
                                            draft.schedule_type === "scheduled"
                                                ? "border-primary bg-primary/5"
                                                : "border-muted hover:border-muted-foreground"
                                        )}
                                    >
                                        <input
                                            type="radio"
                                            name="schedule_type"
                                            checked={draft.schedule_type === "scheduled"}
                                            onChange={() => setDraft({ ...draft, schedule_type: "scheduled" })}
                                            className="sr-only"
                                        />
                                        <Clock className="h-5 w-5" />
                                        <div>
                                            <p className="font-medium">جدولة</p>
                                            <p className="text-sm text-muted-foreground">تحديد موعد لاحق</p>
                                        </div>
                                    </label>
                                </div>
                            </div>

                            {draft.schedule_type === "scheduled" && (
                                <div className="space-y-2">
                                    <Label>تاريخ ووقت الإرسال</Label>
                                    <Input
                                        type="datetime-local"
                                        value={draft.scheduled_at}
                                        onChange={(e) => setDraft({ ...draft, scheduled_at: e.target.value })}
                                        dir="ltr"
                                    />
                                </div>
                            )}

                            <div className="space-y-4 pt-4 border-t">
                                <div className="flex items-center justify-between">
                                    <div>
                                        <Label>احترام ساعات الهدوء</Label>
                                        <p className="text-sm text-muted-foreground">
                                            إيقاف الإرسال خلال ساعات الليل
                                        </p>
                                    </div>
                                    <Switch
                                        checked={draft.respect_quiet_hours}
                                        onCheckedChange={(checked) =>
                                            setDraft({ ...draft, respect_quiet_hours: checked })
                                        }
                                    />
                                </div>

                                {draft.respect_quiet_hours && (
                                    <div className="grid grid-cols-2 gap-4">
                                        <div className="space-y-2">
                                            <Label>بداية الهدوء</Label>
                                            <Input
                                                type="time"
                                                value={draft.quiet_start_time}
                                                onChange={(e) => setDraft({ ...draft, quiet_start_time: e.target.value })}
                                                dir="ltr"
                                            />
                                        </div>
                                        <div className="space-y-2">
                                            <Label>نهاية الهدوء</Label>
                                            <Input
                                                type="time"
                                                value={draft.quiet_end_time}
                                                onChange={(e) => setDraft({ ...draft, quiet_end_time: e.target.value })}
                                                dir="ltr"
                                            />
                                        </div>
                                    </div>
                                )}

                                <div className="space-y-2">
                                    <Label>سرعة الإرسال (رسالة/ثانية)</Label>
                                    <Input
                                        type="number"
                                        min={1}
                                        max={50}
                                        value={draft.messages_per_second}
                                        onChange={(e) => setDraft({ ...draft, messages_per_second: parseInt(e.target.value) || 10 })}
                                    />
                                </div>
                            </div>
                        </div>
                    )}

                    {/* Step 3: Review */}
                    {step === 3 && (
                        <div className="space-y-6">
                            <div className="grid gap-4">
                                <div className="p-4 rounded-lg bg-muted/50">
                                    <p className="text-sm text-muted-foreground">اسم الحملة</p>
                                    <p className="font-medium">{draft.name}</p>
                                </div>

                                <div className="p-4 rounded-lg bg-muted/50">
                                    <p className="text-sm text-muted-foreground">الجمهور</p>
                                    <p className="font-medium">
                                        {selectedList?.name || "غير محدد"} ({selectedList?.contact_count || 0} جهة اتصال)
                                    </p>
                                </div>

                                <div className="p-4 rounded-lg bg-muted/50">
                                    <p className="text-sm text-muted-foreground">القنوات</p>
                                    <div className="flex flex-wrap gap-2 mt-1">
                                        {draft.channels.map((channel) => {
                                            const ch = CHANNELS.find(c => c.id === channel)
                                            return (
                                                <Badge key={channel} variant="secondary">
                                                    {ch?.label || channel}
                                                </Badge>
                                            )
                                        })}
                                    </div>
                                </div>

                                <div className="p-4 rounded-lg bg-muted/50">
                                    <p className="text-sm text-muted-foreground">الرسالة</p>
                                    <p className="font-medium whitespace-pre-wrap mt-1">{draft.message_text}</p>
                                </div>

                                <div className="p-4 rounded-lg bg-muted/50">
                                    <p className="text-sm text-muted-foreground">الجدولة</p>
                                    <p className="font-medium">
                                        {draft.schedule_type === "immediate" ? "إرسال فوري" : `مجدول: ${draft.scheduled_at}`}
                                    </p>
                                </div>
                            </div>
                        </div>
                    )}
                </CardContent>
            </Card>

            {/* Navigation */}
            <div className="flex justify-between">
                <Button
                    variant="outline"
                    onClick={handleBack}
                    disabled={step === 0}
                >
                    <ArrowRight className="h-4 w-4 ml-2" />
                    السابق
                </Button>

                {step < STEPS.length - 1 ? (
                    <Button onClick={handleNext}>
                        التالي
                        <ArrowLeft className="h-4 w-4 mr-2" />
                    </Button>
                ) : (
                    <div className="flex gap-2">
                        <Button
                            variant="outline"
                            onClick={() => handleSubmit(false)}
                            disabled={submitting}
                        >
                            {submitting && <Loader2 className="h-4 w-4 animate-spin ml-2" />}
                            حفظ كمسودة
                        </Button>
                        <Button
                            onClick={() => handleSubmit(true)}
                            disabled={submitting}
                        >
                            {submitting && <Loader2 className="h-4 w-4 animate-spin ml-2" />}
                            <Send className="h-4 w-4 ml-2" />
                            إنشاء وبدء الإرسال
                        </Button>
                    </div>
                )}
            </div>
        </div>
    )
}
