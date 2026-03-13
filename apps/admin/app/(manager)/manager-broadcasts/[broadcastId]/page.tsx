"use client"

import { useState, useEffect, useCallback } from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Skeleton } from "@/components/ui/skeleton"
import { Progress } from "@/components/ui/progress"
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/table-primitives"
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
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select"
import {
    Megaphone,
    ArrowRight,
    Play,
    Pause,
    XCircle,
    CheckCircle,
    AlertCircle,
    Clock,
    Loader2,
    Users,
    Send,
    Mail,
    SkipForward,
    AlertTriangle,
    Info,
    Wifi,
} from "lucide-react"
import { useToast } from "@/components/ui/use-toast"
import { useRouter, useParams } from "next/navigation"
import { formatDistanceToNow } from "date-fns"
import { ar } from "date-fns/locale"
import { useBroadcastDetailRealtime } from "@/lib/hooks/use-broadcast-realtime"

// =====================================================
// TYPES
// =====================================================

interface BroadcastStats {
    id: string
    name: string
    description: string | null
    status: string
    channels: string[]
    total_recipients: number
    sent_count: number
    delivered_count: number
    read_count: number
    failed_count: number
    skipped_count: number
    progress_percent: number
    started_at: string | null
    completed_at: string | null
    created_at: string
    message_template_id: string | null
    message_template_params: Record<string, string> | null
    message_template_language: string | null
}

interface Recipient {
    id: string
    phone_number: string | null
    email: string | null
    display_name: string | null
    status: string
    channel_status: Record<string, string>
    sent_at: string | null
    error_message: string | null
}

const STATUS_CONFIG: Record<string, { label: string; variant: "default" | "secondary" | "destructive" | "outline"; icon: React.ReactNode }> = {
    draft: { label: "مسودة", variant: "secondary", icon: <Clock className="h-4 w-4" /> },
    scheduled: { label: "مجدول", variant: "outline", icon: <Clock className="h-4 w-4" /> },
    sending: { label: "جاري الإرسال", variant: "default", icon: <Loader2 className="h-4 w-4 animate-spin" /> },
    paused: { label: "متوقف", variant: "outline", icon: <Pause className="h-4 w-4" /> },
    completed: { label: "مكتمل", variant: "default", icon: <CheckCircle className="h-4 w-4" /> },
    cancelled: { label: "ملغي", variant: "secondary", icon: <XCircle className="h-4 w-4" /> },
    failed: { label: "فشل", variant: "destructive", icon: <AlertCircle className="h-4 w-4" /> },
}

const RECIPIENT_STATUS_CONFIG: Record<string, { label: string; variant: "default" | "secondary" | "destructive" | "outline" }> = {
    pending: { label: "في الانتظار", variant: "secondary" },
    queued: { label: "في الطابور", variant: "outline" },
    sent: { label: "تم الإرسال", variant: "default" },
    delivered: { label: "تم التسليم", variant: "default" },
    read: { label: "تمت القراءة", variant: "default" },
    failed: { label: "فشل", variant: "destructive" },
    skipped: { label: "تم التخطي", variant: "outline" },
}

/**
 * Parse raw error messages into user-friendly Arabic explanations with root cause and fix
 */
