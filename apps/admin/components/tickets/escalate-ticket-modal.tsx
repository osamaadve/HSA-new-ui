"use client"

import { useState, useEffect, useCallback } from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import * as z from "zod"
import { Loader2, AlertTriangle, ArrowUpRight, RefreshCw, Clock, AlertCircle } from "lucide-react"
import { formatDistanceToNow } from "date-fns"
import { ar } from "date-fns/locale"

import { Button } from "@/components/ui/button"
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog"
import {
    Form,
    FormControl,
    FormDescription,
    FormField,
    FormItem,
    FormLabel,
    FormMessage,
} from "@/components/ui/form"
import { Textarea } from "@/components/ui/textarea"
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select"
import { useToast } from "@/components/ui/use-toast"
import { Alert, AlertDescription } from "@/components/ui/alert"

const formSchema = z.object({
    target_team_id: z.string().uuid("يجب اختيار الفريق المستهدف"),
    reason: z.string().min(10, "يجب أن يكون السبب 10 أحرف على الأقل"),
})

interface EscalationTarget {
    id: string
    name: string
    manager_name?: string
    member_count?: number
}

interface EscalateTicketModalProps {
    ticket: {
        id: string
        ticket_number?: string
        subject?: string
        team_id?: string
    }
    open: boolean
    onOpenChange: (open: boolean) => void
    onSuccess: () => void
}

