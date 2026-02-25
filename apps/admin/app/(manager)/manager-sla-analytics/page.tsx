/**
 * SLA Compliance Analytics Dashboard
 * 
 * Comprehensive SLA performance analytics:
 * - Overall compliance rates
 * - Performance by priority
 * - Agent performance comparison
 * - Trend charts
 * - Extension request statistics
 */

'use client'

import { useState, useEffect } from 'react'
import { MotionDiv } from '@/components/lazy'
import {
    BarChart3, TrendingUp, TrendingDown, Clock, Users, Filter,
    RefreshCw, Loader2, CheckCircle2, XCircle, AlertTriangle,
    Calendar, Download, ChevronDown, Timer, MessageCircle
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Progress } from '@/components/ui/progress'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select'
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { useToast } from '@/components/ui/use-toast'
import { createSupabaseClient } from '@/lib/supabase'
import { cn } from '@/lib/utils'

interface ComplianceStats {
    total_tickets: number
    response_sla: {
        met: number
        breached: number
        pending: number
        no_sla: number
        compliance_rate: number
    }
    resolution_sla: {
        met: number
        breached: number
        pending: number
        no_sla: number
        compliance_rate: number
    }
    avg_response_time_minutes: number
    avg_resolution_time_minutes: number
}

interface PriorityPerformance {
    priority_id: string
    priority_name: string
    level: number
    color: string
    response_time_hours: number
    resolution_time_hours: number
    ticket_count: number
    response_met: number
    response_breached: number
    resolution_met: number
    resolution_breached: number
}

interface AgentPerformance {
    agent_id: string
    agent_name: string
    email: string
    avatar_url: string | null
    ticket_count: number
    resolved_count: number
    response_met: number
    response_breached: number
    resolution_met: number
    resolution_breached: number
    avg_response_minutes: number
    avg_resolution_minutes: number
}

interface ExtensionStats {
    total_requests: number
    by_status: {
        pending: number
        approved: number
        rejected: number
        cancelled: number
    }
    by_type: {
        response: number
        resolution: number
    }
    approval_rate: number
    avg_extension_hours: number
    avg_review_time_minutes: number
}

const DATE_RANGES = [
    { value: '7', label: 'آخر 7 أيام' },
    { value: '30', label: 'آخر 30 يوم' },
    { value: '90', label: 'آخر 90 يوم' },
    { value: '365', label: 'آخر سنة' },
]

