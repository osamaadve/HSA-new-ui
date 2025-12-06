/**
 * Enhanced Manager Analytics Page
 * 
 * Comprehensive analytics with charts and visualizations:
 * - KPI cards with trend indicators
 * - Interactive ticket volume charts
 * - Priority and status distribution
 * - Animated SLA compliance ring
 * - Sortable team performance table
 * - Date range picker and export
 */

'use client'

import { useState, useEffect, useMemo, useCallback } from 'react'
import { motion } from 'framer-motion'
import {
    TrendingUp, TrendingDown, Clock, CheckCircle2,
    AlertTriangle, BarChart3, PieChart as PieChartIcon,
    RefreshCw, Download, Users2, Target
} from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { DateRangePicker } from '@/components/analytics/date-range-picker'
import { BarChart } from '@/components/charts/bar-chart'
import { PieChart } from '@/components/charts/pie-chart'
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from '@/components/ui/table-primitives'
import { cn } from '@/lib/utils'

interface AnalyticsData {
    kpis: {
        total_tickets: number
        total_tickets_change: number
        avg_response_time: string
        response_time_change: number
        first_contact_resolution: number
        fcr_change: number
        csat_score: number
        csat_change: number
    }
    ticket_volume: Array<{
        date: string
        opened: number
        resolved: number
    }>
    priority_distribution: Array<{
        name: string
        value: number
        color: string
    }>
    status_distribution: Array<{
        name: string
        value: number
        color: string
    }>
    sla_compliance: {
        met: number
        breached: number
        percentage: number
    }
    team_performance: Array<{
        id: string
        name: string
        tickets_resolved: number
        avg_response_time: string
        csat_score: number
        fcr_rate: number
    }>
}

// Animation variants
const containerVariants = {
    hidden: { opacity: 0 },
    visible: { opacity: 1, transition: { staggerChildren: 0.1 } }
}

const itemVariants = {
    hidden: { opacity: 0, y: 20 },
    visible: { opacity: 1, y: 0 }
}

