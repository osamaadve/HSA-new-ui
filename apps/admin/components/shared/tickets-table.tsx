"use client"

import { useRouter } from 'next/navigation'
import {
    Clock,
    CheckCircle2,
    XCircle,
    Loader2,
    AlertTriangle,
    ChevronLeft,
    ChevronRight,
    ChevronsLeft,
    ChevronsRight,
    User,
    Globe,
    Mail,
    Code,
    MessageSquare,
    Phone,
    MessageCircle,
    Instagram,
    Send,
    Music2,
} from 'lucide-react'
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from '@/components/ui/table-primitives'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { cn } from '@/lib/utils'
import { calculateBusinessHoursSLA, BusinessHoursConfig } from '@/lib/utils/business-hours-sla'

interface Ticket {
    id: string
    ticket_number: string
    subject: string
    status: 'open' | 'in_progress' | 'pending' | 'resolved' | 'closed'
    source?: string
    priority_id?: string
    priority_name?: string
    priority_level?: number
    priority_color?: string
    category_id?: string
    category_name?: string
    assignee_id?: string
    assignee_name?: string
    requester_id?: string
    requester_name?: string
    team_id?: string
    team_name?: string
    sla_deadline?: string
    response_due_at?: string
    resolution_due_at?: string
    first_response_at?: string
    is_escalated?: boolean
    escalation_count?: number
    created_at: string
    updated_at?: string
    // Services fields
    district_id?: string
    district_name?: string
    service_catalog_id?: string
    service_name?: string
    // AI/Social platform linkage
    chat_session_id?: string
}

interface TicketsTableProps {
    tickets: Ticket[]
    loading?: boolean
    currentPage: number
    totalPages: number
    pageSize: number
    totalCount?: number
    onPageChange: (page: number) => void
    onPageSizeChange: (size: number) => void
    onTicketClick?: (ticketId: string) => void
    /** Business hours config - when provided, shows business-hours-aware SLA */
    businessHours?: BusinessHoursConfig | null
}

// Status configuration
const statusConfig = {
    open: { label: 'مفتوحة', color: 'bg-primary/10 text-primary', icon: Clock },
    in_progress: { label: 'قيد المعالجة', color: 'bg-warning/10 text-warning dark:bg-warning/30 dark:text-warning', icon: Loader2 },
    pending: { label: 'معلقة', color: 'bg-warning/10 text-warning dark:bg-warning/30 dark:text-warning', icon: Clock },
    resolved: { label: 'محلولة', color: 'bg-success/10 text-success', icon: CheckCircle2 },
    closed: { label: 'مغلقة', color: 'bg-muted text-muted-foreground', icon: XCircle },
}

// Source configuration
const sourceConfig: Record<string, { label: string; icon: typeof Globe; color: string }> = {
    web: { label: 'ويب', icon: Globe, color: 'text-muted-foreground' },
    email: { label: 'بريد', icon: Mail, color: 'text-primary' },
    api: { label: 'API', icon: Code, color: 'text-primary' },
    chat: { label: 'محادثة', icon: MessageSquare, color: 'text-primary' },
    phone: { label: 'هاتف', icon: Phone, color: 'text-success' },
    whatsapp: { label: 'واتساب', icon: Phone, color: 'text-success' },
    messenger: { label: 'ماسنجر', icon: MessageCircle, color: 'text-primary' },
    instagram: { label: 'انستغرام', icon: Instagram, color: 'text-primary' },
    telegram: { label: 'تليجرام', icon: Send, color: 'text-primary' },
    tiktok: { label: 'تيك توك', icon: Music2, color: 'text-foreground dark:text-gray-200' },
}

// Priority configuration
const priorityConfig = {
    critical: { label: 'حرج', color: 'bg-destructive text-destructive-foreground' },
    high: { label: 'عالي', color: 'bg-warning text-primary-foreground' },
    medium: { label: 'متوسط', color: 'bg-warning text-primary-foreground' },
    low: { label: 'منخفض', color: 'bg-muted text-muted-foreground' },
}