export default function SLAAnalyticsPage() {
    const [loading, setLoading] = useState(true)
    const [dateRange, setDateRange] = useState('30')
    const [stats, setStats] = useState<ComplianceStats | null>(null)
    const [priorities, setPriorities] = useState<PriorityPerformance[]>([])
    const [agents, setAgents] = useState<AgentPerformance[]>([])
    const [extensionStats, setExtensionStats] = useState<ExtensionStats | null>(null)
    const { toast } = useToast()
    const supabase = createSupabaseClient()

    const getDateRange = () => {
        const endDate = new Date()
        const startDate = new Date()
        startDate.setDate(startDate.getDate() - parseInt(dateRange))
        return {
            start: startDate.toISOString().split('T')[0],
            end: endDate.toISOString().split('T')[0]
        }
    }

    const loadData = async () => {
        try {
            setLoading(true)
            const { start, end } = getDateRange()

            // Load all data in parallel
            const [statsRes, prioritiesRes, agentsRes, extensionsRes] = await Promise.all([
                supabase.rpc('get_sla_compliance_stats', { p_start_date: start, p_end_date: end }),
                supabase.rpc('get_sla_performance_by_priority', { p_start_date: start, p_end_date: end }),
                supabase.rpc('get_sla_performance_by_agent', { p_start_date: start, p_end_date: end }),
                supabase.rpc('get_extension_analytics', { p_start_date: start, p_end_date: end })
            ])

            if (statsRes.data?.success) {
                setStats(statsRes.data.stats)
            }
            if (prioritiesRes.data?.success) {
                setPriorities(prioritiesRes.data.priorities || [])
            }
            if (agentsRes.data?.success) {
                setAgents(agentsRes.data.agents || [])
            }
            if (extensionsRes.data?.success) {
                setExtensionStats(extensionsRes.data.stats)
            }

        } catch (error: unknown) {
            console.error('Failed to load analytics:', error)
            toast({
                title: 'خطأ',
                description: 'فشل في تحميل بيانات التحليلات',
                variant: 'destructive'
            })
        } finally {
            setLoading(false)
        }
    }

    useEffect(() => {
        loadData()
    }, [dateRange])

    const formatTime = (minutes: number | null) => {
        if (!minutes) return '-'
        if (minutes < 60) return `${Math.round(minutes)} دقيقة`
        const hours = Math.floor(minutes / 60)
        if (hours < 24) return `${hours} ساعة`
        const days = Math.floor(hours / 24)
        return `${days} يوم`
    }

    const getComplianceColor = (rate: number) => {
        if (rate >= 90) return 'text-emerald-600'
        if (rate >= 70) return 'text-amber-600'
        return 'text-red-600'
    }

    const getComplianceBg = (rate: number) => {
        if (rate >= 90) return 'bg-emerald-500'
        if (rate >= 70) return 'bg-amber-500'
        return 'bg-red-500'
    }

    if (loading) {
        return (
            <div className="flex items-center justify-center min-h-[400px]">
                <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
            </div>
        )
    }

    return (
        <MotionDiv
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="container mx-auto py-6 space-y-6"
        >
            {/* Header */}
            <div className="flex items-center justify-between">
                <div>
                    <h1 className="text-2xl font-bold flex items-center gap-2">
                        <BarChart3 className="h-6 w-6" />
                        تحليلات SLA
                    </h1>
                    <p className="text-muted-foreground mt-1">
                        متابعة أداء اتفاقيات مستوى الخدمة
                    </p>
                </div>
                <div className="flex items-center gap-2">
                    <Select value={dateRange} onValueChange={setDateRange}>
                        <SelectTrigger className="w-[160px]">
                            <Calendar className="h-4 w-4 ml-2" />
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                            {DATE_RANGES.map((range) => (
                                <SelectItem key={range.value} value={range.value}>
                                    {range.label}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                    <Button variant="outline" size="sm" onClick={loadData}>
                        <RefreshCw className="h-4 w-4" />
                    </Button>
                </div>
            </div>

            {/* Overview Cards */}
            {stats && (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                    {/* Total Tickets */}
                    <Card>
                        <CardContent className="pt-6">
                            <div className="flex items-center justify-between">
                                <div>
                                    <p className="text-sm text-muted-foreground">إجمالي التذاكر</p>
                                    <p className="text-3xl font-bold">{stats.total_tickets}</p>
                                </div>
                                <div className="h-12 w-12 rounded-full bg-blue-100 dark:bg-blue-950 flex items-center justify-center">
                                    <BarChart3 className="h-6 w-6 text-blue-600" />
                                </div>
                            </div>
                        </CardContent>
                    </Card>

                    {/* Response SLA */}
                    <Card>
                        <CardContent className="pt-6">
                            <div className="flex items-center justify-between mb-2">
                                <div>
                                    <p className="text-sm text-muted-foreground">نسبة التزام الاستجابة</p>
                                    <p className={cn("text-3xl font-bold", getComplianceColor(stats.response_sla.compliance_rate))}>
                                        {stats.response_sla.compliance_rate}%
                                    </p>
                                </div>
                                <div className="h-12 w-12 rounded-full bg-blue-100 dark:bg-blue-950 flex items-center justify-center">
                                    <MessageCircle className="h-6 w-6 text-blue-600" />
                                </div>
                            </div>
                            <Progress value={stats.response_sla.compliance_rate} className="h-2" />
                            <div className="flex justify-between text-xs text-muted-foreground mt-2">
                                <span className="text-emerald-600">{stats.response_sla.met} ملتزم</span>
                                <span className="text-red-600">{stats.response_sla.breached} متجاوز</span>
                            </div>
                        </CardContent>
                    </Card>

                    {/* Resolution SLA */}
                    <Card>
                        <CardContent className="pt-6">
                            <div className="flex items-center justify-between mb-2">
                                <div>
                                    <p className="text-sm text-muted-foreground">نسبة التزام الحل</p>
                                    <p className={cn("text-3xl font-bold", getComplianceColor(stats.resolution_sla.compliance_rate))}>
                                        {stats.resolution_sla.compliance_rate}%
                                    </p>
                                </div>
                                <div className="h-12 w-12 rounded-full bg-green-100 dark:bg-green-950 flex items-center justify-center">
                                    <Timer className="h-6 w-6 text-green-600" />
                                </div>
                            </div>
                            <Progress value={stats.resolution_sla.compliance_rate} className="h-2" />
                            <div className="flex justify-between text-xs text-muted-foreground mt-2">
                                <span className="text-emerald-600">{stats.resolution_sla.met} ملتزم</span>
                                <span className="text-red-600">{stats.resolution_sla.breached} متجاوز</span>
                            </div>
                        </CardContent>
                    </Card>

                    {/* Average Times */}
                    <Card>
                        <CardContent className="pt-6">
                            <p className="text-sm text-muted-foreground mb-3">متوسط الأوقات</p>
                            <div className="space-y-2">
                                <div className="flex items-center justify-between">
                                    <span className="text-sm flex items-center gap-1">
                                        <MessageCircle className="h-3 w-3 text-blue-500" />
                                        الاستجابة
                                    </span>
                                    <span className="font-medium">{formatTime(stats.avg_response_time_minutes)}</span>
                                </div>
                                <div className="flex items-center justify-between">
                                    <span className="text-sm flex items-center gap-1">
                                        <Timer className="h-3 w-3 text-green-500" />
                                        الحل
                                    </span>
                                    <span className="font-medium">{formatTime(stats.avg_resolution_time_minutes)}</span>
                                </div>
                            </div>
                        </CardContent>
                    </Card>
                </div>
            )}

            <Tabs defaultValue="priorities" className="space-y-6">
                <TabsList>
                    <TabsTrigger value="priorities" className="gap-2">
                        <AlertTriangle className="h-4 w-4" />
                        حسب الأولوية
                    </TabsTrigger>
                    <TabsTrigger value="agents" className="gap-2">
                        <Users className="h-4 w-4" />
                        حسب الموظف
                    </TabsTrigger>
                    <TabsTrigger value="extensions" className="gap-2">
                        <Clock className="h-4 w-4" />
                        طلبات التمديد
                    </TabsTrigger>
                </TabsList>

                {/* Priorities Tab */}
                <TabsContent value="priorities">
                    <Card>
                        <CardHeader>
                            <CardTitle>أداء SLA حسب الأولوية</CardTitle>
                            <CardDescription>مقارنة أداء كل مستوى أولوية</CardDescription>
                        </CardHeader>
                        <CardContent>
                            <div className="space-y-4">
                                {priorities.map((priority) => {
                                    const responseTotal = priority.response_met + priority.response_breached
                                    const resolutionTotal = priority.resolution_met + priority.resolution_breached
                                    const responseRate = responseTotal > 0 
                                        ? Math.round((priority.response_met / responseTotal) * 100) 
                                        : 0
                                    const resolutionRate = resolutionTotal > 0 
                                        ? Math.round((priority.resolution_met / resolutionTotal) * 100) 
                                        : 0

                                    return (
                                        <div key={priority.priority_id} className="p-4 border rounded-lg">
                                            <div className="flex items-center justify-between mb-4">
                                                <div className="flex items-center gap-3">
                                                    <div
                                                        className="w-4 h-4 rounded-full"
                                                        style={{ backgroundColor: priority.color || '#6b7280' }}
                                                    />
                                                    <div>
                                                        <div className="font-medium">{priority.priority_name}</div>
                                                        <div className="text-sm text-muted-foreground">
                                                            {priority.ticket_count} تذكرة
                                                        </div>
                                                    </div>
                                                </div>
                                                <div className="text-sm text-muted-foreground">
                                                    استجابة: {priority.response_time_hours}س | حل: {priority.resolution_time_hours}س
                                                </div>
                                            </div>
                                            
                                            <div className="grid grid-cols-2 gap-4">
                                                <div>
                                                    <div className="flex items-center justify-between text-sm mb-1">
                                                        <span className="flex items-center gap-1">
                                                            <MessageCircle className="h-3 w-3 text-blue-500" />
                                                            الاستجابة
                                                        </span>
                                                        <span className={getComplianceColor(responseRate)}>{responseRate}%</span>
                                                    </div>
                                                    <Progress value={responseRate} className="h-2" />
                                                    <div className="flex justify-between text-xs text-muted-foreground mt-1">
                                                        <span>{priority.response_met} ملتزم</span>
                                                        <span>{priority.response_breached} متجاوز</span>
                                                    </div>
                                                </div>
                                                <div>
                                                    <div className="flex items-center justify-between text-sm mb-1">
                                                        <span className="flex items-center gap-1">
                                                            <Timer className="h-3 w-3 text-green-500" />
                                                            الحل
                                                        </span>
                                                        <span className={getComplianceColor(resolutionRate)}>{resolutionRate}%</span>
                                                    </div>
                                                    <Progress value={resolutionRate} className="h-2" />
                                                    <div className="flex justify-between text-xs text-muted-foreground mt-1">
                                                        <span>{priority.resolution_met} ملتزم</span>
                                                        <span>{priority.resolution_breached} متجاوز</span>
                                                    </div>
                                                </div>
                                            </div>
                                        </div>
                                    )
                                })}

                                {priorities.length === 0 && (
                                    <div className="text-center py-8 text-muted-foreground">
                                        <AlertTriangle className="h-8 w-8 mx-auto mb-2 opacity-50" />
                                        <p>لا توجد بيانات للفترة المحددة</p>
                                    </div>
                                )}
                            </div>
                        </CardContent>
                    </Card>
                </TabsContent>

                {/* Agents Tab */}
                <TabsContent value="agents">
                    <Card>
                        <CardHeader>
                            <CardTitle>أداء SLA حسب الموظف</CardTitle>
                            <CardDescription>مقارنة أداء كل موظف دعم</CardDescription>
                        </CardHeader>
                        <CardContent>
                            <div className="space-y-4">
                                {agents.map((agent) => {
                                    const responseTotal = agent.response_met + agent.response_breached
                                    const resolutionTotal = agent.resolution_met + agent.resolution_breached
                                    const responseRate = responseTotal > 0 
                                        ? Math.round((agent.response_met / responseTotal) * 100) 
                                        : 0
                                    const resolutionRate = resolutionTotal > 0 
                                        ? Math.round((agent.resolution_met / resolutionTotal) * 100) 
                                        : 0

                                    return (
                                        <div key={agent.agent_id} className="p-4 border rounded-lg">
                                            <div className="flex items-center justify-between mb-4">
                                                <div className="flex items-center gap-3">
                                                    <Avatar className="h-10 w-10">
                                                        <AvatarImage src={agent.avatar_url || undefined} />
                                                        <AvatarFallback>{agent.agent_name?.charAt(0)}</AvatarFallback>
                                                    </Avatar>
                                                    <div>
                                                        <div className="font-medium">{agent.agent_name}</div>
                                                        <div className="text-sm text-muted-foreground">
                                                            {agent.ticket_count} تذكرة | {agent.resolved_count} محلولة
                                                        </div>
                                                    </div>
                                                </div>
                                                <div className="text-sm text-muted-foreground text-left">
                                                    <div>متوسط الاستجابة: {formatTime(agent.avg_response_minutes)}</div>
                                                    <div>متوسط الحل: {formatTime(agent.avg_resolution_minutes)}</div>
                                                </div>
                                            </div>
                                            
                                            <div className="grid grid-cols-2 gap-4">
                                                <div>
                                                    <div className="flex items-center justify-between text-sm mb-1">
                                                        <span className="flex items-center gap-1">
                                                            <MessageCircle className="h-3 w-3 text-blue-500" />
                                                            الاستجابة
                                                        </span>
                                                        <span className={getComplianceColor(responseRate)}>{responseRate}%</span>
                                                    </div>
                                                    <Progress value={responseRate} className="h-2" />
                                                </div>
                                                <div>
                                                    <div className="flex items-center justify-between text-sm mb-1">
                                                        <span className="flex items-center gap-1">
                                                            <Timer className="h-3 w-3 text-green-500" />
                                                            الحل
                                                        </span>
                                                        <span className={getComplianceColor(resolutionRate)}>{resolutionRate}%</span>
                                                    </div>
                                                    <Progress value={resolutionRate} className="h-2" />
                                                </div>
                                            </div>
                                        </div>
                                    )
                                })}

                                {agents.length === 0 && (
                                    <div className="text-center py-8 text-muted-foreground">
                                        <Users className="h-8 w-8 mx-auto mb-2 opacity-50" />
                                        <p>لا توجد بيانات للفترة المحددة</p>
                                    </div>
                                )}
                            </div>
                        </CardContent>
                    </Card>
                </TabsContent>

                {/* Extensions Tab */}
                <TabsContent value="extensions">
                    {extensionStats && (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                            <Card>
                                <CardHeader>
                                    <CardTitle>إحصائيات طلبات التمديد</CardTitle>
                                </CardHeader>
                                <CardContent className="space-y-4">
                                    <div className="flex items-center justify-between p-3 bg-muted/50 rounded-lg">
                                        <span>إجمالي الطلبات</span>
                                        <span className="font-bold text-xl">{extensionStats.total_requests}</span>
                                    </div>
                                    
                                    <div className="grid grid-cols-2 gap-3">
                                        <div className="p-3 bg-emerald-50 dark:bg-emerald-950/20 rounded-lg">
                                            <div className="text-emerald-600 text-sm">موافق عليها</div>
                                            <div className="font-bold text-xl">{extensionStats.by_status.approved}</div>
                                        </div>
                                        <div className="p-3 bg-red-50 dark:bg-red-950/20 rounded-lg">
                                            <div className="text-red-600 text-sm">مرفوضة</div>
                                            <div className="font-bold text-xl">{extensionStats.by_status.rejected}</div>
                                        </div>
                                        <div className="p-3 bg-amber-50 dark:bg-amber-950/20 rounded-lg">
                                            <div className="text-amber-600 text-sm">معلقة</div>
                                            <div className="font-bold text-xl">{extensionStats.by_status.pending}</div>
                                        </div>
                                        <div className="p-3 bg-gray-50 dark:bg-gray-950/20 rounded-lg">
                                            <div className="text-gray-600 text-sm">ملغاة</div>
                                            <div className="font-bold text-xl">{extensionStats.by_status.cancelled}</div>
                                        </div>
                                    </div>
                                </CardContent>
                            </Card>

                            <Card>
                                <CardHeader>
                                    <CardTitle>معدلات الأداء</CardTitle>
                                </CardHeader>
                                <CardContent className="space-y-4">
                                    <div className="p-4 border rounded-lg">
                                        <div className="flex items-center justify-between mb-2">
                                            <span className="text-sm text-muted-foreground">نسبة الموافقة</span>
                                            <span className={cn("font-bold text-xl", getComplianceColor(extensionStats.approval_rate))}>
                                                {extensionStats.approval_rate}%
                                            </span>
                                        </div>
                                        <Progress value={extensionStats.approval_rate} className="h-2" />
                                    </div>

                                    <div className="grid grid-cols-2 gap-4">
                                        <div className="p-3 border rounded-lg">
                                            <div className="text-sm text-muted-foreground mb-1">متوسط ساعات التمديد</div>
                                            <div className="font-bold text-lg">{extensionStats.avg_extension_hours || 0} ساعة</div>
                                        </div>
                                        <div className="p-3 border rounded-lg">
                                            <div className="text-sm text-muted-foreground mb-1">متوسط وقت المراجعة</div>
                                            <div className="font-bold text-lg">{formatTime(extensionStats.avg_review_time_minutes)}</div>
                                        </div>
                                    </div>

                                    <div className="p-4 border rounded-lg">
                                        <div className="text-sm text-muted-foreground mb-3">حسب النوع</div>
                                        <div className="grid grid-cols-2 gap-4">
                                            <div className="flex items-center gap-2">
                                                <MessageCircle className="h-4 w-4 text-blue-500" />
                                                <span>الاستجابة: {extensionStats.by_type.response}</span>
                                            </div>
                                            <div className="flex items-center gap-2">
                                                <Timer className="h-4 w-4 text-green-500" />
                                                <span>الحل: {extensionStats.by_type.resolution}</span>
                                            </div>
                                        </div>
                                    </div>
                                </CardContent>
                            </Card>
                        </div>
                    )}
                </TabsContent>
            </Tabs>
        </MotionDiv>
    )
}