export function EscalateTicketModal({
    ticket,
    open,
    onOpenChange,
    onSuccess,
}: EscalateTicketModalProps) {
    const { toast } = useToast()
    const [loading, setLoading] = useState(false)
    const [targets, setTargets] = useState<EscalationTarget[]>([])
    const [targetsLoading, setTargetsLoading] = useState(false)
    const [canEscalate, setCanEscalate] = useState(false)
    const [noTargetsReason, setNoTargetsReason] = useState("")

    // New state for escalation status tracking
    const [escalationStatus, setEscalationStatus] = useState<{
        escalation_count: number
        max_escalations: number
        remaining_escalations: number
        can_escalate: boolean
        cooldown_remaining_minutes: number | null
        last_escalation_at: string | null
    } | null>(null)

    // Real-time refresh state
    const [autoRefresh] = useState(true)
    const [lastFetched, setLastFetched] = useState<Date | null>(null)

    const form = useForm<z.infer<typeof formSchema>>({
        resolver: zodResolver(formSchema),
        defaultValues: {
            target_team_id: "",
            reason: "",
        },
    })

    // Define callbacks BEFORE useEffect hooks that reference them
    const fetchEscalationTargets = useCallback(async () => {
        try {
            setTargetsLoading(true)
            const response = await fetch(
                `/api/agent/tickets/${ticket.id}/escalation-targets`
            )

            if (!response.ok) {
                throw new Error("Failed to fetch escalation targets")
            }

            const data = await response.json()

            if (data.success) {
                setTargets(data.targets || [])
                setCanEscalate(data.can_escalate && data.targets?.length > 0)
                if (!data.can_escalate) {
                    setNoTargetsReason(data.reason || "لا توجد فرق متاحة للتصعيد")
                }
            } else {
                setCanEscalate(false)
                setNoTargetsReason(data.error || "فشل في جلب الفرق المتاحة")
            }

            // Set last fetched timestamp
            setLastFetched(new Date())
        } catch (error) {
            console.error("Error fetching escalation targets:", error)
            setCanEscalate(false)
            setNoTargetsReason("حدث خطأ أثناء جلب الفرق المتاحة")
        } finally {
            setTargetsLoading(false)
        }
    }, [ticket.id])

    const fetchEscalationStatus = useCallback(async () => {
        try {
            const response = await fetch(
                `/api/agent/tickets/${ticket.id}/escalation-status`
            )

            if (response.ok) {
                const data = await response.json()
                if (data.success) {
                    setEscalationStatus(data)
                }
            }
        } catch (error) {
            console.error("Error fetching escalation status:", error)
        }
    }, [ticket.id])

    // Fetch escalation targets and status when modal opens
    useEffect(() => {
        if (open && ticket.id) {
            fetchEscalationTargets()
            fetchEscalationStatus()
        }
    }, [open, ticket.id, fetchEscalationTargets, fetchEscalationStatus])

    // Auto-refresh targets every 30 seconds
    useEffect(() => {
        if (!open || !autoRefresh) return

        const interval = setInterval(() => {
            fetchEscalationTargets()
        }, 30000) // 30 seconds

        return () => clearInterval(interval)
    }, [open, autoRefresh, fetchEscalationTargets])

    const onSubmit = async (values: z.infer<typeof formSchema>) => {
        try {
            setLoading(true)

            const response = await fetch(`/api/agent/tickets/${ticket.id}/escalate`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    target_team_id: values.target_team_id,
                    reason: values.reason,
                }),
            })

            const data = await response.json()

            if (!response.ok || !data.success) {
                throw new Error(data.error || "فشل تصعيد التذكرة")
            }

            // Check if escalation requires manager approval
            if (data.requires_approval) {
                toast({
                    title: "تم إرسال الطلب",
                    description: "تم إرسال طلب التصعيد للمدير للموافقة",
                    variant: "default",
                })
            } else {
                toast({
                    title: "نجاح",
                    description: data.message || "تم تصعيد التذكرة بنجاح",
                })
            }

            form.reset()
            onSuccess()
            onOpenChange(false)
        } catch (error) {
            console.error("Error escalating ticket:", error)
            toast({
                title: "خطأ",
                description: error instanceof Error ? error.message : "فشل تصعيد التذكرة",
                variant: "destructive",
            })
        } finally {
            setLoading(false)
        }
    }

    const handleClose = () => {
        form.reset()
        onOpenChange(false)
    }

    return (
        <Dialog open={open} onOpenChange={handleClose}>
            <DialogContent className="sm:max-w-[500px]">
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2">
                        <ArrowUpRight className="h-5 w-5" />
                        تصعيد التذكرة {ticket.ticket_number ? `#${ticket.ticket_number}` : ""}
                    </DialogTitle>
                    <DialogDescription>
                        نقل التذكرة إلى فريق آخر للمتابعة
                    </DialogDescription>
                </DialogHeader>

                {/* SLA Reset Warning */}
                <Alert variant="default" className="border-warning/30 bg-warning/10 dark:border-warning dark:bg-warning/30">
                    <AlertTriangle className="h-4 w-4 text-warning" />
                    <AlertDescription className="text-warning dark:text-warning">
                        تحذير: سيتم إعادة حساب مواعيد SLA عند التصعيد
                    </AlertDescription>
                </Alert>

                {/* Escalation Count Alert */}
                {escalationStatus && (
                    <Alert
                        variant={
                            escalationStatus?.remaining_escalations === 0 ? "destructive" :
                                escalationStatus?.remaining_escalations === 1 ? "default" :
                                    "default"
                        }
                        className={
                            escalationStatus?.remaining_escalations === 0 ? "" :
                                escalationStatus?.remaining_escalations === 1 ? "border-warning/30 bg-warning/10 dark:border-warning dark:bg-warning/30" :
                                    "border-primary/20 bg-primary/5"
                        }
                    >
                        <AlertCircle className="h-4 w-4" />
                        <AlertDescription>
                            <div className="space-y-1">
                                <p className="font-medium">
                                    عدد التصعيدات: {escalationStatus?.escalation_count} / {escalationStatus?.max_escalations}
                                </p>
                                {(escalationStatus?.remaining_escalations ?? 0) > 0 ? (
                                    <p className="text-sm">
                                        يمكنك تصعيد هذه التذكرة {escalationStatus?.remaining_escalations} {escalationStatus?.remaining_escalations === 1 ? 'مرة' : 'مرات'} أخرى
                                    </p>
                                ) : (
                                    <p className="text-sm font-medium">
                                        ⚠️ وصلت للحد الأقصى من التصعيدات لهذه التذكرة
                                    </p>
                                )}
                            </div>
                        </AlertDescription>
                    </Alert>
                )}

                {/* Cooldown Warning */}
                {escalationStatus && escalationStatus.cooldown_remaining_minutes != null && escalationStatus.cooldown_remaining_minutes > 0 && (
                    <Alert variant="default" className="border-warning/30 bg-warning/10 dark:border-warning dark:bg-warning/30">
                        <Clock className="h-4 w-4 text-warning" />
                        <AlertDescription className="text-warning dark:text-warning">
                            <div className="space-y-1">
                                <p className="font-medium">فترة الانتظار نشطة</p>
                                <p className="text-sm">
                                    يجب الانتظار {escalationStatus.cooldown_remaining_minutes} دقيقة قبل التصعيد مرة أخرى
                                </p>
                                {escalationStatus.last_escalation_at && (
                                    <p className="text-xs text-muted-foreground">
                                        آخر تصعيد: {formatDistanceToNow(new Date(escalationStatus.last_escalation_at), {
                                            addSuffix: true,
                                            locale: ar
                                        })}
                                    </p>
                                )}
                            </div>
                        </AlertDescription>
                    </Alert>
                )}

                {targetsLoading ? (
                    <div className="flex items-center justify-center py-8">
                        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                    </div>
                ) : !canEscalate ? (
                    <Alert variant="destructive">
                        <AlertTriangle className="h-4 w-4" />
                        <AlertDescription>
                            {noTargetsReason}
                        </AlertDescription>
                    </Alert>
                ) : (
                    <Form {...form}>
                        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
                            <FormField
                                control={form.control}
                                name="target_team_id"
                                render={({ field }) => (
                                    <FormItem>
                                        <div className="flex items-center justify-between mb-2">
                                            <FormLabel>الفريق المستهدف *</FormLabel>
                                            <div className="flex items-center gap-2 text-xs text-muted-foreground">
                                                {lastFetched && (
                                                    <span>
                                                        آخر تحديث: {formatDistanceToNow(lastFetched, { addSuffix: true, locale: ar })}
                                                    </span>
                                                )}
                                                <Button
                                                    type="button"
                                                    variant="ghost"
                                                    size="sm"
                                                    onClick={() => fetchEscalationTargets()}
                                                    disabled={targetsLoading}
                                                    className="h-6 px-2"
                                                >
                                                    {targetsLoading ? (
                                                        <Loader2 className="h-3 w-3 animate-spin" />
                                                    ) : (
                                                        <RefreshCw className="h-3 w-3" />
                                                    )}
                                                </Button>
                                            </div>
                                        </div>
                                        <Select onValueChange={field.onChange} value={field.value}>
                                            <FormControl>
                                                <SelectTrigger>
                                                    <SelectValue placeholder="اختر الفريق..." />
                                                </SelectTrigger>
                                            </FormControl>
                                            <SelectContent>
                                                {targets.map((target) => (
                                                    <SelectItem key={target.id} value={target.id}>
                                                        <div className="flex flex-col">
                                                            <span>{target.name}</span>
                                                            {target.manager_name && (
                                                                <span className="text-xs text-muted-foreground">
                                                                    المدير: {target.manager_name}
                                                                </span>
                                                            )}
                                                        </div>
                                                    </SelectItem>
                                                ))}
                                            </SelectContent>
                                        </Select>
                                        <FormDescription>
                                            التذكرة ستنتقل إلى قائمة انتظار الفريق المستهدف
                                        </FormDescription>
                                        <FormMessage />
                                    </FormItem>
                                )}
                            />

                            <FormField
                                control={form.control}
                                name="reason"
                                render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>سبب التصعيد *</FormLabel>
                                        <FormControl>
                                            <Textarea
                                                placeholder="اشرح سبب تصعيد هذه التذكرة إلى فريق آخر..."
                                                className="min-h-[100px]"
                                                {...field}
                                            />
                                        </FormControl>
                                        <FormDescription>
                                            يجب أن يكون السبب 10 أحرف على الأقل
                                        </FormDescription>
                                        <FormMessage />
                                    </FormItem>
                                )}
                            />

                            <DialogFooter>
                                <Button
                                    type="button"
                                    variant="outline"
                                    onClick={handleClose}
                                    disabled={loading}
                                >
                                    إلغاء
                                </Button>
                                <Button
                                    type="submit"
                                    disabled={
                                        loading ||
                                        !canEscalate ||
                                        escalationStatus?.remaining_escalations === 0 ||
                                        Boolean(escalationStatus && escalationStatus.cooldown_remaining_minutes != null && escalationStatus.cooldown_remaining_minutes > 0)
                                    }
                                    className="bg-warning hover:bg-warning"
                                >
                                    {loading && <Loader2 className="ms-2 h-4 w-4 animate-spin" />}
                                    <ArrowUpRight className="ms-2 h-4 w-4" />
                                    تصعيد التذكرة
                                </Button>
                            </DialogFooter>
                        </form>
                    </Form>
                )}
            </DialogContent>
        </Dialog>
    )
}