export default function ManagerAnalyticsPage() {
    const [data, setData] = useState<AnalyticsData | null>(null)
    const [loading, setLoading] = useState(true)
    const [refreshing, setRefreshing] = useState(false)
    const [dateRange, setDateRange] = useState<{ start: Date; end: Date }>({
        start: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000),
        end: new Date()
    })
    const [sortColumn, setSortColumn] = useState<string>('tickets_resolved')
    const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('desc')

    const loadAnalytics = useCallback(async (isRefresh = false) => {
        try {
            if (isRefresh) setRefreshing(true)
            else setLoading(true)

            const params = new URLSearchParams()
            params.set('from', dateRange.start.toISOString())
            params.set('to', dateRange.end.toISOString())

            const response = await fetch(`/api/manager/analytics?${params.toString()}`)
            if (!response.ok) throw new Error('Failed to load analytics')

            const result = await response.json()
            setData(result.data)
        } catch (error) {
            console.error('Error loading analytics:', error)
        } finally {
            setLoading(false)
            setRefreshing(false)
        }
    }, [dateRange])

    useEffect(() => {
        loadAnalytics()
    }, [loadAnalytics])

    // Auto-refresh every 5 minutes
    useEffect(() => {
        const interval = setInterval(() => loadAnalytics(true), 5 * 60 * 1000)
        return () => clearInterval(interval)
    }, [loadAnalytics])

    // Sort team performance
    const sortedTeamPerformance = useMemo(() => {
        if (!data?.team_performance) return []

        return [...data.team_performance].sort((a, b) => {
            let aVal: any = a[sortColumn as keyof typeof a]
            let bVal: any = b[sortColumn as keyof typeof b]

            // Handle string comparison for times
            if (sortColumn === 'avg_response_time') {
                aVal = aVal.replace(/[^0-9]/g, '')
                bVal = bVal.replace(/[^0-9]/g, '')
            }

            if (sortDirection === 'asc') {
                return aVal > bVal ? 1 : -1
            }
            return aVal < bVal ? 1 : -1
        })
    }, [data?.team_performance, sortColumn, sortDirection])

    const handleSort = (column: string) => {
        if (sortColumn === column) {
            setSortDirection(prev => prev === 'asc' ? 'desc' : 'asc')
        } else {
            setSortColumn(column)
            setSortDirection('desc')
        }
    }

    const handleExport = () => {
        if (!data) return

        const jsonStr = JSON.stringify(data, null, 2)
        const blob = new Blob([jsonStr], { type: 'application/json' })
        const url = URL.createObjectURL(blob)
        const a = document.createElement('a')
        a.href = url
        a.download = `analytics-${dateRange.from.toISOString().split('T')[0]}-${dateRange.to.toISOString().split('T')[0]}.json`
        a.click()
        URL.revokeObjectURL(url)
    }

    const TrendIndicator = ({ value }: { value: number }) => {
        const isPositive = value >= 0
        return (
            <span className={cn(
                'inline-flex items-center text-xs font-medium',
                isPositive ? 'text-emerald-600' : 'text-rose-600'
            )}>
                {isPositive ? <TrendingUp className="h-3 w-3" /> : <TrendingDown className="h-3 w-3" />}
                <span className="mr-1">{Math.abs(value)}%</span>
            </span>
        )
    }

    if (loading) {
        return (
            <div className="space-y-6 p-1">
                <div className="flex items-center justify-between">
                    <div>
                        <div className="h-8 w-48 animate-pulse rounded-lg bg-muted" />
                        <div className="mt-2 h-4 w-64 animate-pulse rounded bg-muted" />
                    </div>
                </div>
                <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
                    {[1, 2, 3, 4].map((i) => (
                        <Card key={i} className="h-28 animate-pulse bg-muted/50" />
                    ))}
                </div>
            </div>
        )
    }

    if (!data) return null

    return (
        <motion.div
            className="space-y-6 p-1"
            variants={containerVariants}
            initial="hidden"
            animate="visible"
        >
            {/* Header */}
            <motion.div
                className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between"
                variants={itemVariants}
            >
                <div>
                    <h1 className="text-3xl font-bold tracking-tight">التحليلات</h1>
                    <p className="text-muted-foreground">
                        تقارير شاملة عن أداء الفريق والتذاكر
                    </p>
                </div>
                <div className="flex items-center gap-2">
                    <DateRangePicker
                        value={dateRange}
                        onChange={(range) => range && setDateRange(range)}
                    />
                    <Button
                        variant="outline"
                        size="sm"
                        onClick={() => loadAnalytics(true)}
                        disabled={refreshing}
                    >
                        <RefreshCw className={cn('h-4 w-4', refreshing && 'animate-spin')} />
                    </Button>
                    <Button
                        variant="outline"
                        size="sm"
                        onClick={handleExport}
                    >
                        <Download className="h-4 w-4" />
                    </Button>
                </div>
            </motion.div>

            {/* KPI Cards */}
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
                <motion.div variants={itemVariants}>
                    <Card className="bg-gradient-to-br from-blue-500/10 to-transparent border-blue-200/50">
                        <CardContent className="p-4">
                            <div className="flex items-start justify-between">
                                <div>
                                    <p className="text-xs text-muted-foreground">إجمالي التذاكر</p>
                                    <p className="mt-1 text-2xl font-bold text-blue-600">{data.kpis?.total_tickets ?? 0}</p>
                                    <TrendIndicator value={data.kpis?.total_tickets_change ?? 0} />
                                </div>
                                <div className="rounded-xl bg-blue-100 p-3 dark:bg-blue-900/30">
                                    <BarChart3 className="h-4 w-4 text-blue-600" />
                                </div>
                            </div>
                        </CardContent>
                    </Card>
                </motion.div>

                <motion.div variants={itemVariants}>
                    <Card className="bg-gradient-to-br from-amber-500/10 to-transparent border-amber-200/50">
                        <CardContent className="p-4">
                            <div className="flex items-start justify-between">
                                <div>
                                    <p className="text-xs text-muted-foreground">متوسط وقت الاستجابة</p>
                                    <p className="mt-1 text-2xl font-bold text-amber-600">{data.kpis?.avg_response_time ?? '-'}</p>
                                    <TrendIndicator value={-(data.kpis?.response_time_change ?? 0)} />
                                </div>
                                <div className="rounded-xl bg-amber-100 p-3 dark:bg-amber-900/30">
                                    <Clock className="h-4 w-4 text-amber-600" />
                                </div>
                            </div>
                        </CardContent>
                    </Card>
                </motion.div>

                <motion.div variants={itemVariants}>
                    <Card className="bg-gradient-to-br from-emerald-500/10 to-transparent border-emerald-200/50">
                        <CardContent className="p-4">
                            <div className="flex items-start justify-between">
                                <div>
                                    <p className="text-xs text-muted-foreground">الحل من أول اتصال</p>
                                    <p className="mt-1 text-2xl font-bold text-emerald-600">{data.kpis?.first_contact_resolution ?? 0}%</p>
                                    <TrendIndicator value={data.kpis?.fcr_change ?? 0} />
                                </div>
                                <div className="rounded-xl bg-emerald-100 p-3 dark:bg-emerald-900/30">
                                    <Target className="h-4 w-4 text-emerald-600" />
                                </div>
                            </div>
                        </CardContent>
                    </Card>
                </motion.div>

                <motion.div variants={itemVariants}>
                    <Card className="bg-gradient-to-br from-purple-500/10 to-transparent border-purple-200/50">
                        <CardContent className="p-4">
                            <div className="flex items-start justify-between">
                                <div>
                                    <p className="text-xs text-muted-foreground">رضا العملاء</p>
                                    <p className="mt-1 text-2xl font-bold text-purple-600">{data.kpis?.csat_score ?? 0}</p>
                                    <TrendIndicator value={data.kpis?.csat_change ?? 0} />
                                </div>
                                <div className="rounded-xl bg-purple-100 p-3 dark:bg-purple-900/30">
                                    <CheckCircle2 className="h-4 w-4 text-purple-600" />
                                </div>
                            </div>
                        </CardContent>
                    </Card>
                </motion.div>
            </div>

            {/* Charts Row */}
            <div className="grid gap-6 lg:grid-cols-2">
                {/* Ticket Volume Chart */}
                <motion.div variants={itemVariants}>
                    <Card>
                        <CardHeader className="flex flex-row items-center justify-between">
                            <div className="flex items-center gap-2">
                                <div className="rounded-lg bg-primary/10 p-2">
                                    <BarChart3 className="h-4 w-4 text-primary" />
                                </div>
                                <CardTitle>حجم التذاكر</CardTitle>
                            </div>
                        </CardHeader>
                        <CardContent>
                            <BarChart
                                data={(data.ticket_volume || []).map(v => ({
                                    name: new Date(v.date).toLocaleDateString('ar-SA', { day: 'numeric', month: 'short' }),
                                    مفتوحة: v.opened,
                                    محلولة: v.resolved
                                }))}
                                xKey="name"
                                yKeys={[
                                    { key: 'مفتوحة', name: 'مفتوحة', color: '#3b82f6' },
                                    { key: 'محلولة', name: 'محلولة', color: '#10b981' }
                                ]}
                                height={250}
                                showCard={false}
                                showLegend={true}
                            />
                        </CardContent>
                    </Card>
                </motion.div>

                {/* SLA Compliance */}
                <motion.div variants={itemVariants}>
                    <Card>
                        <CardHeader className="flex flex-row items-center justify-between">
                            <div className="flex items-center gap-2">
                                <div className="rounded-lg bg-primary/10 p-2">
                                    <Target className="h-4 w-4 text-primary" />
                                </div>
                                <CardTitle>التزام SLA</CardTitle>
                            </div>
                        </CardHeader>
                        <CardContent>
                            <div className="flex items-center justify-center gap-8">
                                {/* SLA Ring */}
                                <div className="relative">
                                    <svg className="h-40 w-40 -rotate-90 transform">
                                        <circle
                                            cx="80"
                                            cy="80"
                                            r="70"
                                            stroke="currentColor"
                                            strokeWidth="12"
                                            fill="none"
                                            className="text-muted-foreground/20"
                                        />
                                        <motion.circle
                                            cx="80"
                                            cy="80"
                                            r="70"
                                            stroke={(data.sla_compliance?.percentage ?? 0) >= 90 ? '#10b981' : (data.sla_compliance?.percentage ?? 0) >= 70 ? '#f59e0b' : '#ef4444'}
                                            strokeWidth="12"
                                            fill="none"
                                            strokeDasharray={`${(data.sla_compliance?.percentage ?? 0) * 4.4} 440`}
                                            strokeLinecap="round"
                                            initial={{ strokeDasharray: '0 440' }}
                                            animate={{ strokeDasharray: `${(data.sla_compliance?.percentage ?? 0) * 4.4} 440` }}
                                            transition={{ duration: 1, ease: 'easeOut' }}
                                        />
                                    </svg>
                                    <div className="absolute inset-0 flex flex-col items-center justify-center">
                                        <motion.span
                                            className="text-3xl font-bold"
                                            initial={{ opacity: 0 }}
                                            animate={{ opacity: 1 }}
                                            transition={{ delay: 0.5 }}
                                        >
                                            {data.sla_compliance?.percentage ?? 0}%
                                        </motion.span>
                                        <span className="text-sm text-muted-foreground">نسبة الالتزام</span>
                                    </div>
                                </div>

                                {/* SLA Stats */}
                                <div className="space-y-4">
                                    <div className="flex items-center gap-3">
                                        <div className="h-3 w-3 rounded-full bg-emerald-500" />
                                        <div>
                                            <p className="text-sm text-muted-foreground">ملتزم</p>
                                            <p className="text-xl font-bold text-emerald-600">{data.sla_compliance?.met ?? 0}</p>
                                        </div>
                                    </div>
                                    <div className="flex items-center gap-3">
                                        <div className="h-3 w-3 rounded-full bg-rose-500" />
                                        <div>
                                            <p className="text-sm text-muted-foreground">خروقات</p>
                                            <p className="text-xl font-bold text-rose-600">{data.sla_compliance?.breached ?? 0}</p>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </CardContent>
                    </Card>
                </motion.div>
            </div>

            {/* Distribution Charts */}
            <div className="grid gap-6 lg:grid-cols-2">
                {/* Priority Distribution */}
                <motion.div variants={itemVariants}>
                    <Card>
                        <CardHeader>
                            <div className="flex items-center gap-2">
                                <div className="rounded-lg bg-primary/10 p-2">
                                    <AlertTriangle className="h-4 w-4 text-primary" />
                                </div>
                                <CardTitle>توزيع الأولويات</CardTitle>
                            </div>
                        </CardHeader>
                        <CardContent>
                            <PieChart
                                data={data.priority_distribution || []}
                                height={250}
                                showCard={false}
                                showLegend={true}
                            />
                        </CardContent>
                    </Card>
                </motion.div>

                {/* Status Distribution */}
                <motion.div variants={itemVariants}>
                    <Card>
                        <CardHeader>
                            <div className="flex items-center gap-2">
                                <div className="rounded-lg bg-primary/10 p-2">
                                    <PieChartIcon className="h-4 w-4 text-primary" />
                                </div>
                                <CardTitle>توزيع الحالات</CardTitle>
                            </div>
                        </CardHeader>
                        <CardContent>
                            <PieChart
                                data={data.status_distribution || []}
                                height={250}
                                showCard={false}
                                showLegend={true}
                            />
                        </CardContent>
                    </Card>
                </motion.div>
            </div>

            {/* Team Performance Table */}
            <motion.div variants={itemVariants}>
                <Card>
                    <CardHeader>
                        <div className="flex items-center gap-2">
                            <div className="rounded-lg bg-primary/10 p-2">
                                <Users2 className="h-4 w-4 text-primary" />
                            </div>
                            <CardTitle>أداء الفريق</CardTitle>
                        </div>
                    </CardHeader>
                    <CardContent>
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>الاسم</TableHead>
                                    <TableHead
                                        className="cursor-pointer hover:bg-muted/50"
                                        onClick={() => handleSort('tickets_resolved')}
                                    >
                                        تذاكر محلولة
                                        {sortColumn === 'tickets_resolved' && (sortDirection === 'desc' ? ' ↓' : ' ↑')}
                                    </TableHead>
                                    <TableHead
                                        className="cursor-pointer hover:bg-muted/50"
                                        onClick={() => handleSort('avg_response_time')}
                                    >
                                        متوسط الاستجابة
                                        {sortColumn === 'avg_response_time' && (sortDirection === 'desc' ? ' ↓' : ' ↑')}
                                    </TableHead>
                                    <TableHead
                                        className="cursor-pointer hover:bg-muted/50"
                                        onClick={() => handleSort('csat_score')}
                                    >
                                        رضا العملاء
                                        {sortColumn === 'csat_score' && (sortDirection === 'desc' ? ' ↓' : ' ↑')}
                                    </TableHead>
                                    <TableHead
                                        className="cursor-pointer hover:bg-muted/50"
                                        onClick={() => handleSort('fcr_rate')}
                                    >
                                        FCR
                                        {sortColumn === 'fcr_rate' && (sortDirection === 'desc' ? ' ↓' : ' ↑')}
                                    </TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {sortedTeamPerformance.map((member) => (
                                    <TableRow key={member.id}>
                                        <TableCell className="font-medium">{member.name}</TableCell>
                                        <TableCell>{member.tickets_resolved}</TableCell>
                                        <TableCell>{member.avg_response_time}</TableCell>
                                        <TableCell>
                                            <span className={cn(
                                                member.csat_score >= 4.5 ? 'text-emerald-600' :
                                                member.csat_score >= 4 ? 'text-amber-600' : 'text-rose-600'
                                            )}>
                                                {member.csat_score.toFixed(1)}
                                            </span>
                                        </TableCell>
                                        <TableCell>
                                            <span className={cn(
                                                member.fcr_rate >= 80 ? 'text-emerald-600' :
                                                member.fcr_rate >= 60 ? 'text-amber-600' : 'text-rose-600'
                                            )}>
                                                {member.fcr_rate}%
                                            </span>
                                        </TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    </CardContent>
                </Card>
            </motion.div>
        </motion.div>
    )
}