// Calculate SLA status (can use business hours if provided)
const getSlaStatus = (deadline?: string, businessHours?: BusinessHoursConfig | null) => {
    if (!deadline) return null
    
    let remainingMinutes: number
    let isOutsideHours = false
    
    if (businessHours) {
        const result = calculateBusinessHoursSLA(deadline, businessHours)
        remainingMinutes = result.remainingBusinessMinutes
        isOutsideHours = result.isOutsideHours
    } else {
        const now = new Date()
        const slaDate = new Date(deadline)
        remainingMinutes = (slaDate.getTime() - now.getTime()) / (1000 * 60)
    }
    
    const hours = remainingMinutes / 60

    if (hours < 0) return { status: 'breached', label: 'متأخر', color: 'text-destructive font-semibold', bgColor: 'bg-destructive/10', isOutsideHours }
    if (hours < 2) return { status: 'critical', label: isOutsideHours ? 'حرج (متوقف)' : 'حرج', color: 'text-warning font-semibold', bgColor: 'bg-warning/10 dark:bg-warning/30', isOutsideHours }
    if (hours < 8) return { status: 'warning', label: isOutsideHours ? 'قريب (متوقف)' : 'قريب', color: 'text-warning', bgColor: 'bg-warning/10 dark:bg-warning/30', isOutsideHours }
    return { status: 'ok', label: isOutsideHours ? 'طبيعي (متوقف)' : 'طبيعي', color: 'text-success', bgColor: '', isOutsideHours }
}

// Format SLA time remaining
const formatSlaTime = (deadline?: string, businessHours?: BusinessHoursConfig | null) => {
    if (!deadline) return '-'
    
    let hours: number
    
    if (businessHours) {
        const result = calculateBusinessHoursSLA(deadline, businessHours)
        hours = Math.abs(result.remainingBusinessMinutes) / 60
    } else {
        const now = new Date()
        const slaDate = new Date(deadline)
        const diff = slaDate.getTime() - now.getTime()
        hours = Math.abs(diff / (1000 * 60 * 60))
    }

    const suffix = businessHours ? ' عمل' : ''
    
    if (hours < 1) {
        const minutes = Math.floor(hours * 60)
        return `${minutes} دقيقة${suffix}`
    } else if (hours < 24) {
        return `${Math.floor(hours)} ساعة${suffix}`
    } else {
        const days = Math.floor(hours / 24)
        return `${days} يوم${suffix}`
    }
}

