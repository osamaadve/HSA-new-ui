"use client"

import { useState, useEffect, useCallback } from "react"
import { createSupabaseClient } from "@/lib/supabase"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Skeleton } from "@/components/ui/skeleton"
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select"
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/table-primitives"
import {
    BarChart3,
    ArrowRight,
    Send,
    CheckCircle,
    XCircle,
    Eye,
    Users,
    TrendingUp,
    TrendingDown,
    Megaphone,
    Mail,
    MessageSquare,
} from "lucide-react"
import { useToast } from "@/components/ui/use-toast"
import { useRouter } from "next/navigation"

// =====================================================
// TYPES
// =====================================================

interface AnalyticsData {
    period_days: number
    overview: {
        total_broadcasts: number
        completed_broadcasts: number
        active_broadcasts: number
        total_recipients: number
        total_sent: number
        total_delivered: number
        total_read: number
        total_failed: number
        delivery_rate: number
        read_rate: number
        failure_rate: number
    }
    channels: Array<{
        channel: string
        broadcast_count: number
        sent: number
        delivered: number
        failed: number
    }>
    daily_volume: Array<{
        date: string
        broadcasts: number
        messages_sent: number
        messages_failed: number
    }>
    top_broadcasts: Array<{
        id: string
        name: string
        channels: string[]
        total_recipients: number
        sent_count: number
        delivered_count: number
        read_count: number
        failed_count: number
        delivery_rate: number
        completed_at: string
    }>
}

const CHANNEL_LABELS: Record<string, { label: string; icon: React.ReactNode; color: string }> = {
    whatsapp: { label: "واتساب", icon: <MessageSquare className="h-4 w-4" />, color: "bg-green-500" },
    messenger: { label: "ماسنجر", icon: <MessageSquare className="h-4 w-4" />, color: "bg-blue-500" },
    instagram: { label: "انستجرام", icon: <MessageSquare className="h-4 w-4" />, color: "bg-pink-500" },
    telegram: { label: "تليجرام", icon: <Send className="h-4 w-4" />, color: "bg-sky-500" },
    email: { label: "بريد إلكتروني", icon: <Mail className="h-4 w-4" />, color: "bg-gray-500" },
}

// =====================================================
// MAIN COMPONENT
// =====================================================

