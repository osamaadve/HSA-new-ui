"use client"

import { useState, useEffect, useCallback } from "react"
import { createSupabaseClient } from "@/lib/supabase"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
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
    MessageSquare,
} from "lucide-react"
import { useToast } from "@/components/ui/use-toast"
import { useRouter, useParams } from "next/navigation"
import { formatDistanceToNow } from "date-fns"
import { ar } from "date-fns/locale"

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
    skipped: { label: "تم التخطي", variant: "secondary" },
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
    const [tenantId, setTenantId] = useState<string | null>(null)
    const [actionLoading, setActionLoading] = useState(false)
    const [recipientFilter, setRecipientFilter] = useState("all")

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

            // Fetch broadcast stats
            const broadcastResponse = await fetch(
                `/api/broadcasts/${broadcastId}?tenantId=${userData.tenant_id}`
            )
            if (broadcastResponse.ok) {
                const data = await broadcastResponse.json()
                setBroadcast(data.broadcast)
            }

            // Fetch recipients
            const recipientsResponse = await fetch(
                `/api/broadcasts/${broadcastId}/recipients?tenantId=${userData.tenant_id}${recipientFilter !== "all" ? `&status=${recipientFilter}` : ""}&limit=100`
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
    }, [supabase, broadcastId, recipientFilter, toast])

    useEffect(() => {
        fetchData()
    }, [fetchData])

    // Auto-refresh for active broadcasts
    useEffect(() => {
        if (broadcast?.status === "sending") {
            const interval = setInterval(fetchData, 5000)
            return () => clearInterval(interval)
        }
    }, [broadcast?.status, fetchData])

    // =====================================================
    // ACTIONS
    // =====================================================

    const handleStart = async () => {
        if (!tenantId) return
        setActionLoading(true)

        try {
            const response = await fetch(`/api/broadcasts/${broadcastId}/start`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ tenant_id: tenantId }),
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

    const handlePause = async () => {
        if (!tenantId) return
        setActionLoading(true)

        try {
            const response = await fetch(`/api/broadcasts/${broadcastId}/pause`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ tenant_id: tenantId }),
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
        if (!tenantId) return
        setActionLoading(true)

        try {
            const response = await fetch(`/api/broadcasts/${broadcastId}/cancel`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ tenant_id: tenantId }),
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
                        <Button onClick={handleStart} disabled={actionLoading}>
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
                        <Button variant="destructive" onClick={handleCancel} disabled={actionLoading}>
                            <XCircle className="h-4 w-4 ml-2" />
                            إلغاء
                        </Button>
                    )}
                </div>
            </div>

            {/* Stats Cards */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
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
                                                            variant={status === "sent" || status === "delivered" ? "default" : "destructive"}
                                                            className="text-xs"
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
                                                {recipient.error_message && (
                                                    <span className="text-sm text-destructive">
                                                        {recipient.error_message}
                                                    </span>
                                                )}
                                            </TableCell>
                                        </TableRow>
                                    )
                                })}
                            </TableBody>
                        </Table>
                    )}
                </CardContent>
            </Card>
        </div>
    )
}
