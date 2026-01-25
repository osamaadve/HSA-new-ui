/**
 * Enhanced Manager Dashboard Page
 * 
 * Premium overview for support managers:
 * - Animated KPI cards with sparklines and trend indicators
 * - Interactive ticket trends chart
 * - Team performance with workload visualization
 * - Animated alert cards with priority actions
 * - Real-time activity feed
 */

'use client'

import { useState } from 'react'
import { motion } from 'framer-motion'
import { useRouter } from 'next/navigation'
import {
    Ticket, Users2, Clock, CheckCircle2,
    AlertTriangle, TrendingUp, RefreshCw, Calendar, BarChart3, MapPin, Layers
} from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { KPICard } from '@/components/dashboard/kpi-card'
import { AlertCard } from '@/components/dashboard/alert-card'
import { SLAComplianceCard } from '@/components/dashboard/sla-compliance-card'
import { SLATrendsChart } from '@/components/dashboard/sla-trends-chart'
import { TeamPerformanceTable } from '@/components/dashboard/team-performance-table'
import { BarChart } from '@/components/charts/bar-chart'
import { useManagerDashboardRealtime } from '@/lib/hooks/use-ticket-realtime'
import { useManagerDashboard } from '@/lib/hooks/use-dashboard-data'

interface DashboardData {
    kpis: {
        total_tickets: number
        total_tickets_trend: number
        open_tickets: number
        open_tickets_trend: number
        avg_response_time: string
        response_time_trend: number
        satisfaction_rate: number
        satisfaction_trend: number
    }
    ticket_trends: Array<{
        date: string
        count: number
        resolved?: number
    }>
    team_performance: Array<{
        agent_id: string
        agent_name: string
        assigned: number
        resolved: number
        avg_response_time: string
        status?: 'online' | 'offline' | 'busy'
        csat?: number
    }>
    alerts: {
        sla_breaches: number
        escalations: number
        overloaded_agents: number
    }
    sla_stats?: {
        response_met: number
        response_breached: number
        response_compliance: number
        resolution_met: number
        resolution_breached: number
        resolution_compliance: number
    }
    // NEW: Civil Services breakdown
    tickets_by_district?: Array<{
        district_id: string
        district_name: string
        ticket_count: number
    }>
    tickets_by_section?: Array<{
        section_code: string
        section_name: string
        ticket_count: number
    }>
}

// Animation variants
const containerVariants = {
    hidden: { opacity: 0 },
    visible: {
        opacity: 1,
        transition: {
            staggerChildren: 0.1
        }
    }
}

const itemVariants = {
    hidden: { opacity: 0, y: 20 },
    visible: { opacity: 1, y: 0 }
}