export default function BroadcastAnalyticsPage() {
    const [analytics, setAnalytics] = useState<AnalyticsData | null>(null)
    const [loading, setLoading] = useState(true)
    const [tenantId, setTenantId] = useState<string | null>(null)
    const [periodDays, setPeriodDays] = useState("30")

    const { toast } = useToast()
    const router = useRouter()
    const supabase = createSupabaseClient()

    // =====================================================
    // FETCH DATA
    // =====================================================

    const fetchAnalytics = useCallback(async () => {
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

            const response = await fetch(
                `/api/broadcasts/analytics?tenantId=${userData.tenant_id}&days=${periodDays}`
            )

            if (!response.ok) throw new Error("Failed to fetch analytics")

            const data = await response.json()
            setAnalytics(data)

        } catch (err) {
            console.error("Error fetching analytics:", err)
            toast({
                variant: "destructive",
                title: "خطأ",
                description: "فشل في تحميل التحليلات",
            })
        } finally {
            setLoading(false)
        }
    }, [supabase, periodDays, toast])

    useEffect(() => {
        setLoading(true)
        fetchAnalytics()
    }, [fetchAnalytics])

    // =====================================================
    // RENDER
    // =====================================================

    if (loading) {
        return (
            <div className="container mx-auto py-6 space-y-6">
                <Skeleton className="h-10 w-64" />
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                    {[1, 2, 3, 4].map(i => <Skeleton key={i} className="h-32" />)}
                </div>
                <Skeleton className="h-[400px]" />
            </div>
        )
    }

    if (!analytics) {
        return (
            <div className="container mx-auto py-6 text-center">
                <p className="text-muted-foreground">لا توجد بيانات</p>
            </div>
        )
    }

    const { overview, channels, daily_volume, top_broadcasts } = analytics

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
                            <BarChart3 className="h-6 w-6 text-primary" />
                            تحليلات الحملات
                        </h1>
                        <p className="text-muted-foreground">
                            إحصائيات وأداء الحملات الجماعية
                        </p>
                    </div>
                </div>

                <Select value={periodDays} onValueChange={setPeriodDays}>
                    <SelectTrigger className="w-[150px]">
                        <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                        <SelectItem value="7">آخر 7 أيام</SelectItem>
                        <SelectItem value="30">آخر 30 يوم</SelectItem>
                        <SelectItem value="90">آخر 90 يوم</SelectItem>
                        <SelectItem value="365">آخر سنة</SelectItem>
                    </SelectContent>
                </Select>
            </div>

            {/* Overview Stats */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <Card>
                    <CardContent className="pt-6">
                        <div className="flex items-center gap-3">
                            <div className="p-2 rounded-lg bg-primary/10">
                                <Megaphone className="h-5 w-5 text-primary" />
                            </div>
                            <div>
                                <p className="text-2xl font-bold">{overview.total_broadcasts}</p>
                                <p className="text-sm text-muted-foreground">إجمالي الحملات</p>
                            </div>
                        </div>
                    </CardContent>
                </Card>

                <Card>
                    <CardContent className="pt-6">
                        <div className="flex items-center gap-3">
                            <div className="p-2 rounded-lg bg-blue-500/10">
                                <Send className="h-5 w-5 text-blue-500" />
                            </div>
                            <div>
                                <p className="text-2xl font-bold">{overview.total_sent.toLocaleString()}</p>
                                <p className="text-sm text-muted-foreground">رسائل مرسلة</p>
                            </div>
                        </div>
                    </CardContent>
                </Card>

                <Card>
                    <CardContent className="pt-6">
                        <div className="flex items-center gap-3">
                            <div className="p-2 rounded-lg bg-green-500/10">
                                <CheckCircle className="h-5 w-5 text-green-500" />
                            </div>
                            <div>
                                <p className="text-2xl font-bold">{overview.delivery_rate}%</p>
                                <p className="text-sm text-muted-foreground">معدل التسليم</p>
                            </div>
                        </div>
                    </CardContent>
                </Card>

                <Card>
                    <CardContent className="pt-6">
                        <div className="flex items-center gap-3">
                            <div className="p-2 rounded-lg bg-red-500/10">
                                <XCircle className="h-5 w-5 text-red-500" />
                            </div>
                            <div>
                                <p className="text-2xl font-bold">{overview.failure_rate}%</p>
                                <p className="text-sm text-muted-foreground">معدل الفشل</p>
                            </div>
                        </div>
                    </CardContent>
                </Card>
            </div>

            {/* Detailed Stats */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <Card>
                    <CardContent className="pt-6">
                        <div className="text-center">
                            <Users className="h-8 w-8 mx-auto mb-2 text-muted-foreground" />
                            <p className="text-3xl font-bold">{overview.total_recipients.toLocaleString()}</p>
                            <p className="text-sm text-muted-foreground">إجمالي المستلمين</p>
                        </div>
                    </CardContent>
                </Card>

                <Card>
                    <CardContent className="pt-6">
                        <div className="text-center">
                            <CheckCircle className="h-8 w-8 mx-auto mb-2 text-green-500" />
                            <p className="text-3xl font-bold">{overview.total_delivered.toLocaleString()}</p>
                            <p className="text-sm text-muted-foreground">تم التسليم</p>
                        </div>
                    </CardContent>
                </Card>

                <Card>
                    <CardContent className="pt-6">
                        <div className="text-center">
                            <Eye className="h-8 w-8 mx-auto mb-2 text-blue-500" />
                            <p className="text-3xl font-bold">{overview.total_read.toLocaleString()}</p>
                            <p className="text-sm text-muted-foreground">تمت القراءة ({overview.read_rate}%)</p>
                        </div>
                    </CardContent>
                </Card>
            </div>

            {/* Channel Performance */}
            <Card>
                <CardHeader>
                    <CardTitle>أداء القنوات</CardTitle>
                    <CardDescription>
                        توزيع الرسائل حسب القناة
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    {channels.length === 0 ? (
                        <p className="text-center py-8 text-muted-foreground">لا توجد بيانات</p>
                    ) : (
                        <div className="space-y-4">
                            {channels.map((channel) => {
                                const config = CHANNEL_LABELS[channel.channel] || {
                                    label: channel.channel,
                                    icon: <MessageSquare className="h-4 w-4" />,
                                    color: "bg-gray-500"
                                }
                                const total = channel.sent + channel.failed
                                const successRate = total > 0 ? Math.round((channel.delivered / total) * 100) : 0

                                return (
                                    <div key={channel.channel} className="flex items-center gap-4">
                                        <div className={`p-2 rounded-lg ${config.color}/10`}>
                                            {config.icon}
                                        </div>
                                        <div className="flex-1">
                                            <div className="flex items-center justify-between mb-1">
                                                <span className="font-medium">{config.label}</span>
                                                <span className="text-sm text-muted-foreground">
                                                    {channel.sent.toLocaleString()} رسالة
                                                </span>
                                            </div>
                                            <div className="h-2 bg-muted rounded-full overflow-hidden">
                                                <div
                                                    className={`h-full ${config.color} transition-all`}
                                                    style={{ width: `${successRate}%` }}
                                                />
                                            </div>
                                        </div>
                                        <div className="text-left w-16">
                                            <span className="font-medium">{successRate}%</span>
                                        </div>
                                    </div>
                                )
                            })}
                        </div>
                    )}
                </CardContent>
            </Card>

            {/* Daily Volume Chart (Simple Table View) */}
            <Card>
                <CardHeader>
                    <CardTitle>حجم الإرسال اليومي</CardTitle>
                    <CardDescription>
                        عدد الرسائل المرسلة يومياً
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    {daily_volume.length === 0 ? (
                        <p className="text-center py-8 text-muted-foreground">لا توجد بيانات</p>
                    ) : (
                        <div className="space-y-2">
                            {daily_volume.slice(0, 7).map((day) => {
                                const maxSent = Math.max(...daily_volume.map(d => d.messages_sent))
                                const percentage = maxSent > 0 ? (day.messages_sent / maxSent) * 100 : 0

                                return (
                                    <div key={day.date} className="flex items-center gap-4">
                                        <div className="w-24 text-sm text-muted-foreground">
                                            {new Date(day.date).toLocaleDateString("ar-SA", {
                                                month: "short",
                                                day: "numeric"
                                            })}
                                        </div>
                                        <div className="flex-1">
                                            <div className="h-6 bg-muted rounded overflow-hidden">
                                                <div
                                                    className="h-full bg-primary transition-all flex items-center justify-end px-2"
                                                    style={{ width: `${Math.max(percentage, 5)}%` }}
                                                >
                                                    {percentage > 20 && (
                                                        <span className="text-xs text-primary-foreground">
                                                            {day.messages_sent.toLocaleString()}
                                                        </span>
                                                    )}
                                                </div>
                                            </div>
                                        </div>
                                        {percentage <= 20 && (
                                            <div className="w-20 text-sm text-left">
                                                {day.messages_sent.toLocaleString()}
                                            </div>
                                        )}
                                    </div>
                                )
                            })}
                        </div>
                    )}
                </CardContent>
            </Card>

            {/* Top Broadcasts */}
            <Card>
                <CardHeader>
                    <CardTitle>أفضل الحملات أداءً</CardTitle>
                    <CardDescription>
                        الحملات الأكثر نجاحاً في الفترة المحددة
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    {top_broadcasts.length === 0 ? (
                        <p className="text-center py-8 text-muted-foreground">لا توجد حملات مكتملة</p>
                    ) : (
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>الحملة</TableHead>
                                    <TableHead>القنوات</TableHead>
                                    <TableHead>المستلمين</TableHead>
                                    <TableHead>التسليم</TableHead>
                                    <TableHead>معدل النجاح</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {top_broadcasts.map((broadcast) => (
                                    <TableRow
                                        key={broadcast.id}
                                        className="cursor-pointer hover:bg-muted/50"
                                        onClick={() => router.push(`/manager-broadcasts/${broadcast.id}`)}
                                    >
                                        <TableCell>
                                            <p className="font-medium">{broadcast.name}</p>
                                        </TableCell>
                                        <TableCell>
                                            <div className="flex gap-1">
                                                {broadcast.channels.map((ch) => (
                                                    <Badge key={ch} variant="outline" className="text-xs">
                                                        {CHANNEL_LABELS[ch]?.label || ch}
                                                    </Badge>
                                                ))}
                                            </div>
                                        </TableCell>
                                        <TableCell>
                                            {broadcast.total_recipients.toLocaleString()}
                                        </TableCell>
                                        <TableCell>
                                            <div className="flex items-center gap-2">
                                                <CheckCircle className="h-4 w-4 text-green-500" />
                                                {broadcast.delivered_count.toLocaleString()}
                                            </div>
                                        </TableCell>
                                        <TableCell>
                                            <div className="flex items-center gap-2">
                                                {broadcast.delivery_rate >= 90 ? (
                                                    <TrendingUp className="h-4 w-4 text-green-500" />
                                                ) : broadcast.delivery_rate >= 70 ? (
                                                    <TrendingUp className="h-4 w-4 text-yellow-500" />
                                                ) : (
                                                    <TrendingDown className="h-4 w-4 text-red-500" />
                                                )}
                                                <span className="font-medium">{broadcast.delivery_rate}%</span>
                                            </div>
                                        </TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    )}
                </CardContent>
            </Card>
        </div>
    )
}
