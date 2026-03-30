"use client"

import { useState, useEffect } from "react"
import { useRouter } from "next/navigation"
import { ArrowLeft, Calendar, Clock, MessageSquare, Paperclip, User, Users, Tag, Edit, Trash2, MapPin, FileText } from "lucide-react"
import { format } from "date-fns"

import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Separator } from "@/components/ui/separator"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { useToast } from "@/components/ui/use-toast"
import { Skeleton } from "@/components/ui/skeleton"
import { ScrollArea } from "@/components/ui/scroll-area"

interface TicketMessage {
    id: string
    ticket_id: string
    user_id: string
    user_name: string
    user_email: string
    content: string
    is_internal: boolean
    created_at: string
}

interface TicketAttachment {
    id: string
    ticket_id: string
    file_name: string
    file_size: number
    file_type: string
    file_url: string
    uploaded_by: string
    created_at: string
}

interface TicketDetail {
    id: string
    ticket_number: number
    subject: string
    description: string
    status: string
    priority_id: string
    priority_name: string
    category_id: string | null
    category_name: string | null
    requester_id: string
    requester_name: string
    requester_email: string
    assignee_id: string | null
    assignee_name: string | null
    team_id: string | null
    team_name: string | null
    source: string
    tags: string[]
    // Phase 3
    district_id?: string | null
    district_name?: string | null
    service_catalog_id?: string | null
    service_name?: string | null
    due_date: string | null
    first_response_at: string | null
    resolved_at: string | null
    closed_at: string | null
    sla_deadline: string | null
    created_at: string
    updated_at: string
    messages: TicketMessage[]
    attachments: TicketAttachment[]
}

interface TicketDetailViewProps {
    tenantId: string
    ticketId: string
}

