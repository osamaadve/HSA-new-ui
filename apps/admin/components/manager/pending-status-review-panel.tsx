"use client"

import { useState, useEffect } from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Textarea } from "@/components/ui/textarea"
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog"
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select"
import { useToast } from "@/components/ui/use-toast"
import {
    Clock,
    XCircle,
    UserPlus,
    RefreshCw,
    AlertCircle,
    User,
    MessageSquare,
    Ticket
} from "lucide-react"
import { formatDistanceToNow } from "date-fns"
import { ar } from "date-fns/locale"

interface PendingNotification {
    id: string
    ticket_id: string
    ticket_number: string
    ticket_subject: string
    agent_id: string
    agent_name: string
    reason: string
    team_name: string
    created_at: string
}

interface TeamAgent {
    id: string
    full_name: string
    team_id: string
}

interface PendingStatusReviewPanelProps {
    teamAgents?: TeamAgent[]
    onActionComplete?: () => void
}

export function PendingStatusReviewPanel({
    teamAgents = [],
    onActionComplete
}: PendingStatusReviewPanelProps) {
    const { toast } = useToast()
    const [notifications, setNotifications] = useState<PendingNotification[]>([])
    const [loading, setLoading] = useState(true)
    const [actionLoading, setActionLoading] = useState<string | null>(null)

    // Dialogs
    const [rejectDialogOpen, setRejectDialogOpen] = useState(false)
    const [reassignDialogOpen, setReassignDialogOpen] = useState(false)
    const [selectedNotification, setSelectedNotification] = useState<PendingNotification | null>(null)
    const [rejectNotes, setRejectNotes] = useState("")
    const [selectedAgentId, setSelectedAgentId] = useState("")
    const [reassignNotes, setReassignNotes] = useState("")

    const fetchNotifications = async () => {
        try {
            setLoading(true)
            const response = await fetch('/api/manager/pending-status-notifications')
            const data = await response.json()

            if (data.success) {
                setNotifications(data.notifications || [])
            }
        } catch (error) {
            console.error('Error fetching pending notifications:', error)
        } finally {
            setLoading(false)
        }
    }

    useEffect(() => {
        fetchNotifications()
    }, [])

    const handleReject = async () => {
        if (!selectedNotification) return

        try {
            setActionLoading(selectedNotification.id)

            const response = await fetch(
                `/api/manager/pending-status-notifications/${selectedNotification.id}/review`,
                {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        action: 'reject',
                        notes: rejectNotes
                    })
                }
            )

            const data = await response.json()

            if (!response.ok) {
                throw new Error(data.error || 'Failed to reject')
            }

            toast({
                title: 'تم رفض التعليق',
                description: 'تم إعادة التذكرة لحالة قيد المعالجة',
            })

            setRejectDialogOpen(false)
            setRejectNotes("")
            setSelectedNotification(null)
            fetchNotifications()
            onActionComplete?.()

        } catch (error: unknown) {
            toast({
                title: 'خطأ',
                description: error instanceof Error ? error.message : "Operation failed",
                variant: 'destructive'
            })
        } finally {
            setActionLoading(null)
        }
    }

    const handleReassign = async () => {
        if (!selectedNotification || !selectedAgentId) return

        try {
            setActionLoading(selectedNotification.id)

            const response = await fetch(
                `/api/manager/pending-status-notifications/${selectedNotification.id}/review`,
                {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        action: 'reassign',
                        notes: reassignNotes,
                        new_assignee_id: selectedAgentId
                    })
                }
            )

            const data = await response.json()

            if (!response.ok) {
                throw new Error(data.error || 'Failed to reassign')
            }

            toast({
                title: 'تم إعادة الإسناد',
                description: 'تم إسناد التذكرة للموظف الجديد',
            })

            setReassignDialogOpen(false)
            setReassignNotes("")
            setSelectedAgentId("")
            setSelectedNotification(null)
            fetchNotifications()
            onActionComplete?.()

        } catch (error: unknown) {
            toast({
                title: 'خطأ',
                description: error instanceof Error ? error.message : "Operation failed",
                variant: 'destructive'
            })
        } finally {
            setActionLoading(null)
        }
    }

    const openRejectDialog = (notification: PendingNotification) => {
        setSelectedNotification(notification)
        setRejectDialogOpen(true)
    }

    const openReassignDialog = (notification: PendingNotification) => {
        setSelectedNotification(notification)
        setReassignDialogOpen(true)
    }

    if (loading) {
        return (
            <Card>
                <CardHeader>
                    <CardTitle className="flex items-center gap-2 text-lg">
                        <Clock className="h-5 w-5 text-warning" />
                        طلبات التعليق
                    </CardTitle>
                </CardHeader>
                <CardContent>
                    <div className="flex items-center justify-center py-8">
                        <RefreshCw className="h-6 w-6 animate-spin text-muted-foreground" />
                    </div>
                </CardContent>
            </Card>
        )
    }

    return (
        <>
            <Card>
                <CardHeader className="pb-3">
                    <div className="flex items-center justify-between">
                        <CardTitle className="flex items-center gap-2 text-lg">
                            <Clock className="h-5 w-5 text-warning" />
                            طلبات التعليق
                            {notifications.length > 0 && (
                                <Badge variant="secondary" className="bg-warning/10 text-warning dark:bg-warning/30 dark:text-warning">
                                    {notifications.length}
                                </Badge>
                            )}
                        </CardTitle>
                        <Button
                            variant="ghost"
                            size="sm"
                            onClick={fetchNotifications}
                            disabled={loading}
                        >
                            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
                        </Button>
                    </div>
                </CardHeader>
                <CardContent>
                    {notifications.length === 0 ? (
                        <div className="text-center py-6 text-muted-foreground">
                            <Clock className="h-10 w-10 mx-auto mb-2 opacity-50" />
                            <p>لا توجد طلبات تعليق معلقة</p>
                        </div>
                    ) : (
                        <div className="space-y-3">
                            {notifications.map((notification) => (
                                <div
                                    key={notification.id}
                                    className="border rounded-lg p-3 space-y-2 bg-warning/10 dark:bg-warning/30 border-warning/30 dark:border-warning"
                                >
                                    {/* Header */}
                                    <div className="flex items-start justify-between">
                                        <div className="flex items-center gap-2">
                                            <Ticket className="h-4 w-4 text-muted-foreground" />
                                            <span className="font-medium">
                                                #{notification.ticket_number}
                                            </span>
                                            <span className="text-sm text-muted-foreground">
                                                {notification.ticket_subject?.substring(0, 30)}
                                                {notification.ticket_subject?.length > 30 ? '...' : ''}
                                            </span>
                                        </div>
                                        <span className="text-xs text-muted-foreground">
                                            {formatDistanceToNow(new Date(notification.created_at), {
                                                addSuffix: true,
                                                locale: ar
                                            })}
                                        </span>
                                    </div>

                                    {/* Agent */}
                                    <div className="flex items-center gap-2 text-sm">
                                        <User className="h-3 w-3 text-muted-foreground" />
                                        <span className="text-muted-foreground">الموظف:</span>
                                        <span>{notification.agent_name}</span>
                                        {notification.team_name && (
                                            <Badge variant="outline" className="text-xs">
                                                {notification.team_name}
                                            </Badge>
                                        )}
                                    </div>

                                    {/* Reason */}
                                    <div className="flex items-start gap-2 text-sm bg-white dark:bg-slate-900 p-2 rounded border">
                                        <MessageSquare className="h-3 w-3 text-muted-foreground mt-0.5" />
                                        <div>
                                            <span className="text-muted-foreground">السبب: </span>
                                            <span>{notification.reason}</span>
                                        </div>
                                    </div>

                                    {/* Actions */}
                                    <div className="flex items-center gap-2 pt-1">
                                        <Button
                                            size="sm"
                                            variant="outline"
                                            className="text-destructive hover:text-destructive hover:bg-destructive/10 dark:hover:bg-destructive/30"
                                            onClick={() => openRejectDialog(notification)}
                                            disabled={actionLoading === notification.id}
                                        >
                                            <XCircle className="h-3 w-3 ml-1" />
                                            رفض
                                        </Button>
                                        <Button
                                            size="sm"
                                            variant="outline"
                                            className="text-primary hover:text-primary hover:bg-primary/10 dark:hover:bg-primary/30"
                                            onClick={() => openReassignDialog(notification)}
                                            disabled={actionLoading === notification.id}
                                        >
                                            <UserPlus className="h-3 w-3 ml-1" />
                                            إعادة إسناد
                                        </Button>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </CardContent>
            </Card>

            {/* Reject Dialog */}
            <Dialog open={rejectDialogOpen} onOpenChange={setRejectDialogOpen}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle className="flex items-center gap-2">
                            <XCircle className="h-5 w-5 text-destructive" />
                            رفض طلب التعليق
                        </DialogTitle>
                        <DialogDescription>
                            سيتم إعادة التذكرة إلى حالة "قيد المعالجة" وإشعار الموظف.
                        </DialogDescription>
                    </DialogHeader>

                    <div className="space-y-4 py-4">
                        <div className="bg-slate-50 dark:bg-slate-900 p-3 rounded-md text-sm">
                            <p><strong>التذكرة:</strong> #{selectedNotification?.ticket_number}</p>
                            <p><strong>الموظف:</strong> {selectedNotification?.agent_name}</p>
                        </div>

                        <div className="space-y-2">
                            <label className="text-sm font-medium">ملاحظات (اختياري)</label>
                            <Textarea
                                placeholder="سبب الرفض أو توجيهات للموظف..."
                                value={rejectNotes}
                                onChange={(e) => setRejectNotes(e.target.value)}
                                className="min-h-[80px]"
                            />
                        </div>
                    </div>

                    <DialogFooter>
                        <Button
                            variant="outline"
                            onClick={() => setRejectDialogOpen(false)}
                        >
                            إلغاء
                        </Button>
                        <Button
                            variant="destructive"
                            onClick={handleReject}
                            disabled={actionLoading !== null}
                        >
                            {actionLoading ? 'جاري الرفض...' : 'رفض الطلب'}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* Reassign Dialog */}
            <Dialog open={reassignDialogOpen} onOpenChange={setReassignDialogOpen}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle className="flex items-center gap-2">
                            <UserPlus className="h-5 w-5 text-primary" />
                            إعادة إسناد التذكرة
                        </DialogTitle>
                        <DialogDescription>
                            اختر الموظف الذي تريد إسناد التذكرة إليه.
                        </DialogDescription>
                    </DialogHeader>

                    <div className="space-y-4 py-4">
                        <div className="bg-slate-50 dark:bg-slate-900 p-3 rounded-md text-sm">
                            <p><strong>التذكرة:</strong> #{selectedNotification?.ticket_number}</p>
                            <p><strong>الموظف الحالي:</strong> {selectedNotification?.agent_name}</p>
                        </div>

                        <div className="space-y-2">
                            <label className="text-sm font-medium">الموظف الجديد *</label>
                            <Select value={selectedAgentId} onValueChange={setSelectedAgentId}>
                                <SelectTrigger>
                                    <SelectValue placeholder="اختر الموظف" />
                                </SelectTrigger>
                                <SelectContent>
                                    {teamAgents
                                        .filter(a => a.id !== selectedNotification?.agent_id)
                                        .map(agent => (
                                            <SelectItem key={agent.id} value={agent.id}>
                                                {agent.full_name}
                                            </SelectItem>
                                        ))
                                    }
                                </SelectContent>
                            </Select>
                        </div>

                        <div className="space-y-2">
                            <label className="text-sm font-medium">ملاحظات (اختياري)</label>
                            <Textarea
                                placeholder="سبب إعادة الإسناد..."
                                value={reassignNotes}
                                onChange={(e) => setReassignNotes(e.target.value)}
                                className="min-h-[80px]"
                            />
                        </div>
                    </div>

                    <DialogFooter>
                        <Button
                            variant="outline"
                            onClick={() => setReassignDialogOpen(false)}
                        >
                            إلغاء
                        </Button>
                        <Button
                            onClick={handleReassign}
                            disabled={!selectedAgentId || actionLoading !== null}
                        >
                            {actionLoading ? 'جاري الإسناد...' : 'إسناد التذكرة'}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </>
    )
}