function parseRecipientError(error: string | null): { cause: string; fix: string; icon: 'window' | 'template' | 'platform' | 'error' } | null {
    if (!error) return null
    const lower = error.toLowerCase()

    // Window closed + no template (WhatsApp)
    if (lower.includes('window closed') && lower.includes('template')) {
        return {
            cause: 'نافذة الرسائل المجانية منتهية (مر أكثر من 24 ساعة منذ آخر رسالة من العميل)',
            fix: 'أضف قالب رسالة واتساب معتمد من Meta في إعدادات الحملة لإرسال رسائل خارج النافذة',
            icon: 'window',
        }
    }

    // Messenger/Instagram window closed
    if (lower.includes('messenger') && lower.includes('window closed')) {
        return {
            cause: 'نافذة الرسائل منتهية — ماسنجر لا يسمح بالرسائل الترويجية خارج نافذة 24 ساعة',
            fix: 'أرسل الحملة خلال 24 ساعة من آخر تفاعل للعميل، أو استخدم قناة أخرى مثل واتساب',
            icon: 'platform',
        }
    }
    if (lower.includes('instagram') && lower.includes('window closed')) {
        return {
            cause: 'نافذة الرسائل منتهية — انستغرام لا يسمح بالرسائل الترويجية خارج نافذة 24 ساعة',
            fix: 'أرسل الحملة خلال 24 ساعة من آخر تفاعل للعميل، أو استخدم قناة أخرى',
            icon: 'platform',
        }
    }

    // No phone/contact
    if (lower.includes('no phone') || lower.includes('no messenger contact') || lower.includes('no instagram contact')) {
        return {
            cause: 'بيانات الاتصال ناقصة — لا يوجد رقم هاتف أو معرف منصة لهذا المستلم',
            fix: 'تأكد من أن جهة الاتصال لديها بيانات المنصة المطلوبة في قائمة جهات الاتصال',
            icon: 'error',
        }
    }

    // Could not resolve PSID/IGSID
    if (lower.includes('could not resolve')) {
        return {
            cause: 'تعذر العثور على معرف المنصة لهذا المستلم',
            fix: 'قد تكون جهة الاتصال غير مرتبطة بحساب المنصة بشكل صحيح. أعد استيراد جهة الاتصال',
            icon: 'error',
        }
    }

    // Rate limit
    if (lower.includes('rate limit') || lower.includes('429') || lower.includes('too many')) {
        return {
            cause: 'تم تجاوز حد الإرسال المسموح من المنصة',
            fix: 'قلل سرعة الإرسال في إعدادات الحملة أو أعد المحاولة لاحقاً',
            icon: 'error',
        }
    }

    // Channel not configured
    if (lower.includes('not configured')) {
        const channel = lower.includes('whatsapp') ? 'واتساب'
            : lower.includes('messenger') ? 'ماسنجر'
            : lower.includes('instagram') ? 'انستجرام'
            : lower.includes('telegram') ? 'تليجرام'
            : 'القناة'
        return {
            cause: `${channel} غير مُهيأ لهذا الحساب`,
            fix: 'اذهب إلى إعدادات قنوات المراسلة وقم بتهيئة القناة أولاً',
            icon: 'platform',
        }
    }

    // Channel disabled
    if (lower.includes('channel is disabled')) {
        const channel = lower.includes('whatsapp') ? 'واتساب'
            : lower.includes('messenger') ? 'ماسنجر'
            : lower.includes('instagram') ? 'انستجرام'
            : lower.includes('telegram') ? 'تليجرام'
            : 'القناة'
        return {
            cause: `قناة ${channel} معطلة حالياً`,
            fix: 'فعّل القناة من إعدادات قنوات المراسلة ثم أعد تشغيل الحملة',
            icon: 'platform',
        }
    }

    // Email not configured / daily limit
    if (lower.includes('email not configured') || lower.includes('daily email limit')) {
        return {
            cause: lower.includes('daily') ? 'تم الوصول للحد اليومي لإرسال البريد الإلكتروني' : 'البريد الإلكتروني غير مُهيأ',
            fix: lower.includes('daily') ? 'انتظر حتى الغد أو ارفع الحد اليومي من إعدادات البريد' : 'قم بإعداد مزود البريد الإلكتروني من إعدادات القنوات',
            icon: 'platform',
        }
    }

    // Generic fallback
    return {
        cause: error,
        fix: 'تحقق من إعدادات القناة وبيانات جهة الاتصال',
        icon: 'error',
    }
}

const CHANNEL_LABELS: Record<string, string> = {
    whatsapp: "واتساب",
    messenger: "ماسنجر",
    instagram: "انستجرام",
    telegram: "تليجرام",
    email: "بريد إلكتروني",
}

// =====================================================
// MAIN COMPONENT
// =====================================================

