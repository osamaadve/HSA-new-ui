"use client"

import { useState, useEffect, useCallback } from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Skeleton } from "@/components/ui/skeleton"
import { Input } from "@/components/ui/input"
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/table-primitives"
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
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
    Plus,
    Search,
    MoreHorizontal,
    Play,
    Pause,
    XCircle,
    Eye,
    Trash2,
    Clock,
    CheckCircle,
    AlertCircle,
    Loader2,
    Wifi,
} from "lucide-react"
import { useToast } from "@/components/ui/use-toast"
import { useRouter } from "next/navigation"
import { formatDistanceToNow } from "date-fns"
import { ar } from "date-fns/locale"
import { useBroadcastListRealtime } from "@/lib/hooks/use-broadcast-realtime"

// =====================================================
// TYPES
// =====================================================

interface Broadcast {
    id: string
    name: string
    description: string | null
    status: "draft" | "scheduled" | "sending" | "paused" | "completed" | "cancelled" | "failed"
    channels: string[]
    audience_type: string
    total_recipients: number
    sent_count: number
    failed_count: number
    schedule_type: string
    scheduled_at: string | null
    started_at: string | null
    completed_at: string | null
    created_at: string
}

const STATUS_CONFIG: Record<string, { label: string; variant: "default" | "secondary" | "destructive" | "outline"; icon: React.ReactNode }> = {
    draft: { label: "مسودة", variant: "secondary", icon: <Clock className="h-3 w-3" /> },
    scheduled: { label: "مجدول", variant: "outline", icon: <Clock className="h-3 w-3" /> },
    sending: { label: "جاري الإرسال", variant: "default", icon: <Loader2 className="h-3 w-3 animate-spin" /> },
    paused: { label: "متوقف", variant: "outline", icon: <Pause className="h-3 w-3" /> },
    completed: { label: "مكتمل", variant: "default", icon: <CheckCircle className="h-3 w-3" /> },
    cancelled: { label: "ملغي", variant: "secondary", icon: <XCircle className="h-3 w-3" /> },
    failed: { label: "فشل", variant: "destructive", icon: <AlertCircle className="h-3 w-3" /> },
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

export default function BroadcastsPage() {
    const [broadcasts, setBroadcasts] = useState<Broadcast[]>([])
    const [loading, setLoading] = useState(true)
    const [statusFilter, setStatusFilter] = useState<string>("all")
    const [searchQuery, setSearchQuery] = useState("")
    const [actionLoading, setActionLoading] = useState<string | null>(null)

    // Confirmation dialog state
    const [confirmDialog, setConfirmDialog] = useState<{
        open: boolean
        type: "start" | "cancel" | "delete" | null
        broadcastId: string | null
        broadcastName: string | null
    }>({ open: false, type: null, broadcastId: null, broadcastName: null })

    const { toast } = useToast()
    const router = useRouter()

    // =====================================================
    // FETCH BROADCASTS
    // =====================================================

    const fetchBroadcasts = useCallback(async () => {
        try {
            const response = await fetch(
                `/api/broadcasts?${statusFilter !== "all" ? `status=${statusFilter}&` : ""}limit=50`
            )

            if (!response.ok) throw new Error("Failed to fetch broadcasts")

            const data = await response.json()
            setBroadcasts(data.broadcasts || [])

        } catch (err) {
            console.error("Error fetching broadcasts:", err)
            toast({
                variant: "destructive",
                title: "خطأ",
                description: "فشل في تحميل الحملات",
            })
        } finally {
            setLoading(false)
        }
    }, [statusFilter, toast])

    useEffect(() => {
        fetchBroadcasts()
    }, [fetchBroadcasts])

    // =====================================================
    // ACTIONS
    // =====================================================

    const handleStart = async (broadcastId: string) => {
        setActionLoading(broadcastId)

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

            fetchBroadcasts()

        } catch (err) {
            toast({
                variant: "destructive",
                title: "خطأ",
                description: err instanceof Error ? err.message : "فشل في بدء الحملة",
            })
        } finally {
            setActionLoading(null)
        }
    }

    const confirmAndStart = (broadcastId: string, broadcastName: string) => {
        setConfirmDialog({ open: true, type: "start", broadcastId, broadcastName })
    }

    const handlePause = async (broadcastId: string) => {
        setActionLoading(broadcastId)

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

            toast({
                title: "تم الإيقاف",
                description: "تم إيقاف الحملة مؤقتاً",
            })

            fetchBroadcasts()

        } catch (err) {
            toast({
                variant: "destructive",
                title: "خطأ",
                description: err instanceof Error ? err.message : "فشل في إيقاف الحملة",
            })
        } finally {
            setActionLoading(null)
        }
    }

    const handleCancel = async (broadcastId: string) => {
        setActionLoading(broadcastId)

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

            toast({
                title: "تم الإلغاء",
                description: "تم إلغاء الحملة",
            })

            fetchBroadcasts()

        } catch (err) {
            toast({
                variant: "destructive",
                title: "خطأ",
                description: err instanceof Error ? err.message : "فشل في إلغاء الحملة",
            })
        } finally {
            setActionLoading(null)
        }
    }

    const confirmAndCancel = (broadcastId: string, broadcastName: string) => {
        setConfirmDialog({ open: true, type: "cancel", broadcastId, broadcastName })
    }

    const confirmAndDelete = (broadcastId: string, broadcastName: string) => {
        setConfirmDialog({ open: true, type: "delete", broadcastId, broadcastName })
    }

    const handleConfirmAction = () => {
        const { type, broadcastId: bId } = confirmDialog
        setConfirmDialog({ open: false, type: null, broadcastId: null, broadcastName: null })
        if (!bId) return
        if (type === "start") handleStart(bId)
        else if (type === "cancel") handleCancel(bId)
        else if (type === "delete") handleDelete(bId)
    }

    const handleDelete = async (broadcastId: string) => {
        setActionLoading(broadcastId)

        try {
            const response = await fetch(`/api/broadcasts/${broadcastId}`, {
                method: "DELETE",
            })

            if (!response.ok) {
                const data = await response.json()
                throw new Error(data.error)
            }

            toast({
                title: "تم الحذف",
                description: "تم حذف الحملة",
            })

            fetchBroadcasts()

        } catch (err) {
            toast({
                variant: "destructive",
                title: "خطأ",
                description: err instanceof Error ? err.message : "فشل في حذف الحملة",
            })
        } finally {
            setActionLoading(null)
        }
    }

    // =====================================================
    // FILTER
    // =====================================================

    // Realtime subscription for live status/progress updates
    const { isConnected: realtimeConnected } = useBroadcastListRealtime(fetchBroadcasts)

    const filteredBroadcasts = broadcasts.filter(b =>
        b.name.toLowerCase().includes(searchQuery.toLowerCase())
    )

    // =====================================================
    // RENDER
    // =====================================================

    if (loading) {
        return (
            <div className="container mx-auto py-6 space-y-6">
                <Skeleton className="h-10 w-64" />
                <Skeleton className="h-[500px] w-full" />
            </div>
        )
    }

    return (
        <div className="container mx-auto py-6 space-y-6">
            {/* Header */}
            <div className="flex items-center justify-between">
                <div>
                    <h1 className="text-2xl font-bold flex items-center gap-2">
                        <Megaphone className="h-6 w-6 text-primary" />
                        الحملات الجماعية
                    </h1>
                    <p className="text-muted-foreground">
                        إرسال رسائل جماعية عبر قنوات متعددة
                    </p>
                </div>

                <Button onClick={() => router.push("/manager-broadcasts/new")}>
                    <Plus className="h-4 w-4 ml-2" />
                    حملة جديدة
                </Button>
            </div>

            {/* Filters */}
            <Card>
                <CardContent className="pt-6">
                    <div className="flex flex-col sm:flex-row gap-4">
                        <div className="relative flex-1">
                            <Search className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                            <Input
                                placeholder="بحث في الحملات..."
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                className="pr-10"
                            />
                        </div>

                        <Select value={statusFilter} onValueChange={setStatusFilter}>
                            <SelectTrigger className="w-[180px]">
                                <SelectValue placeholder="الحالة" />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="all">جميع الحالات</SelectItem>
                                <SelectItem value="draft">مسودة</SelectItem>
                                <SelectItem value="scheduled">مجدول</SelectItem>
                                <SelectItem value="sending">جاري الإرسال</SelectItem>
                                <SelectItem value="paused">متوقف</SelectItem>
                                <SelectItem value="completed">مكتمل</SelectItem>
                                <SelectItem value="cancelled">ملغي</SelectItem>
                            </SelectContent>
                        </Select>
                    </div>
                </CardContent>
            </Card>

            {/* Broadcasts Table */}
            <Card>
                <CardHeader>
                    <CardTitle>الحملات ({filteredBroadcasts.length})</CardTitle>
                </CardHeader>
                <CardContent>
                    {filteredBroadcasts.length === 0 ? (
                        <div className="text-center py-12 text-muted-foreground">
                            <Megaphone className="h-12 w-12 mx-auto mb-4 opacity-50" />
                            <p>لا توجد حملات</p>
                            <Button
                                variant="link"
                                onClick={() => router.push("/manager-broadcasts/new")}
                            >
                                إنشاء حملة جديدة
                            </Button>
                        </div>
                    ) : (
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>الاسم</TableHead>
                                    <TableHead>الحالة</TableHead>
                                    <TableHead>القنوات</TableHead>
                                    <TableHead>المستلمين</TableHead>
                                    <TableHead>التقدم</TableHead>
                                    <TableHead>التاريخ</TableHead>
                                    <TableHead className="w-[50px]"></TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {filteredBroadcasts.map((broadcast) => {
                                    const statusConfig = STATUS_CONFIG[broadcast.status]
                                    const progress = broadcast.total_recipients > 0
                                        ? Math.round((broadcast.sent_count / broadcast.total_recipients) * 100)
                                        : 0

                                    return (
                                        <TableRow key={broadcast.id}>
                                            <TableCell>
                                                <div>
                                                    <p className="font-medium">{broadcast.name}</p>
                                                    {broadcast.description && (
                                                        <p className="text-sm text-muted-foreground line-clamp-1">
                                                            {broadcast.description}
                                                        </p>
                                                    )}
                                                </div>
                                            </TableCell>
                                            <TableCell>
                                                <Badge variant={statusConfig.variant} className="gap-1">
                                                    {statusConfig.icon}
                                                    {statusConfig.label}
                                                </Badge>
                                            </TableCell>
                                            <TableCell>
                                                <div className="flex flex-wrap gap-1">
                                                    {broadcast.channels.map((channel) => (
                                                        <Badge key={channel} variant="outline" className="text-xs">
                                                            {CHANNEL_LABELS[channel] || channel}
                                                        </Badge>
                                                    ))}
                                                </div>
                                            </TableCell>
                                            <TableCell>
                                                {broadcast.total_recipients.toLocaleString()}
                                            </TableCell>
                                            <TableCell>
                                                <div className="flex items-center gap-2">
                                                    <div className="w-24 h-2 bg-muted rounded-full overflow-hidden">
                                                        <div
                                                            className="h-full bg-primary transition-all"
                                                            style={{ width: `${progress}%` }}
                                                        />
                                                    </div>
                                                    <span className="text-sm text-muted-foreground">
                                                        {progress}%
                                                    </span>
                                                </div>
                                                {broadcast.failed_count > 0 && (
                                                    <p className="text-xs text-destructive mt-1">
                                                        {broadcast.failed_count} فشل
                                                    </p>
                                                )}
                                            </TableCell>
                                            <TableCell>
                                                <p className="text-sm">
                                                    {formatDistanceToNow(new Date(broadcast.created_at), {
                                                        addSuffix: true,
                                                        locale: ar,
                                                    })}
                                                </p>
                                            </TableCell>
                                            <TableCell>
                                                <DropdownMenu>
                                                    <DropdownMenuTrigger asChild>
                                                        <Button
                                                            variant="ghost"
                                                            size="icon"
                                                            disabled={actionLoading === broadcast.id}
                                                        >
                                                            {actionLoading === broadcast.id ? (
                                                                <Loader2 className="h-4 w-4 animate-spin" />
                                                            ) : (
                                                                <MoreHorizontal className="h-4 w-4" />
                                                            )}
                                                        </Button>
                                                    </DropdownMenuTrigger>
                                                    <DropdownMenuContent align="end">
                                                        <DropdownMenuItem
                                                            onClick={() => router.push(`/manager-broadcasts/${broadcast.id}`)}
                                                        >
                                                            <Eye className="h-4 w-4 ml-2" />
                                                            عرض التفاصيل
                                                        </DropdownMenuItem>

                                                        {(broadcast.status === "draft" || broadcast.status === "scheduled" || broadcast.status === "paused") && (
                                                            <DropdownMenuItem onClick={() => confirmAndStart(broadcast.id, broadcast.name)}>
                                                                <Play className="h-4 w-4 ml-2" />
                                                                بدء الإرسال
                                                            </DropdownMenuItem>
                                                        )}

                                                        {broadcast.status === "sending" && (
                                                            <DropdownMenuItem onClick={() => handlePause(broadcast.id)}>
                                                                <Pause className="h-4 w-4 ml-2" />
                                                                إيقاف مؤقت
                                                            </DropdownMenuItem>
                                                        )}

                                                        {["draft", "scheduled", "sending", "paused"].includes(broadcast.status) && (
                                                            <DropdownMenuItem
                                                                onClick={() => confirmAndCancel(broadcast.id, broadcast.name)}
                                                                className="text-destructive"
                                                            >
                                                                <XCircle className="h-4 w-4 ml-2" />
                                                                إلغاء
                                                            </DropdownMenuItem>
                                                        )}

                                                        {broadcast.status === "draft" && (
                                                            <DropdownMenuItem
                                                                onClick={() => confirmAndDelete(broadcast.id, broadcast.name)}
                                                                className="text-destructive"
                                                            >
                                                                <Trash2 className="h-4 w-4 ml-2" />
                                                                حذف
                                                            </DropdownMenuItem>
                                                        )}
                                                    </DropdownMenuContent>
                                                </DropdownMenu>
                                            </TableCell>
                                        </TableRow>
                                    )
                                })}
                            </TableBody>
                        </Table>
                    )}
                </CardContent>
            </Card>

            {/* Realtime connection indicator */}
            {realtimeConnected && (
                <div className="fixed bottom-4 left-4 flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10px] shadow-sm">
                    <Wifi className="h-3 w-3" />
                    مباشر
                </div>
            )}

            {/* Confirmation Dialog */}
            <AlertDialog open={confirmDialog.open} onOpenChange={(open) => !open && setConfirmDialog({ open: false, type: null, broadcastId: null, broadcastName: null })}>
                <AlertDialogContent dir="rtl">
                    <AlertDialogHeader>
                        <AlertDialogTitle>
                            {confirmDialog.type === "start" && "بدء إرسال الحملة؟"}
                            {confirmDialog.type === "cancel" && "إلغاء الحملة؟"}
                            {confirmDialog.type === "delete" && "حذف الحملة؟"}
                        </AlertDialogTitle>
                        <AlertDialogDescription>
                            {confirmDialog.type === "start" && (
                                <>سيتم بدء إرسال الحملة <strong>&quot;{confirmDialog.broadcastName}&quot;</strong> فوراً إلى جميع المستلمين في القائمة. لا يمكن التراجع عن الرسائل المرسلة.</>
                            )}
                            {confirmDialog.type === "cancel" && (
                                <>سيتم إلغاء الحملة <strong>&quot;{confirmDialog.broadcastName}&quot;</strong> وتخطي جميع المستلمين المتبقين. الرسائل المرسلة سابقاً لن تتأثر.</>
                            )}
                            {confirmDialog.type === "delete" && (
                                <>سيتم حذف الحملة <strong>&quot;{confirmDialog.broadcastName}&quot;</strong> نهائياً. هذا الإجراء لا يمكن التراجع عنه.</>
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
                            {confirmDialog.type === "delete" && "حذف نهائياً"}
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </div>
    )
}