export function TicketDetailView({ tenantId, ticketId }: TicketDetailViewProps) {
    const router = useRouter()
    const { toast } = useToast()
    const [ticket, setTicket] = useState<TicketDetail | null>(null)
    const [loading, setLoading] = useState(true)

    useEffect(() => {
        fetchTicketDetail()
    }, [tenantId, ticketId])

    const fetchTicketDetail = async () => {
        try {
            setLoading(true)
            const response = await fetch(`/api/admin/tenants/${tenantId}/tickets/${ticketId}`)

            if (!response.ok) throw new Error("فشل جلب تفاصيل التذكرة")

            const data = await response.json()

            if (data.success && data.ticket) {
                setTicket(data.ticket)
            } else {
                throw new Error(data.error || "فشل جلب تفاصيل التذكرة")
            }
        } catch (error) {
            console.error("Error fetching ticket:", error)
            toast({
                title: "خطأ",
                description: error instanceof Error ? error.message : "فشل تحميل التذكرة",
                variant: "destructive",
            })
        } finally {
            setLoading(false)
        }
    }

    const getStatusColor = (status: string) => {
        const colors = {
            open: "bg-primary",
            in_progress: "bg-warning",
            pending: "bg-warning",
            resolved: "bg-success",
            closed: "bg-muted-foreground/40",
        }
        return colors[status as keyof typeof colors] || "bg-muted-foreground/40"
    }

    const formatFileSize = (bytes: number) => {
        if (bytes < 1024) return bytes + " B"
        if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + " KB"
        return (bytes / (1024 * 1024)).toFixed(1) + " MB"
    }

    const getInitials = (name: string) => {
        return name
            .split(" ")
            .map((n) => n[0])
            .join("")
            .toUpperCase()
            .slice(0, 2)
    }

    if (loading) {
        return <TicketDetailSkeleton />
    }

    if (!ticket) {
        return (
            <div className="flex flex-col items-center justify-center h-96 space-y-4">
                <h2 className="text-2xl font-semibold">التذكرة غير موجودة</h2>
                <Button onClick={() => router.back()}>
                    <ArrowLeft className="ms-2 h-4 w-4" />
                    العودة للخلف
                </Button>
            </div>
        )
    }

    return (
        <div className="space-y-6">
            {/* Header */}
            <div className="flex items-center justify-between">
                <div className="flex items-center gap-4">
                    <Button variant="outline" size="icon" onClick={() => router.back()}>
                        <ArrowLeft className="h-4 w-4" />
                    </Button>
                    <div>
                        <div className="flex items-center gap-2">
                            <h1 className="text-3xl font-heading font-bold">تذكرة #{ticket.ticket_number}</h1>
                            <Badge className={`${getStatusColor(ticket.status)} text-primary-foreground capitalize`}>
                                {ticket.status.replace("_", " ")}
                            </Badge>
                        </div>
                        <p className="text-muted-foreground">{ticket.subject}</p>
                    </div>
                </div>
                <div className="flex gap-2">
                    <Button variant="outline" size="icon">
                        <Edit className="h-4 w-4" />
                    </Button>
                    <Button variant="outline" size="icon" className="text-destructive">
                        <Trash2 className="h-4 w-4" />
                    </Button>
                </div>
            </div>

            <div className="grid gap-6 md:grid-cols-3">
                {/* Main Content */}
                <div className="md:col-span-2 space-y-6">
                    {/* Description */}
                    <Card>
                        <CardHeader>
                            <CardTitle>الوصف</CardTitle>
                        </CardHeader>
                        <CardContent>
                            <p className="whitespace-pre-wrap">{ticket.description}</p>
                        </CardContent>
                    </Card>

                    {/* Messages */}
                    <Card>
                        <CardHeader>
                            <CardTitle className="flex items-center gap-2">
                                <MessageSquare className="h-5 w-5" />
                                الرسائل ({ticket.messages?.length || 0})
                            </CardTitle>
                            <CardDescription>سجل المحادثة</CardDescription>
                        </CardHeader>
                        <CardContent>
                            {ticket.messages && ticket.messages.length > 0 ? (
                                <ScrollArea className="h-[500px] pe-4">
                                    <div className="space-y-4">
                                        {ticket.messages.map((message) => (
                                            <div
                                                key={message.id}
                                                className={`flex gap-4 p-4 rounded-lg ${message.is_internal
                                                    ? "bg-warning/10 border border-warning/30"
                                                    : "bg-muted"
                                                    }`}
                                            >
                                                <Avatar>
                                                    <AvatarFallback>
                                                        {getInitials(message.user_name)}
                                                    </AvatarFallback>
                                                </Avatar>
                                                <div className="flex-1 space-y-2">
                                                    <div className="flex items-center justify-between">
                                                        <div>
                                                            <p className="font-medium">{message.user_name}</p>
                                                            <p className="text-xs text-muted-foreground">
                                                                {message.user_email}
                                                            </p>
                                                        </div>
                                                        <div className="flex items-center gap-2">
                                                            {message.is_internal && (
                                                                <Badge variant="outline" className="text-xs">
                                                                    داخلي
                                                                </Badge>
                                                            )}
                                                            <span className="text-xs text-muted-foreground">
                                                                {format(
                                                                    new Date(message.created_at),
                                                                    "MMM d, yyyy 'at' h:mm a"
                                                                )}
                                                            </span>
                                                        </div>
                                                    </div>
                                                    <p className="text-sm whitespace-pre-wrap">{message.content}</p>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                </ScrollArea>
                            ) : (
                                <p className="text-center text-muted-foreground py-8">لا توجد رسائل بعد</p>
                            )}
                        </CardContent>
                    </Card>

                    {/* Attachments */}
                    {ticket.attachments && ticket.attachments.length > 0 && (
                        <Card>
                            <CardHeader>
                                <CardTitle className="flex items-center gap-2">
                                    <Paperclip className="h-5 w-5" />
                                    المرفقات ({ticket.attachments.length})
                                </CardTitle>
                            </CardHeader>
                            <CardContent>
                                <div className="space-y-2">
                                    {ticket.attachments.map((attachment) => (
                                        <div
                                            key={attachment.id}
                                            className="flex items-center justify-between p-3 rounded-lg border hover:bg-muted/50 transition-colors"
                                        >
                                            <div className="flex items-center gap-3">
                                                <Paperclip className="h-4 w-4 text-muted-foreground" />
                                                <div>
                                                    <p className="font-medium">{attachment.file_name}</p>
                                                    <p className="text-xs text-muted-foreground">
                                                        {formatFileSize(attachment.file_size)} •{" "}
                                                        {format(new Date(attachment.created_at), "MMM d, yyyy")}
                                                    </p>
                                                </div>
                                            </div>
                                            <Button variant="ghost" size="sm">
                                                تحميل
                                            </Button>
                                        </div>
                                    ))}
                                </div>
                            </CardContent>
                        </Card>
                    )}
                </div>

                {/* Sidebar */}
                <div className="space-y-6">
                    {/* Ticket Info */}
                    <Card>
                        <CardHeader>
                            <CardTitle>معلومات التذكرة</CardTitle>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            <div className="space-y-2">
                                <div className="flex items-center gap-2 text-sm">
                                    <User className="h-4 w-4 text-muted-foreground" />
                                    <span className="font-medium">مقدم الطلب</span>
                                </div>
                                <div className="me-6">
                                    <p className="font-medium">{ticket.requester_name}</p>
                                    <p className="text-sm text-muted-foreground">{ticket.requester_email}</p>
                                </div>
                            </div>

                            <Separator />

                            <div className="space-y-2">
                                <div className="flex items-center gap-2 text-sm">
                                    <User className="h-4 w-4 text-muted-foreground" />
                                    <span className="font-medium">المكلف</span>
                                </div>
                                <div className="me-6">
                                    {ticket.assignee_name ? (
                                        <p className="font-medium">{ticket.assignee_name}</p>
                                    ) : (
                                        <p className="text-sm text-muted-foreground">غير معين</p>
                                    )}
                                </div>
                            </div>

                            {ticket.team_name && (
                                <>
                                    <Separator />
                                    <div className="space-y-2">
                                        <div className="flex items-center gap-2 text-sm">
                                            <Users className="h-4 w-4 text-muted-foreground" />
                                            <span className="font-medium">الفريق</span>
                                        </div>
                                        <div className="me-6">
                                            <p className="font-medium">{ticket.team_name}</p>
                                        </div>
                                    </div>
                                </>
                            )}

                            <Separator />

                            <div className="space-y-2">
                                <div className="flex items-center gap-2 text-sm">
                                    <Tag className="h-4 w-4 text-muted-foreground" />
                                    <span className="font-medium">الأولوية</span>
                                </div>
                                <div className="me-6">
                                    <Badge variant="outline">{ticket.priority_name}</Badge>
                                </div>
                            </div>

                            {ticket.category_name && (
                                <>
                                    <Separator />
                                    <div className="space-y-2">
                                        <div className="flex items-center gap-2 text-sm">
                                            <Tag className="h-4 w-4 text-muted-foreground" />
                                            <span className="font-medium">الفئة</span>
                                        </div>
                                        <div className="me-6">
                                            <Badge variant="outline">{ticket.category_name}</Badge>
                                        </div>
                                    </div>
                                </>
                            )}

                            {/* Phase 3: District Info */}
                            {ticket.district_name && (
                                <>
                                    <Separator />
                                    <div className="space-y-2">
                                        <div className="flex items-center gap-2 text-sm">
                                            <MapPin className="h-4 w-4 text-muted-foreground" />
                                            <span className="font-medium">المنطقة</span>
                                        </div>
                                        <div className="me-6">
                                            <Badge variant="outline">{ticket.district_name}</Badge>
                                        </div>
                                    </div>
                                </>
                            )}

                            {/* Phase 3: Service Info */}
                            {ticket.service_name && (
                                <>
                                    <Separator />
                                    <div className="space-y-2">
                                        <div className="flex items-center gap-2 text-sm">
                                            <FileText className="h-4 w-4 text-muted-foreground" />
                                            <span className="font-medium">الخدمة</span>
                                        </div>
                                        <div className="me-6">
                                            <Badge variant="outline">{ticket.service_name}</Badge>
                                        </div>
                                    </div>
                                </>
                            )}

                            <Separator />

                            <div className="space-y-2">
                                <div className="flex items-center gap-2 text-sm">
                                    <Calendar className="h-4 w-4 text-muted-foreground" />
                                    <span className="font-medium">تم الإنشاء</span>
                                </div>
                                <div className="me-6">
                                    <p className="text-sm">
                                        {format(new Date(ticket.created_at), "yyyy/MM/dd h:mm a")}
                                    </p>
                                </div>
                            </div>

                            {ticket.due_date && (
                                <>
                                    <Separator />
                                    <div className="space-y-2">
                                        <div className="flex items-center gap-2 text-sm">
                                            <Clock className="h-4 w-4 text-muted-foreground" />
                                            <span className="font-medium">تاريخ الاستحقاق</span>
                                        </div>
                                        <div className="me-6">
                                            <p className="text-sm">
                                                {format(new Date(ticket.due_date), "yyyy/MM/dd h:mm a")}
                                            </p>
                                        </div>
                                    </div>
                                </>
                            )}

                            {ticket.tags && ticket.tags.length > 0 && (
                                <>
                                    <Separator />
                                    <div className="space-y-2">
                                        <div className="flex items-center gap-2 text-sm">
                                            <Tag className="h-4 w-4 text-muted-foreground" />
                                            <span className="font-medium">الوسوم</span>
                                        </div>
                                        <div className="me-6 flex flex-wrap gap-2">
                                            {ticket.tags.map((tag, index) => (
                                                <Badge key={index} variant="secondary">
                                                    {tag}
                                                </Badge>
                                            ))}
                                        </div>
                                    </div>
                                </>
                            )}
                        </CardContent>
                    </Card>

                    {/* Timeline */}
                    <Card>
                        <CardHeader>
                            <CardTitle>الخط الزمني</CardTitle>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            <div className="space-y-2">
                                <p className="text-sm font-medium">تم الإنشاء</p>
                                <p className="text-xs text-muted-foreground">
                                    {format(new Date(ticket.created_at), "yyyy/MM/dd h:mm a")}
                                </p>
                            </div>

                            {ticket.first_response_at && (
                                <div className="space-y-2">
                                    <p className="text-sm font-medium">أول رد</p>
                                    <p className="text-xs text-muted-foreground">
                                        {format(new Date(ticket.first_response_at), "yyyy/MM/dd h:mm a")}
                                    </p>
                                </div>
                            )}

                            {ticket.resolved_at && (
                                <div className="space-y-2">
                                    <p className="text-sm font-medium">تم الحل</p>
                                    <p className="text-xs text-muted-foreground">
                                        {format(new Date(ticket.resolved_at), "yyyy/MM/dd h:mm a")}
                                    </p>
                                </div>
                            )}

                            {ticket.closed_at && (
                                <div className="space-y-2">
                                    <p className="text-sm font-medium">مغلق</p>
                                    <p className="text-xs text-muted-foreground">
                                        {format(new Date(ticket.closed_at), "yyyy/MM/dd h:mm a")}
                                    </p>
                                </div>
                            )}

                            <div className="space-y-2">
                                <p className="text-sm font-medium">آخر تحديث</p>
                                <p className="text-xs text-muted-foreground">
                                    {format(new Date(ticket.updated_at), "yyyy/MM/dd h:mm a")}
                                </p>
                            </div>
                        </CardContent>
                    </Card>
                </div>
            </div>
        </div>
    )
}

function TicketDetailSkeleton() {
    return (
        <div className="space-y-6">
            <div className="flex items-center gap-4">
                <Skeleton className="h-10 w-10" />
                <div className="space-y-2">
                    <Skeleton className="h-8 w-48" />
                    <Skeleton className="h-4 w-96" />
                </div>
            </div>
            <div className="grid gap-6 md:grid-cols-3">
                <div className="md:col-span-2 space-y-6">
                    <Skeleton className="h-64" />
                    <Skeleton className="h-96" />
                </div>
                <div className="space-y-6">
                    <Skeleton className="h-96" />
                    <Skeleton className="h-48" />
                </div>
            </div>
        </div>
    )
}