export default function BroadcastDetailPage() {
    const params = useParams()
    const broadcastId = params.broadcastId as string

    const [broadcast, setBroadcast] = useState<BroadcastStats | null>(null)
    const [recipients, setRecipients] = useState<Recipient[]>([])
    const [loading, setLoading] = useState(true)
    const [actionLoading, setActionLoading] = useState(false)
    const [recipientFilter, setRecipientFilter] = useState("all")

    // Confirmation dialog state
    const [confirmDialog, setConfirmDialog] = useState<{
        open: boolean
        type: "start" | "cancel" | null
    }>({ open: false, type: null })

    const { toast } = useToast()
    const router = useRouter()
    // FETCH DATA
    // =====================================================

    const fetchData = useCallback(async () => {
        try {
            // Fetch broadcast stats
            const broadcastResponse = await fetch(
                `/api/broadcasts/${broadcastId}`
            )
            if (broadcastResponse.ok) {
                const data = await broadcastResponse.json()
                setBroadcast(data.broadcast)
            }

            // Fetch recipients
            const recipientsResponse = await fetch(
                `/api/broadcasts/${broadcastId}/recipients?${recipientFilter !== "all" ? `status=${recipientFilter}&` : ""}limit=100`
            )
            if (recipientsResponse.ok) {
                const data = await recipientsResponse.json()
                setRecipients(data.recipients || [])
            }

        } catch (err) {
            console.error("Error fetching data:", err)
            toast({
                variant: "destructive",
                title: "خطأ",
                description: "فشل في تحميل البيانات",
            })
        } finally {
            setLoading(false)
        }
    }, [broadcastId, recipientFilter, toast])

    useEffect(() => {
        fetchData()
    }, [fetchData])

    // Realtime subscription — replaces polling for live progress updates
    const { isConnected: realtimeConnected } = useBroadcastDetailRealtime(broadcastId, {
        onProgressUpdate: (data) => {
            // Update broadcast stats in-place without full refetch
            setBroadcast(prev => prev ? {
                ...prev,
                ...data,
                status: (data.status as BroadcastStats["status"]) || prev.status,
            } : prev)
        },
        onStatusChange: (newStatus) => {
            // Full refetch on status change to get fresh recipient data too
            fetchData()
            // If completed/failed, also refresh recipients
            if (newStatus === "completed" || newStatus === "failed" || newStatus === "paused") {
                fetchData()
            }
        },
        enableToasts: true,
    })

    // Fallback polling only when realtime is not connected and broadcast is sending
    useEffect(() => {
        if (!realtimeConnected && broadcast?.status === "sending") {
            const interval = setInterval(fetchData, 5000)
            return () => clearInterval(interval)
        }
    }, [broadcast?.status, realtimeConnected, fetchData])

    // =====================================================
    // ACTIONS
    // =====================================================

    const handleStart = async () => {
        setActionLoading(true)

        try {
            const response = await fetch(`/api/broadcasts/${broadcastId}/start`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({}),
            })

            const data = await response.json()
            if (!response.ok) throw new Error(data.error)

            toast({
                title: "تم البدء",
                description: `بدأ إرسال الحملة إلى ${data.recipient_count} مستلم`,
            })

            fetchData()

        } catch (err) {
            toast({
                variant: "destructive",
                title: "خطأ",
                description: err instanceof Error ? err.message : "فشل في بدء الحملة",
            })
        } finally {
            setActionLoading(false)
        }
    }

    const confirmAndStart = () => setConfirmDialog({ open: true, type: "start" })

    const handlePause = async () => {
        setActionLoading(true)

        try {
            const response = await fetch(`/api/broadcasts/${broadcastId}/pause`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({}),
            })

            if (!response.ok) {
                const data = await response.json()
                throw new Error(data.error)
            }

            toast({ title: "تم الإيقاف", description: "تم إيقاف الحملة مؤقتاً" })
            fetchData()

        } catch (err) {
            toast({
                variant: "destructive",
                title: "خطأ",
                description: err instanceof Error ? err.message : "فشل في إيقاف الحملة",
            })
        } finally {
            setActionLoading(false)
        }
    }

    const handleCancel = async () => {
        setActionLoading(true)

        try {
            const response = await fetch(`/api/broadcasts/${broadcastId}/cancel`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({}),
            })

            if (!response.ok) {
                const data = await response.json()
                throw new Error(data.error)
            }

            toast({ title: "تم الإلغاء", description: "تم إلغاء الحملة" })
            fetchData()

        } catch (err) {
            toast({
                variant: "destructive",
                title: "خطأ",
                description: err instanceof Error ? err.message : "فشل في إلغاء الحملة",
            })
        } finally {
            setActionLoading(false)
        }
    }

    const confirmAndCancel = () => setConfirmDialog({ open: true, type: "cancel" })

    const handleConfirmAction = () => {
        const { type } = confirmDialog
        setConfirmDialog({ open: false, type: null })
        if (type === "start") handleStart()
        else if (type === "cancel") handleCancel()
    }

    // =====================================================
    // RENDER
    // =====================================================

    if (loading) {
        return (
            <div className="container mx-auto py-6 space-y-6">
                <Skeleton className="h-10 w-64" />
                <Skeleton className="h-[400px] w-full" />
            </div>
        )
    }

    if (!broadcast) {
        return (
            <div className="container mx-auto py-6 text-center">
                <p className="text-muted-foreground">الحملة غير موجودة</p>
                <Button variant="link" onClick={() => router.push("/manager-broadcasts")}>
                    العودة للقائمة
                </Button>
            </div>
        )
    }

    const statusConfig = STATUS_CONFIG[broadcast.status]

    return (
        <div className="container mx-auto py-6 space-y-6">
            {/* Header */}
            <div className="flex items-center justify-between">
                <div className="flex items-center gap-4">
                    <Button variant="ghost" size="icon" onClick={() => router.push("/manager-broadcasts")}>
                        <ArrowRight className="h-5 w-5" />
                    </Button>
                    <div>
                        <h1 className="text-2xl font-bold flex items-center gap-2">
                            <Megaphone className="h-6 w-6 text-primary" />
                            {broadcast.name}
                        </h1>
                        {broadcast.description && (
                            <p className="text-muted-foreground">{broadcast.description}</p>
                        )}
                    </div>
                </div>

                <div className="flex items-center gap-2">
                    <Badge variant={statusConfig.variant} className="gap-1 text-base px-3 py-1">
                        {statusConfig.icon}
                        {statusConfig.label}
                    </Badge>

                    {(broadcast.status === "draft" || broadcast.status === "scheduled" || broadcast.status === "paused") && (
                        <Button onClick={confirmAndStart} disabled={actionLoading}>
                            {actionLoading ? <Loader2 className="h-4 w-4 animate-spin ml-2" /> : <Play className="h-4 w-4 ml-2" />}
                            بدء الإرسال
                        </Button>
                    )}

                    {broadcast.status === "sending" && (
                        <Button variant="outline" onClick={handlePause} disabled={actionLoading}>
                            {actionLoading ? <Loader2 className="h-4 w-4 animate-spin ml-2" /> : <Pause className="h-4 w-4 ml-2" />}
                            إيقاف مؤقت
                        </Button>
                    )}

                    {["draft", "scheduled", "sending", "paused"].includes(broadcast.status) && (
                        <Button variant="destructive" onClick={confirmAndCancel} disabled={actionLoading}>
                            <XCircle className="h-4 w-4 ml-2" />
                            إلغاء
                        </Button>
                    )}

                    {realtimeConnected && (
                        <div className="flex items-center gap-1 text-[10px] text-emerald-600">
                            <Wifi className="h-3 w-3" />
                            مباشر
                        </div>
                    )}
                </div>
            </div>

            {/* Stats Cards */}
            <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
                <Card>
                    <CardContent className="pt-6">
                        <div className="flex items-center gap-3">
                            <div className="p-2 rounded-lg bg-primary/10">
                                <Users className="h-5 w-5 text-primary" />
                            </div>
                            <div>
                                <p className="text-2xl font-bold">{broadcast.total_recipients.toLocaleString()}</p>
                                <p className="text-sm text-muted-foreground">إجمالي المستلمين</p>
                            </div>
                        </div>
                    </CardContent>
                </Card>

                <Card>
                    <CardContent className="pt-6">
                        <div className="flex items-center gap-3">
                            <div className="p-2 rounded-lg bg-green-500/10">
                                <Send className="h-5 w-5 text-green-500" />
                            </div>
                            <div>
                                <p className="text-2xl font-bold">{broadcast.sent_count.toLocaleString()}</p>
                                <p className="text-sm text-muted-foreground">تم الإرسال</p>
                            </div>
                        </div>
                    </CardContent>
                </Card>

                <Card>
                    <CardContent className="pt-6">
                        <div className="flex items-center gap-3">
                            <div className="p-2 rounded-lg bg-blue-500/10">
                                <Mail className="h-5 w-5 text-blue-500" />
                            </div>
                            <div>
                                <p className="text-2xl font-bold">{broadcast.delivered_count.toLocaleString()}</p>
                                <p className="text-sm text-muted-foreground">تم التسليم</p>
                            </div>
                        </div>
                    </CardContent>
                </Card>

                <Card>
                    <CardContent className="pt-6">
                        <div className="flex items-center gap-3">
                            <div className="p-2 rounded-lg bg-amber-500/10">
                                <SkipForward className="h-5 w-5 text-amber-500" />
                            </div>
                            <div>
                                <p className="text-2xl font-bold">{broadcast.skipped_count.toLocaleString()}</p>
                                <p className="text-sm text-muted-foreground">تم التخطي</p>
                            </div>
                        </div>
                    </CardContent>
                </Card>

                <Card>
                    <CardContent className="pt-6">
                        <div className="flex items-center gap-3">
                            <div className="p-2 rounded-lg bg-red-500/10">
                                <AlertCircle className="h-5 w-5 text-red-500" />
                            </div>
                            <div>
                                <p className="text-2xl font-bold">{broadcast.failed_count.toLocaleString()}</p>
                                <p className="text-sm text-muted-foreground">فشل</p>
                            </div>
                        </div>
                    </CardContent>
                </Card>
            </div>

            {/* Progress */}
            {broadcast.status === "sending" && (
                <Card>
                    <CardHeader>
                        <CardTitle>التقدم</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="space-y-2">
                            <div className="flex justify-between text-sm">
                                <span>{broadcast.sent_count} من {broadcast.total_recipients}</span>
                                <span>{broadcast.progress_percent}%</span>
                            </div>
                            <Progress value={broadcast.progress_percent} className="h-3" />
                        </div>
                    </CardContent>
                </Card>
            )}

            {/* Channels */}
            <Card>
                <CardHeader>
                    <CardTitle>القنوات</CardTitle>
                </CardHeader>
                <CardContent>
                    <div className="flex flex-wrap gap-2">
                        {broadcast.channels.map((channel) => (
                            <Badge key={channel} variant="outline" className="text-base px-3 py-1">
                                {CHANNEL_LABELS[channel] || channel}
                            </Badge>
                        ))}
                    </div>
                </CardContent>
            </Card>

            {/* WhatsApp Template Info */}
            {broadcast.message_template_id && (
                <Card>
                    <CardHeader>
                        <CardTitle className="flex items-center gap-2">
                            <Info className="h-4 w-4" />
                            قالب واتساب
                        </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-3">
                        <div className="flex items-center gap-2">
                            <span className="text-sm text-muted-foreground">اسم القالب:</span>
                            <Badge variant="outline" className="font-mono">{broadcast.message_template_id}</Badge>
                        </div>
                        {broadcast.message_template_language && (
                            <div className="flex items-center gap-2">
                                <span className="text-sm text-muted-foreground">اللغة:</span>
                                <Badge variant="secondary">{broadcast.message_template_language.toUpperCase()}</Badge>
                            </div>
                        )}
                        {broadcast.message_template_params && Object.keys(broadcast.message_template_params).length > 0 && (
                            <div className="space-y-1.5">
                                <span className="text-sm text-muted-foreground">المتغيرات:</span>
                                <div className="flex flex-wrap gap-1.5">
                                    {Object.entries(broadcast.message_template_params).map(([key, val]) => {
                                        const sourceLabels: Record<string, string> = {
                                            '__auto_customer_name__': '🧑 اسم العميل',
                                            '__auto_catalog_text__': '📦 نص الكتالوج',
                                            '__auto_broadcast_text__': '📝 نص الرسالة',
                                        }
                                        return val ? (
                                            <Badge key={key} variant="secondary" className="text-xs font-mono">
                                                {`{{${key}}}`} = {sourceLabels[val] || val}
                                            </Badge>
                                        ) : null
                                    })}
                                </div>
                            </div>
                        )}
                        <p className="text-xs text-muted-foreground">
                            يُستخدم هذا القالب للمستلمين خارج نافذة 24 ساعة (رسالة مدفوعة)
                        </p>
                    </CardContent>
                </Card>
            )}

            {/* Recipients */}
            <Card>
                <CardHeader>
                    <div className="flex items-center justify-between">
                        <CardTitle>المستلمين</CardTitle>
                        <Select value={recipientFilter} onValueChange={setRecipientFilter}>
                            <SelectTrigger className="w-[180px]">
                                <SelectValue placeholder="الحالة" />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="all">جميع الحالات</SelectItem>
                                <SelectItem value="pending">في الانتظار</SelectItem>
                                <SelectItem value="sent">تم الإرسال</SelectItem>
                                <SelectItem value="delivered">تم التسليم</SelectItem>
                                <SelectItem value="skipped">تم التخطي</SelectItem>
                                <SelectItem value="failed">فشل</SelectItem>
                            </SelectContent>
                        </Select>
                    </div>
                </CardHeader>
                <CardContent>
                    {recipients.length === 0 ? (
                        <p className="text-center py-8 text-muted-foreground">
                            لا توجد نتائج
                        </p>
                    ) : (
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>المستلم</TableHead>
                                    <TableHead>الحالة</TableHead>
                                    <TableHead>القنوات</TableHead>
                                    <TableHead>الوقت</TableHead>
                                    <TableHead>الخطأ</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {recipients.map((recipient) => {
                                    const recipientStatus = RECIPIENT_STATUS_CONFIG[recipient.status]
                                    return (
                                        <TableRow key={recipient.id}>
                                            <TableCell>
                                                <div>
                                                    {recipient.display_name && (
                                                        <p className="font-medium">{recipient.display_name}</p>
                                                    )}
                                                    <p className="text-sm text-muted-foreground" dir="ltr">
                                                        {recipient.phone_number || recipient.email}
                                                    </p>
                                                </div>
                                            </TableCell>
                                            <TableCell>
                                                <Badge variant={recipientStatus?.variant || "secondary"}>
                                                    {recipientStatus?.label || recipient.status}
                                                </Badge>
                                            </TableCell>
                                            <TableCell>
                                                <div className="flex flex-wrap gap-1">
                                                    {Object.entries(recipient.channel_status || {}).map(([channel, status]) => (
                                                        <Badge
                                                            key={channel}
                                                            variant={
                                                                status === "sent" || status === "delivered" ? "default"
                                                                : status === "skipped" ? "outline"
                                                                : "destructive"
                                                            }
                                                            className={`text-xs ${
                                                                status === "skipped" ? "border-amber-300 text-amber-700 bg-amber-50" : ""
                                                            }`}
                                                        >
                                                            {CHANNEL_LABELS[channel] || channel}
                                                        </Badge>
                                                    ))}
                                                </div>
                                            </TableCell>
                                            <TableCell>
                                                {recipient.sent_at && (
                                                    <span className="text-sm">
                                                        {formatDistanceToNow(new Date(recipient.sent_at), {
                                                            addSuffix: true,
                                                            locale: ar,
                                                        })}
                                                    </span>
                                                )}
                                            </TableCell>
                                            <TableCell>
                                                {recipient.error_message && (() => {
                                                    const parsed = parseRecipientError(recipient.error_message)
                                                    if (!parsed) return null
                                                    return (
                                                        <div className="max-w-xs space-y-1">
                                                            <div className="flex items-start gap-1.5">
                                                                {parsed.icon === 'window' && <AlertTriangle className="h-3.5 w-3.5 text-amber-500 shrink-0 mt-0.5" />}
                                                                {parsed.icon === 'platform' && <Info className="h-3.5 w-3.5 text-blue-500 shrink-0 mt-0.5" />}
                                                                {parsed.icon === 'error' && <AlertCircle className="h-3.5 w-3.5 text-red-500 shrink-0 mt-0.5" />}
                                                                <span className="text-xs font-medium">{parsed.cause}</span>
                                                            </div>
                                                            <p className="text-[10px] text-muted-foreground flex items-center gap-1">
                                                                💡 {parsed.fix}
                                                            </p>
                                                        </div>
                                                    )
                                                })()}
                                            </TableCell>
                                        </TableRow>
                                    )
                                })}
                            </TableBody>
                        </Table>
                    )}
                </CardContent>
            </Card>

            {/* Confirmation Dialog */}
            <AlertDialog open={confirmDialog.open} onOpenChange={(open) => !open && setConfirmDialog({ open: false, type: null })}>
                <AlertDialogContent dir="rtl">
                    <AlertDialogHeader>
                        <AlertDialogTitle>
                            {confirmDialog.type === "start" && "بدء إرسال الحملة؟"}
                            {confirmDialog.type === "cancel" && "إلغاء الحملة؟"}
                        </AlertDialogTitle>
                        <AlertDialogDescription>
                            {confirmDialog.type === "start" && (
                                <>سيتم بدء إرسال الحملة <strong>&quot;{broadcast.name}&quot;</strong> فوراً إلى جميع المستلمين. لا يمكن التراجع عن الرسائل المرسلة.</>
                            )}
                            {confirmDialog.type === "cancel" && (
                                <>سيتم إلغاء الحملة <strong>&quot;{broadcast.name}&quot;</strong> وتخطي جميع المستلمين المتبقين. الرسائل المرسلة سابقاً لن تتأثر.</>
                            )}
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter className="flex-row-reverse gap-2">
                        <AlertDialogCancel>تراجع</AlertDialogCancel>
                        <AlertDialogAction
                            onClick={handleConfirmAction}
                            className={confirmDialog.type === "start" ? "" : "bg-destructive text-destructive-foreground hover:bg-destructive/90"}
                        >
                            {confirmDialog.type === "start" && "بدء الإرسال"}
                            {confirmDialog.type === "cancel" && "إلغاء الحملة"}
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </div>
    )
}
