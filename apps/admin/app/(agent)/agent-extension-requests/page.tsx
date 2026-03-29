'use client'

import { useState, useEffect, useMemo } from 'react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useToast } from '@/components/ui/use-toast'
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select'
import {
    Collapsible,
    CollapsibleContent,
    CollapsibleTrigger,
} from '@/components/ui/collapsible'
import {
    Clock,
    CheckCircle2,
    XCircle,
    AlertCircle,
    RefreshCw,
    User,
    Calendar,
    FileText,
    Search,
    Filter,
    ChevronDown,
    X,
    Loader2,
    Trash2
} from 'lucide-react'
import { createSupabaseClient } from '@/lib/supabase'
import { SLAExtensionRequest } from '@/lib/types/ticket'
import { cn } from '@/lib/utils'
import { useRouter } from 'next/navigation'
import { useAuth } from '@/app/providers'

// Date filter presets
const DATE_PRESETS = [
    { value: 'today', label: 'اليوم' },
    { value: 'week', label: 'آخر 7 أيام' },
    { value: 'month', label: 'آخر 30 يوم' },
    { value: 'quarter', label: 'آخر 3 أشهر' },
    { value: 'year', label: 'آخر سنة' },
    { value: 'custom', label: 'تاريخ مخصص' },
]

export default function AgentExtensionRequestsPage() {
    const router = useRouter()
    const { user } = useAuth()
    const [requests, setRequests] = useState<SLAExtensionRequest[]>([])
    const [loading, setLoading] = useState(true)
    const [activeTab, setActiveTab] = useState<string>('all')
    const [filtersOpen, setFiltersOpen] = useState(false)
    const [cancellingId, setCancellingId] = useState<string | null>(null)
    const supabase = createSupabaseClient()
    const { toast } = useToast()

    // Advanced Filter States
    const [searchQuery, setSearchQuery] = useState('')
    const [extensionType, setExtensionType] = useState<string>('all')
    const [datePreset, setDatePreset] = useState<string>('month')
    const [dateFrom, setDateFrom] = useState<string>('')
    const [dateTo, setDateTo] = useState<string>('')

    // Calculate date range from preset
    const getDateRange = () => {
        const now = new Date()
        let from: Date | null = null
        let to: Date = now

        switch (datePreset) {
            case 'today':
                from = new Date(now.setHours(0, 0, 0, 0))
                break
            case 'week':
                from = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000)
                break
            case 'month':
                from = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000)
                break
            case 'quarter':
                from = new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000)
                break
            case 'year':
                from = new Date(now.getTime() - 365 * 24 * 60 * 60 * 1000)
                break
            case 'custom':
                from = dateFrom ? new Date(dateFrom) : null
                to = dateTo ? new Date(dateTo) : now
                break
        }

        return { from, to }
    }

    const loadRequests = async () => {
        try {
            setLoading(true)

            const statusFilter = activeTab === 'all' ? null : activeTab

            const { data, error } = await supabase.rpc('get_extension_requests', {
                p_ticket_id: null,
                p_status: statusFilter,
                p_limit: 500, // Increased limit for filtering
                p_offset: 0
            })

            if (error) throw error

            if (data?.success) {
                setRequests(data.requests || [])
            }
        } catch (error) {
            console.error('Failed to load extension requests:', error)
        } finally {
            setLoading(false)
        }
    }

    const handleCancelRequest = async (extensionId: string) => {
        if (!confirm('هل أنت متأكد من إلغاء هذا الطلب؟')) return

        try {
            setCancellingId(extensionId)

            const { data, error } = await supabase.rpc('agent_cancel_extension', {
                p_extension_id: extensionId
            })

            if (error) throw error

            if (data?.success) {
                toast({
                    title: 'تم الإلغاء',
                    description: 'تم إلغاء طلب التمديد بنجاح',
                })
                loadRequests() // Reload to update list
            } else {
                throw new Error(data?.error || 'فشل في إلغاء الطلب')
            }
        } catch (error: unknown) {
            console.error('Failed to cancel request:', error)
            toast({
                title: 'خطأ',
                description: error instanceof Error ? error.message : 'فشل في إلغاء طلب التمديد',
                variant: 'destructive'
            })
        } finally {
            setCancellingId(null)
        }
    }

    useEffect(() => {
        loadRequests()
    }, [activeTab])

    // Filter requests based on all criteria
    const filteredRequests = useMemo(() => {
        const { from, to } = getDateRange()

        return requests.filter(request => {
            // IMPORTANT: Only show requests made by the current agent
            // This ensures each agent can only see their own extension requests
            if (user?.id && request.requester?.id !== user.id) {
                return false
            }

            // Date filter
            const requestDate = new Date(request.created_at)
            if (from && requestDate < from) return false
            if (to && requestDate > to) return false

            // Extension type filter
            if (extensionType !== 'all' && request.extension_type !== extensionType) {
                return false
            }

            // Search query (ticket number or reason)
            if (searchQuery.trim()) {
                const query = searchQuery.toLowerCase()
                const ticketNumber = (request as unknown as Record<string, string>).ticket_number?.toLowerCase() || ''
                const ticketId = request.ticket_id.toLowerCase()
                const reason = request.reason.toLowerCase()

                if (!ticketNumber.includes(query) &&
                    !ticketId.includes(query) &&
                    !reason.includes(query)) {
                    return false
                }
            }

            return true
        })
    }, [requests, searchQuery, extensionType, datePreset, dateFrom, dateTo, user?.id])

    // Stats based on filtered results
    const pendingCount = filteredRequests.filter(r => r.status === 'pending').length
    const approvedCount = filteredRequests.filter(r => r.status === 'approved').length
    const rejectedCount = filteredRequests.filter(r => r.status === 'rejected').length

    const clearFilters = () => {
        setSearchQuery('')
        setExtensionType('all')
        setDatePreset('month')
        setDateFrom('')
        setDateTo('')
    }

    const hasActiveFilters = searchQuery || extensionType !== 'all' || datePreset !== 'month'

    const formatDate = (dateStr: string) => {
        return new Date(dateStr).toLocaleString('ar-SA', {
            dateStyle: 'medium',
            timeStyle: 'short'
        })
    }

    const getStatusBadge = (status: string) => {
        switch (status) {
            case 'pending':
                return <Badge variant="outline" className="bg-warning/10 text-warning border-warning/30">قيد الانتظار</Badge>
            case 'approved':
                return <Badge variant="outline" className="bg-success/10 text-success border-success/30">موافق عليه</Badge>
            case 'rejected':
                return <Badge variant="outline" className="bg-destructive/10 text-destructive border-destructive/30">مرفوض</Badge>
            case 'cancelled':
                return <Badge variant="outline" className="bg-background text-foreground border-border">ملغي</Badge>
            default:
                return <Badge variant="outline">{status}</Badge>
        }
    }

    const getStatusIcon = (status: string) => {
        switch (status) {
            case 'pending':
                return <AlertCircle className="h-5 w-5 text-warning" />
            case 'approved':
                return <CheckCircle2 className="h-5 w-5 text-success" />
            case 'rejected':
                return <XCircle className="h-5 w-5 text-destructive" />
            case 'cancelled':
                return <XCircle className="h-5 w-5 text-gray-400" />
            default:
                return <Clock className="h-5 w-5" />
        }
    }

    return (
        <div className="container mx-auto p-6 space-y-6">
            {/* Header */}
            <div className="flex items-center justify-between">
                <div>
                    <h1 className="text-2xl font-bold flex items-center gap-2">
                        <Clock className="h-6 w-6" />
                        طلبات تمديد SLA
                    </h1>
                    <p className="text-muted-foreground mt-1">
                        تتبع حالة طلبات التمديد التي قدمتها
                    </p>
                </div>
                <Button variant="outline" onClick={loadRequests}>
                    <RefreshCw className="h-4 w-4 ml-2" />
                    تحديث
                </Button>
            </div>

            {/* Advanced Filters */}
            <Card>
                <Collapsible open={filtersOpen} onOpenChange={setFiltersOpen}>
                    <CollapsibleTrigger asChild>
                        <CardHeader className="cursor-pointer hover:bg-muted/50 transition-colors">
                            <div className="flex items-center justify-between">
                                <div className="flex items-center gap-2">
                                    <Filter className="h-4 w-4" />
                                    <CardTitle className="text-base">فلاتر البحث المتقدم</CardTitle>
                                    {hasActiveFilters && (
                                        <Badge variant="secondary" className="text-xs">
                                            فلاتر نشطة
                                        </Badge>
                                    )}
                                </div>
                                <ChevronDown className={cn(
                                    "h-4 w-4 transition-transform",
                                    filtersOpen && "rotate-180"
                                )} />
                            </div>
                        </CardHeader>
                    </CollapsibleTrigger>
                    <CollapsibleContent>
                        <CardContent className="pt-0 space-y-4">
                            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                                {/* Search */}
                                <div className="space-y-2">
                                    <Label>بحث</Label>
                                    <div className="relative">
                                        <Search className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                                        <Input
                                            placeholder="رقم التذكرة أو السبب..."
                                            value={searchQuery}
                                            onChange={(e) => setSearchQuery(e.target.value)}
                                            className="pr-9"
                                        />
                                    </div>
                                </div>

                                {/* Extension Type */}
                                <div className="space-y-2">
                                    <Label>نوع التمديد</Label>
                                    <Select value={extensionType} onValueChange={setExtensionType}>
                                        <SelectTrigger>
                                            <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="all">الكل</SelectItem>
                                            <SelectItem value="response">تمديد الرد</SelectItem>
                                            <SelectItem value="resolution">تمديد الحل</SelectItem>
                                        </SelectContent>
                                    </Select>
                                </div>

                                {/* Date Preset */}
                                <div className="space-y-2">
                                    <Label>الفترة الزمنية</Label>
                                    <Select value={datePreset} onValueChange={setDatePreset}>
                                        <SelectTrigger>
                                            <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent>
                                            {DATE_PRESETS.map(preset => (
                                                <SelectItem key={preset.value} value={preset.value}>
                                                    {preset.label}
                                                </SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                </div>

                                {/* Clear Filters */}
                                <div className="space-y-2">
                                    <Label className="invisible">إجراءات</Label>
                                    <Button
                                        variant="outline"
                                        onClick={clearFilters}
                                        disabled={!hasActiveFilters}
                                        className="w-full"
                                    >
                                        <X className="h-4 w-4 ml-2" />
                                        مسح الفلاتر
                                    </Button>
                                </div>
                            </div>

                            {/* Custom Date Range */}
                            {datePreset === 'custom' && (
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t">
                                    <div className="space-y-2">
                                        <Label>من تاريخ</Label>
                                        <Input
                                            type="date"
                                            value={dateFrom}
                                            onChange={(e) => setDateFrom(e.target.value)}
                                        />
                                    </div>
                                    <div className="space-y-2">
                                        <Label>إلى تاريخ</Label>
                                        <Input
                                            type="date"
                                            value={dateTo}
                                            onChange={(e) => setDateTo(e.target.value)}
                                        />
                                    </div>
                                </div>
                            )}

                            {/* Filter Summary */}
                            <div className="flex items-center gap-2 text-sm text-muted-foreground pt-2 border-t">
                                <span>النتائج:</span>
                                <Badge variant="outline">{filteredRequests.length} طلب</Badge>
                                <span>من أصل</span>
                                <Badge variant="outline">{requests.length} طلب</Badge>
                            </div>
                        </CardContent>
                    </CollapsibleContent>
                </Collapsible>
            </Card>

            {/* Stats Cards */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <Card>
                    <CardContent className="p-4">
                        <div className="flex items-center gap-3">
                            <div className="p-2 rounded-full bg-primary/10">
                                <Clock className="h-5 w-5 text-primary" />
                            </div>
                            <div>
                                <p className="text-2xl font-bold">{filteredRequests.length}</p>
                                <p className="text-sm text-muted-foreground">إجمالي الطلبات</p>
                            </div>
                        </div>
                    </CardContent>
                </Card>
                <Card>
                    <CardContent className="p-4">
                        <div className="flex items-center gap-3">
                            <div className="p-2 rounded-full bg-warning/10">
                                <AlertCircle className="h-5 w-5 text-warning" />
                            </div>
                            <div>
                                <p className="text-2xl font-bold">{pendingCount}</p>
                                <p className="text-sm text-muted-foreground">قيد الانتظار</p>
                            </div>
                        </div>
                    </CardContent>
                </Card>
                <Card>
                    <CardContent className="p-4">
                        <div className="flex items-center gap-3">
                            <div className="p-2 rounded-full bg-success/10">
                                <CheckCircle2 className="h-5 w-5 text-success" />
                            </div>
                            <div>
                                <p className="text-2xl font-bold">{approvedCount}</p>
                                <p className="text-sm text-muted-foreground">موافق عليها</p>
                            </div>
                        </div>
                    </CardContent>
                </Card>
                <Card>
                    <CardContent className="p-4">
                        <div className="flex items-center gap-3">
                            <div className="p-2 rounded-full bg-destructive/10">
                                <XCircle className="h-5 w-5 text-destructive" />
                            </div>
                            <div>
                                <p className="text-2xl font-bold">{rejectedCount}</p>
                                <p className="text-sm text-muted-foreground">مرفوضة</p>
                            </div>
                        </div>
                    </CardContent>
                </Card>
            </div>

            {/* Tabs & List */}
            <Card>
                <CardHeader>
                    <CardTitle className="text-lg">سجل الطلبات</CardTitle>
                    <CardDescription>جميع طلبات تمديد SLA التي قدمتها</CardDescription>
                </CardHeader>
                <CardContent>
                    <Tabs value={activeTab} onValueChange={setActiveTab}>
                        <TabsList className="mb-4">
                            <TabsTrigger value="all">الكل ({filteredRequests.length})</TabsTrigger>
                            <TabsTrigger value="pending">قيد الانتظار ({pendingCount})</TabsTrigger>
                            <TabsTrigger value="approved">موافق عليها ({approvedCount})</TabsTrigger>
                            <TabsTrigger value="rejected">مرفوضة ({rejectedCount})</TabsTrigger>
                        </TabsList>

                        <TabsContent value={activeTab}>
                            {loading ? (
                                <div className="flex justify-center py-12">
                                    <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
                                </div>
                            ) : filteredRequests.length === 0 ? (
                                <div className="text-center py-12 text-muted-foreground">
                                    <Clock className="h-12 w-12 mx-auto mb-3 opacity-50" />
                                    <p className="text-lg">لا توجد طلبات تمديد</p>
                                    <p className="text-sm mt-1">
                                        {hasActiveFilters
                                            ? 'جرب تعديل الفلاتر للحصول على نتائج أكثر'
                                            : 'يمكنك طلب تمديد SLA من صفحة تفاصيل التذكرة'
                                        }
                                    </p>
                                    {hasActiveFilters && (
                                        <Button
                                            variant="outline"
                                            onClick={clearFilters}
                                            className="mt-4"
                                        >
                                            <X className="h-4 w-4 ml-2" />
                                            مسح الفلاتر
                                        </Button>
                                    )}
                                </div>
                            ) : (
                                <div className="space-y-3">
                                    {filteredRequests.map((request) => (
                                        <div
                                            key={request.id}
                                            className={cn(
                                                "flex items-start gap-4 p-4 border rounded-lg transition-colors",
                                                request.status === 'pending'
                                                    ? "border-warning/30 bg-warning/10"
                                                    : "bg-muted/20"
                                            )}
                                        >
                                            <div className="mt-1">
                                                {getStatusIcon(request.status)}
                                            </div>

                                            <div className="flex-1 min-w-0">
                                                <div className="flex items-center gap-3 mb-2">
                                                    <Button
                                                        variant="link"
                                                        className="p-0 h-auto font-medium"
                                                        onClick={() => router.push(`/agent-tickets/${request.ticket_id}`)}
                                                    >
                                                        <FileText className="h-4 w-4 ml-1" />
                                                        التذكرة #{(request as unknown as Record<string, string>).ticket_number || request.ticket_id.slice(0, 8)}
                                                    </Button>
                                                    <Badge variant="secondary">
                                                        {request.extension_type === 'response' ? 'تمديد الرد' : 'تمديد الحل'}
                                                    </Badge>
                                                    <span className="text-sm font-medium text-primary">
                                                        +{request.extension_hours} ساعة
                                                    </span>
                                                    {getStatusBadge(request.status)}
                                                </div>

                                                <p className="text-sm text-muted-foreground mb-2">
                                                    <strong>السبب:</strong> {request.reason}
                                                </p>

                                                <div className="flex items-center gap-4 text-xs text-muted-foreground">
                                                    <span className="flex items-center gap-1">
                                                        <Calendar className="h-3 w-3" />
                                                        {formatDate(request.created_at)}
                                                    </span>
                                                    <span>
                                                        الموعد الأصلي: {formatDate(request.original_deadline)}
                                                    </span>
                                                    <span>
                                                        الموعد المطلوب: {formatDate(request.requested_deadline)}
                                                    </span>
                                                </div>

                                                {/* Cancel Button for Pending Requests */}
                                                {request.status === 'pending' && (
                                                    <div className="mt-3 pt-3 border-t">
                                                        <Button
                                                            variant="outline"
                                                            size="sm"
                                                            className="text-destructive hover:text-destructive hover:bg-destructive/10 border-destructive/30"
                                                            onClick={() => handleCancelRequest(request.id)}
                                                            disabled={cancellingId === request.id}
                                                        >
                                                            {cancellingId === request.id ? (
                                                                <Loader2 className="h-4 w-4 ml-2 animate-spin" />
                                                            ) : (
                                                                <Trash2 className="h-4 w-4 ml-2" />
                                                            )}
                                                            إلغاء الطلب
                                                        </Button>
                                                    </div>
                                                )}

                                                {request.status !== 'pending' && request.reviewer && (
                                                    <div className="mt-3 pt-3 border-t text-sm">
                                                        <div className="flex items-center gap-2">
                                                            <User className="h-4 w-4 text-muted-foreground" />
                                                            <span className="text-muted-foreground">
                                                                {request.status === 'approved' ? 'وافق عليه:' : 'رفضه:'}
                                                            </span>
                                                            <span className="font-medium">{request.reviewer.full_name}</span>
                                                            {request.reviewed_at && (
                                                                <span className="text-muted-foreground">
                                                                    - {formatDate(request.reviewed_at)}
                                                                </span>
                                                            )}
                                                        </div>
                                                        {request.review_notes && (
                                                            <p className="mt-2 text-muted-foreground italic bg-muted/50 p-2 rounded">
                                                                "{request.review_notes}"
                                                            </p>
                                                        )}
                                                    </div>
                                                )}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </TabsContent>
                    </Tabs>
                </CardContent>
            </Card>
        </div>
    )
}