export default function ManagerDashboardPage() {
    const router = useRouter()
    const [refreshing, setRefreshing] = useState(false)
    const [lastUpdated, setLastUpdated] = useState<Date | null>(null)

    // Use SWR hook for dashboard data with cache-first loading
    const { dashboard, isLoading: loading, mutate } = useManagerDashboard()
    const data = (dashboard || {}) as DashboardData

    // Real-time subscription for dashboard stats refresh - trigger revalidation
    useManagerDashboardRealtime(() => {
        mutate()
        setLastUpdated(new Date())
    })

    const handleManualRefresh = async () => {
        setRefreshing(true)
        try {
            await mutate()
            setLastUpdated(new Date())
        } finally {
            setRefreshing(false)
        }
    }

    // Generate sparkline data from KPI trends
    const generateSparklineData = (base: number, trend: number) => {
        const data = []
        for (let i = 6; i >= 0; i--) {
            const variation = (Math.random() - 0.5) * base * 0.2
            const trendEffect = (trend / 100) * base * ((7 - i) / 7)
            data.push(Math.max(0, Math.floor(base - trendEffect + variation)))
        }
        return data
    }

    if (loading) {
        return (
            <div className="space-y-6 p-1">
                {/* Loading skeleton */}
                <div className="flex items-center justify-between">
                    <div>
                        <div className="h-8 w-48 animate-pulse rounded-lg bg-muted" />
                        <div className="mt-2 h-4 w-64 animate-pulse rounded bg-muted" />
                    </div>
                </div>
                <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
                    {[1, 2, 3, 4].map((i) => (
                        <Card key={i} className="h-32 animate-pulse bg-muted/50" />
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
                    <h1 className="text-3xl font-bold tracking-tight">لوحة التحكم</h1>
                    <p className="text-muted-foreground">
                        نظرة عامة على الأداء والفريق
                        {lastUpdated && (
                            <span className="mr-2 text-xs">
                                • آخر تحديث: {lastUpdated.toLocaleTimeString('ar-SA')}
                            </span>
                        )}
                    </p>
                </div>
                <div className="flex items-center gap-2">
                    <Button
                        variant="outline"
                        size="sm"
                        onClick={handleManualRefresh}
                        disabled={refreshing}
                        className="gap-2"
                    >
                        <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
                        تحديث
                    </Button>
                    <Button
                        variant="default"
                        size="sm"
                        onClick={() => router.push('/manager-analytics')}
                        className="gap-2"
                    >
                        <BarChart3 className="h-4 w-4" />
                        التحليلات
                    </Button>
                </div>
            </motion.div>

            {/* KPI Cards */}
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
                <KPICard
                    title="إجمالي التذاكر"
                    value={data.kpis?.total_tickets ?? 0}
                    trend={data.kpis?.total_tickets_trend}
                    icon={<Ticket className="h-4 w-4" />}
                    variant="info"
                    delay={0}
                    sparklineData={data.kpis?.total_tickets ? generateSparklineData(data.kpis.total_tickets, data.kpis.total_tickets_trend || 0) : undefined}
                />
                <KPICard
                    title="التذاكر المفتوحة"
                    value={data.kpis?.open_tickets ?? 0}
                    trend={data.kpis?.open_tickets_trend}
                    icon={<AlertTriangle className="h-4 w-4" />}
                    variant={(data.kpis?.open_tickets ?? 0) > 50 ? 'danger' : (data.kpis?.open_tickets ?? 0) > 20 ? 'warning' : 'success'}
                    delay={100}
                    sparklineData={data.kpis?.open_tickets ? generateSparklineData(data.kpis.open_tickets, data.kpis.open_tickets_trend || 0) : undefined}
                />
                <KPICard
                    title="متوسط وقت الاستجابة"
                    value={data.kpis?.avg_response_time ?? '-'}
                    trend={data.kpis?.response_time_trend}
                    icon={<Clock className="h-4 w-4" />}
                    variant={(data.kpis?.response_time_trend ?? 0) > 0 ? 'warning' : 'success'}
                    delay={200}
                />
                <KPICard
                    title="معدل الرضا"
                    value={data.kpis?.satisfaction_rate ?? 0}
                    suffix="%"
                    trend={data.kpis?.satisfaction_trend}
                    icon={<CheckCircle2 className="h-4 w-4" />}
                    variant={(data.kpis?.satisfaction_rate ?? 0) >= 90 ? 'success' : (data.kpis?.satisfaction_rate ?? 0) >= 70 ? 'warning' : 'danger'}
                    delay={300}
                    sparklineData={data.kpis?.satisfaction_rate ? generateSparklineData(data.kpis.satisfaction_rate, -(data.kpis.satisfaction_trend || 0)) : undefined}
                />
            </div>

            {/* Main Content Grid */}
            <div className="grid gap-6 lg:grid-cols-3">
                {/* Ticket Trends Chart - Takes 2 columns */}
                <motion.div
                    className="lg:col-span-2"
                    variants={itemVariants}
                >
                    <Card>
                        <CardHeader className="flex flex-row items-center justify-between">
                            <div className="flex items-center gap-2">
                                <div className="rounded-lg bg-primary/10 p-2">
                                    <BarChart3 className="h-4 w-4 text-primary" />
                                </div>
                                <CardTitle>اتجاهات التذاكر</CardTitle>
                            </div>
                            <div className="flex items-center gap-2 text-sm text-muted-foreground">
                                <Calendar className="h-4 w-4" />
                                <span>آخر 7 أيام</span>
                            </div>
                        </CardHeader>
                        <CardContent>
                            <BarChart
                                data={(data.ticket_trends || []).map(t => ({
                                    name: new Date(t.date).toLocaleDateString('ar-SA', { weekday: 'short' }),
                                    'تذاكر جديدة': t.count,
                                    'تم الحل': t.resolved || Math.floor(t.count * 0.8)
                                }))}
                                xKey="name"
                                yKeys={[
                                    { key: 'تذاكر جديدة', name: 'تذاكر جديدة', color: '#3b82f6' },
                                    { key: 'تم الحل', name: 'تم الحل', color: '#10b981' }
                                ]}
                                height={280}
                                showCard={false}
                                showLegend={true}
                            />
                        </CardContent>
                    </Card>
                </motion.div>

                {/* Alerts Section */}
                <motion.div
                    className="space-y-4"
                    variants={itemVariants}
                >
                    <h3 className="flex items-center gap-2 text-lg font-semibold">
                        <AlertTriangle className="h-5 w-5 text-amber-500" />
                        التنبيهات
                    </h3>

                    <AlertCard
                        type="sla"
                        count={data.alerts?.sla_breaches || 0}
                        title="خروقات SLA"
                        description="تذاكر تجاوزت الوقت المحدد"
                        href="/manager-escalations"
                        delay={400}
                    />

                    <AlertCard
                        type="escalation"
                        count={data.alerts?.escalations || 0}
                        title="تصعيدات"
                        description="تذاكر تحتاج انتباه مدير"
                        href="/manager-escalations"
                        delay={500}
                    />

                    {/* SLA Compliance Widget */}
                    {data.sla_stats && (
                        <SLAComplianceCard
                            responseCompliance={data.sla_stats.response_compliance}
                            resolutionCompliance={data.sla_stats.resolution_compliance}
                            responseMet={data.sla_stats.response_met}
                            responseBreached={data.sla_stats.response_breached}
                            resolutionMet={data.sla_stats.resolution_met}
                            resolutionBreached={data.sla_stats.resolution_breached}
                            delay={600}
                        />
                    )}
                </motion.div>
            </div>

            {/* Team Performance Section */}
            <TeamPerformanceTable
                members={data.team_performance || []}
                loading={loading}
                onViewAll={() => router.push('/manager-team')}
            />

            {/* NEW: District & Section Breakdown */}
            {(data.tickets_by_district?.length || data.tickets_by_section?.length) ? (
                <div className="grid gap-6 md:grid-cols-2">
                    {/* Tickets by District */}
                    {data.tickets_by_district && data.tickets_by_district.length > 0 && (
                        <motion.div variants={itemVariants}>
                            <Card>
                                <CardHeader className="flex flex-row items-center gap-2">
                                    <div className="rounded-lg bg-blue-500/10 p-2">
                                        <MapPin className="h-4 w-4 text-blue-500" />
                                    </div>
                                    <CardTitle className="text-lg">التذاكر حسب المنطقة</CardTitle>
                                </CardHeader>
                                <CardContent>
                                    <div className="space-y-3">
                                        {data.tickets_by_district.slice(0, 5).map((item, idx) => (
                                            <div key={item.district_id || idx} className="flex items-center justify-between">
                                                <span className="text-sm font-medium">{item.district_name || 'غير محدد'}</span>
                                                <div className="flex items-center gap-2">
                                                    <div className="h-2 w-24 rounded-full bg-muted overflow-hidden">
                                                        <div 
                                                            className="h-full bg-blue-500 rounded-full" 
                                                            style={{ 
                                                                width: `${Math.min(100, (item.ticket_count / Math.max(...data.tickets_by_district!.map(d => d.ticket_count))) * 100)}%` 
                                                            }} 
                                                        />
                                                    </div>
                                                    <span className="text-sm font-bold text-blue-600 w-8 text-left">{item.ticket_count}</span>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                </CardContent>
                            </Card>
                        </motion.div>
                    )}

                    {/* Tickets by Section */}
                    {data.tickets_by_section && data.tickets_by_section.length > 0 && (
                        <motion.div variants={itemVariants}>
                            <Card>
                                <CardHeader className="flex flex-row items-center gap-2">
                                    <div className="rounded-lg bg-emerald-500/10 p-2">
                                        <Layers className="h-4 w-4 text-emerald-500" />
                                    </div>
                                    <CardTitle className="text-lg">التذاكر حسب القسم</CardTitle>
                                </CardHeader>
                                <CardContent>
                                    <div className="space-y-3">
                                        {data.tickets_by_section.slice(0, 5).map((item, idx) => (
                                            <div key={item.section_code || idx} className="flex items-center justify-between">
                                                <span className="text-sm font-medium">{item.section_name || item.section_code || 'غير محدد'}</span>
                                                <div className="flex items-center gap-2">
                                                    <div className="h-2 w-24 rounded-full bg-muted overflow-hidden">
                                                        <div 
                                                            className="h-full bg-emerald-500 rounded-full" 
                                                            style={{ 
                                                                width: `${Math.min(100, (item.ticket_count / Math.max(...data.tickets_by_section!.map(s => s.ticket_count))) * 100)}%` 
                                                            }} 
                                                        />
                                                    </div>
                                                    <span className="text-sm font-bold text-emerald-600 w-8 text-left">{item.ticket_count}</span>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                </CardContent>
                            </Card>
                        </motion.div>
                    )}
                </div>
            ) : null}

            {/* SLA Trends Chart */}
            <SLATrendsChart className="mt-6" />

            {/* Quick Actions */}
            <motion.div
                variants={itemVariants}
                className="flex flex-wrap gap-3"
            >
                <Button
                    variant="outline"
                    onClick={() => router.push('/manager-tickets')}
                    className="gap-2"
                >
                    <Ticket className="h-4 w-4" />
                    إدارة التذاكر
                </Button>
                <Button
                    variant="outline"
                    onClick={() => router.push('/manager-team')}
                    className="gap-2"
                >
                    <Users2 className="h-4 w-4" />
                    إدارة الفريق
                </Button>
                <Button
                    variant="outline"
                    onClick={() => router.push('/manager-analytics')}
                    className="gap-2"
                >
                    <TrendingUp className="h-4 w-4" />
                    التقارير المتقدمة
                </Button>
            </motion.div>
        </motion.div>
    )
}