export function TicketsTable({
    tickets,
    loading = false,
    currentPage,
    totalPages,
    pageSize,
    totalCount = 0,
    onPageChange,
    onPageSizeChange,
    onTicketClick,
    businessHours,
}: TicketsTableProps) {
    const router = useRouter()

    const handleRowClick = (ticketId: string) => {
        // Guard against undefined or invalid ticket IDs
        if (!ticketId || ticketId === 'undefined') {
            console.error('Cannot navigate: ticket ID is undefined')
            return
        }
        if (onTicketClick) {
            onTicketClick(ticketId)
        } else {
            router.push(`/tickets/${ticketId}`)
        }
    }

    return (
        <div className="space-y-4">
            {/* Top Pagination Controls */}
            <div className="flex items-center justify-between rounded-lg bg-muted/30 px-4 py-3 border">
                {/* Left: Rows per page */}
                <div className="flex items-center space-x-3 space-x-reverse">
                    <p className="text-sm font-medium text-muted-foreground">عدد الصفوف:</p>
                    <Select
                        value={`${pageSize}`}
                        onValueChange={(value) => onPageSizeChange(Number(value))}
                    >
                        <SelectTrigger className="h-9 w-[75px]">
                            <SelectValue placeholder={pageSize} />
                        </SelectTrigger>
                        <SelectContent side="top">
                            {[10, 20, 30, 40, 50].map((size) => (
                                <SelectItem key={size} value={`${size}`}>
                                    {size}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                </div>

                {/* Right: Page navigation */}
                <div className="flex items-center space-x-6 lg:space-x-8 space-x-reverse">
                    <div className="flex w-[110px] items-center justify-center text-sm font-medium">
                        صفحة {currentPage} من {totalPages}
                    </div>
                    <div className="flex items-center space-x-2 space-x-reverse">
                        <Button
                            variant="outline"
                            size="sm"
                            className="hidden h-9 w-9 p-0 lg:flex"
                            onClick={() => onPageChange(1)}
                            disabled={currentPage === 1}
                        >
                            <span className="sr-only">الصفحة الأولى</span>
                            <ChevronsRight className="h-4 w-4" />
                        </Button>
                        <Button
                            variant="outline"
                            size="sm"
                            className="h-9 w-9 p-0"
                            onClick={() => onPageChange(currentPage - 1)}
                            disabled={currentPage === 1}
                        >
                            <span className="sr-only">الصفحة السابقة</span>
                            <ChevronRight className="h-4 w-4" />
                        </Button>
                        <Button
                            variant="outline"
                            size="sm"
                            className="h-9 w-9 p-0"
                            onClick={() => onPageChange(currentPage + 1)}
                            disabled={currentPage >= totalPages}
                        >
                            <span className="sr-only">الصفحة التالية</span>
                            <ChevronLeft className="h-4 w-4" />
                        </Button>
                        <Button
                            variant="outline"
                            size="sm"
                            className="hidden h-9 w-9 p-0 lg:flex"
                            onClick={() => onPageChange(totalPages)}
                            disabled={currentPage >= totalPages}
                        >
                            <span className="sr-only">الصفحة الأخيرة</span>
                            <ChevronsLeft className="h-4 w-4" />
                        </Button>
                    </div>
                </div>
            </div>

            {/* Table */}
            <div className="rounded-lg border shadow-sm overflow-hidden">
                <Table>
                    <TableHeader>
                        <TableRow className="bg-muted/50 hover:bg-muted/50">
                            <TableHead className="text-right font-semibold h-12 w-[140px]">رقم التذكرة</TableHead>
                            <TableHead className="text-right font-semibold h-12">الموضوع</TableHead>
                            <TableHead className="text-right font-semibold h-12 w-[90px]">المصدر</TableHead>
                            <TableHead className="text-right font-semibold h-12 w-[140px]">اسم العميل</TableHead>
                            <TableHead className="text-right font-semibold h-12 w-[120px]">الأولوية</TableHead>
                            <TableHead className="text-right font-semibold h-12 w-[140px]">الحالة</TableHead>
                            <TableHead className="text-right font-semibold h-12 w-[140px]">الموظف</TableHead>
                            <TableHead className="text-right font-semibold h-12 w-[100px]">المنطقة</TableHead>
                            <TableHead className="text-right font-semibold h-12 w-[120px]">وقت SLA</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {loading ? (
                            // Loading skeletons
                            Array.from({ length: 5 }).map((_, idx) => (
                                <TableRow key={idx}>
                                    <TableCell className="h-20"><Skeleton className="h-4 w-24" /></TableCell>
                                    <TableCell className="h-20"><Skeleton className="h-4 w-full max-w-xs" /></TableCell>
                                    <TableCell className="h-20"><Skeleton className="h-4 w-32" /></TableCell>
                                    <TableCell className="h-20"><Skeleton className="h-6 w-16 mx-auto" /></TableCell>
                                    <TableCell className="h-20"><Skeleton className="h-6 w-20 mx-auto" /></TableCell>
                                    <TableCell className="h-20"><Skeleton className="h-4 w-24" /></TableCell>
                                    <TableCell className="h-20"><Skeleton className="h-4 w-16" /></TableCell>
                                    <TableCell className="h-20"><Skeleton className="h-4 w-20" /></TableCell>
                                </TableRow>
                            ))
                        ) : tickets.length === 0 ? (
                            // Empty state
                            <TableRow>
                                <TableCell colSpan={9} className="h-40 text-center">
                                    <div className="flex flex-col items-center justify-center text-muted-foreground">
                                        <Clock className="mb-3 h-10 w-10 opacity-50" />
                                        <p className="text-base font-medium">لا توجد تذاكر</p>
                                        <p className="text-sm mt-1">ستظهر التذاكر هنا عند إنشائها</p>
                                    </div>
                                </TableCell>
                            </TableRow>
                        ) : (
                            // Ticket rows
                            tickets.map((ticket) => {
                                const sla = getSlaStatus(ticket.sla_deadline, businessHours)
                                const statusCfg = statusConfig[ticket.status]
                                const StatusIcon = statusCfg?.icon || Clock
                                const priorityCfg = ticket.priority_name
                                    ? priorityConfig[ticket.priority_name.toLowerCase() as keyof typeof priorityConfig]
                                    : null

                                return (
                                    <TableRow
                                        key={ticket.id}
                                        className={cn(
                                            'cursor-pointer transition-all hover:bg-muted/40 border-b last:border-0',
                                            ticket.is_escalated && 'bg-destructive/5 hover:bg-destructive/10',
                                            sla?.bgColor
                                        )}
                                        onClick={() => handleRowClick(ticket.id)}
                                    >
                                        {/* Ticket Number */}
                                        <TableCell className="font-mono text-sm font-semibold py-4">
                                            <div className="flex items-center gap-2">
                                                <span className="text-primary">{ticket.ticket_number}</span>
                                                {ticket.is_escalated && (
                                                    <AlertTriangle className="h-4 w-4 text-destructive" />
                                                )}
                                            </div>
                                        </TableCell>

                                        {/* Subject */}
                                        <TableCell className="max-w-xs py-4">
                                            <div className="space-y-2">
                                                <div className="truncate font-medium text-base leading-snug" title={ticket.subject}>
                                                    {ticket.subject}
                                                </div>
                                                <div className="flex items-center gap-2 flex-wrap">
                                                    {priorityCfg && (
                                                        <Badge className={cn('text-xs px-2 py-0.5 font-medium', priorityCfg.color)}>
                                                            {priorityCfg.label}
                                                        </Badge>
                                                    )}
                                                    {ticket.category_name && (
                                                        <Badge variant="outline" className="text-xs px-2 py-0.5 bg-muted font-medium border-border">
                                                            {ticket.category_name}
                                                        </Badge>
                                                    )}
                                                </div>
                                            </div>
                                        </TableCell>

                                        {/* Source */}
                                        <TableCell className="py-4">
                                            {(() => {
                                                const src = sourceConfig[ticket.source || 'web']
                                                const SourceIcon = src?.icon || Globe
                                                return (
                                                    <div className="flex items-center gap-1.5" title={src?.label || ticket.source}>
                                                        <SourceIcon className={cn('h-4 w-4', src?.color || 'text-muted-foreground')} />
                                                        <span className="text-xs text-muted-foreground">{src?.label || ticket.source}</span>
                                                    </div>
                                                )
                                            })()}
                                        </TableCell>

                                        {/* Client Name */}
                                        <TableCell className="py-4">
                                            <div className="flex items-center gap-2.5">
                                                <div className="flex h-8 w-8 items-center justify-center rounded-full bg-muted">
                                                    <User className="h-4 w-4 text-muted-foreground" />
                                                </div>
                                                <span className="text-sm font-medium">
                                                    {ticket.requester_name || '-'}
                                                </span>
                                            </div>
                                        </TableCell>

                                        {/* Priority */}
                                        <TableCell className="py-4">
                                            {priorityCfg ? (
                                                <Badge className={cn('text-xs px-3 py-1 font-semibold', priorityCfg.color)}>
                                                    {priorityCfg.label}
                                                </Badge>
                                            ) : (
                                                <span className="text-sm text-muted-foreground">-</span>
                                            )}
                                        </TableCell>

                                        {/* Status */}
                                        <TableCell className="py-4">
                                            <div className={cn(
                                                'inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-semibold',
                                                statusCfg?.color
                                            )}>
                                                <StatusIcon className="h-3.5 w-3.5" />
                                                {statusCfg?.label}
                                            </div>
                                        </TableCell>

                                        {/* Agent */}
                                        <TableCell className="py-4">
                                            {ticket.assignee_id ? (
                                                <div className="flex items-center gap-2.5">
                                                    <div className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-primary/20 to-primary/10 text-sm font-bold text-primary ring-2 ring-primary/20">
                                                        {ticket.assignee_name?.charAt(0) || '?'}
                                                    </div>
                                                    <span className="text-sm font-medium">{ticket.assignee_name}</span>
                                                </div>
                                            ) : (
                                                <Badge variant="outline" className="border-border text-muted-foreground bg-muted font-medium px-2.5 py-1">
                                                    غير مسند
                                                </Badge>
                                            )}
                                        </TableCell>

                                        {/* District - NEW */}
                                        <TableCell className="py-4">
                                            {ticket.district_name ? (
                                                <Badge variant="outline" className="text-xs px-2 py-0.5 bg-primary/5 border-primary/20 font-medium">
                                                    {ticket.district_name}
                                                </Badge>
                                            ) : (
                                                <span className="text-sm text-muted-foreground">-</span>
                                            )}
                                        </TableCell>

                                        {/* SLA Time */}
                                        <TableCell className="py-4">
                                            {sla ? (
                                                <div className="flex flex-col gap-1">
                                                    <span className={cn('text-sm font-bold', sla.color)}>
                                                        {sla.label}
                                                    </span>
                                                    <span className="text-xs text-muted-foreground font-medium">
                                                        {formatSlaTime(ticket.sla_deadline, businessHours)}
                                                    </span>
                                                </div>
                                            ) : (
                                                <span className="text-sm text-muted-foreground">-</span>
                                            )}
                                        </TableCell>
                                    </TableRow>
                                )
                            })
                        )}
                    </TableBody>
                </Table>
            </div>

            {/* Bottom info */}
            {totalCount > 0 && (
                <div className="flex items-center justify-between px-2 text-sm text-muted-foreground bg-muted/20 rounded-lg py-2.5 px-4">
                    <span className="font-medium">إجمالي <span className="font-bold text-foreground">{totalCount}</span> تذكرة</span>
                    <span className="font-medium">
                        عرض {((currentPage - 1) * pageSize) + 1} - {Math.min(currentPage * pageSize, totalCount)} من {totalCount}
                    </span>
                </div>
            )}
        </div>
    )
}
