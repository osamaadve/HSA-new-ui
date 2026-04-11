'use client'

import { useState, useMemo, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import { MotionDiv, staggerContainerVariants, slideUpVariants } from '@/components/lazy'
import {
  Ticket, Users2, Clock, CheckCircle2,
  AlertTriangle, RefreshCw, Calendar, BarChart3, MapPin, Layers,
  Bot, UserCircle, Contact2,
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

interface ManagerDashboardContentProps {
  initialData: DashboardData
}

// Using pre-defined variants from lazy module
const containerVariants = staggerContainerVariants
const itemVariants = slideUpVariants

export function ManagerDashboardContent({ initialData }: ManagerDashboardContentProps) {
  const router = useRouter()
  const [refreshing, setRefreshing] = useState(false)
  const [lastUpdated, setLastUpdated] = useState<Date | null>(new Date())
  const [data] = useState<DashboardData>(initialData)

  // Manual refresh handler - triggers server-side refetch
  const handleManualRefresh = useCallback(async () => {
    setRefreshing(true)
    router.refresh()
    setTimeout(() => {
      setRefreshing(false)
      setLastUpdated(new Date())
    }, 500)
  }, [router])

  // Real-time subscription for dashboard stats refresh
  useManagerDashboardRealtime(handleManualRefresh)

  // Generate sparkline data helper (non-random for consistent renders)
  const generateSparklineData = (base: number, trend: number, seed: number) => {
    const sparkData = []
    for (let i = 6; i >= 0; i--) {
      // Use deterministic variation based on seed instead of Math.random()
      const variation = ((seed * (i + 1) * 13) % 100 - 50) / 100 * base * 0.2
      const trendEffect = (trend / 100) * base * ((7 - i) / 7)
      sparkData.push(Math.max(0, Math.floor(base - trendEffect + variation)))
    }
    return sparkData
  }

  // PERFORMANCE: Memoize sparkline data to prevent re-computation on every render
  const sparklineData = useMemo(() => ({
    totalTickets: data.kpis?.total_tickets 
      ? generateSparklineData(data.kpis.total_tickets, data.kpis.total_tickets_trend || 0, 1) 
      : undefined,
    openTickets: data.kpis?.open_tickets 
      ? generateSparklineData(data.kpis.open_tickets, data.kpis.open_tickets_trend || 0, 2) 
      : undefined,
    satisfactionRate: data.kpis?.satisfaction_rate 
      ? generateSparklineData(data.kpis.satisfaction_rate, -(data.kpis.satisfaction_trend || 0), 3) 
      : undefined,
  }), [data.kpis?.total_tickets, data.kpis?.total_tickets_trend, data.kpis?.open_tickets, data.kpis?.open_tickets_trend, data.kpis?.satisfaction_rate, data.kpis?.satisfaction_trend])

  // Memoize chart data transformation
  const chartData = useMemo(() => {
    return (data.ticket_trends || []).map(t => ({
      name: new Date(t.date).toLocaleDateString('ar-SA', { weekday: 'short' }),
      'تذاكر جديدة': t.count,
      'تم الحل': t.resolved || Math.floor(t.count * 0.8)
    }))
  }, [data.ticket_trends])

  return (
    <MotionDiv
      className="space-y-6 p-1"
      variants={containerVariants}
      initial="hidden"
      animate="visible"
    >
      {/* Header */}
      <MotionDiv
        className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between"
        variants={itemVariants}
      >
        <div>
          <h1 className="text-3xl font-heading font-bold tracking-tight">لوحة التحكم</h1>
          <p className="text-muted-foreground">
            نظرة عامة على الأداء والفريق
            {lastUpdated && (
              <span className="me-2 text-xs">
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
      </MotionDiv>

      {/* KPI Cards */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <KPICard
          title="إجمالي التذاكر"
          value={data.kpis?.total_tickets ?? 0}
          trend={data.kpis?.total_tickets_trend}
          icon={<Ticket className="h-4 w-4" />}
          variant="info"
          delay={0}
          sparklineData={sparklineData.totalTickets}
        />
        <KPICard
          title="التذاكر المفتوحة"
          value={data.kpis?.open_tickets ?? 0}
          trend={data.kpis?.open_tickets_trend}
          icon={<AlertTriangle className="h-4 w-4" />}
          variant={(data.kpis?.open_tickets ?? 0) > 50 ? 'danger' : (data.kpis?.open_tickets ?? 0) > 20 ? 'warning' : 'success'}
          delay={100}
          sparklineData={sparklineData.openTickets}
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
          sparklineData={sparklineData.satisfactionRate}
        />
      </div>

      {/* Main Content Grid */}
      <div className="grid gap-6 lg:grid-cols-3">
        {/* Ticket Trends Chart */}
        <MotionDiv className="lg:col-span-2" variants={itemVariants}>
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
                data={chartData}
                xKey="name"
                yKeys={[
                  { key: 'تذاكر جديدة', name: 'تذاكر جديدة', color: 'hsl(var(--primary))' },
                  { key: 'تم الحل', name: 'تم الحل', color: 'hsl(var(--success))' }
                ]}
                height={280}
                showCard={false}
                showLegend={true}
              />
            </CardContent>
          </Card>
        </MotionDiv>

        {/* Alerts Section */}
        <MotionDiv className="space-y-4" variants={itemVariants}>
          <h3 className="flex items-center gap-2 text-lg font-semibold">
            <AlertTriangle className="h-5 w-5 text-warning" />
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
        </MotionDiv>
      </div>

      {/* Team Performance Section */}
      <TeamPerformanceTable
        members={data.team_performance || []}
        loading={false}
        onViewAll={() => router.push('/manager-team')}
      />

      {/* District & Section Breakdown */}
      {(data.tickets_by_district?.length || data.tickets_by_section?.length) ? (
        <div className="grid gap-6 md:grid-cols-2">
          {data.tickets_by_district && data.tickets_by_district.length > 0 && (
            <MotionDiv variants={itemVariants}>
              <Card>
                <CardHeader className="flex flex-row items-center gap-2">
                  <div className="rounded-lg bg-primary/10 p-2">
                    <MapPin className="h-4 w-4 text-primary" />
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
                              className="h-full bg-primary rounded-full"
                              style={{
                                width: `${Math.min(100, (item.ticket_count / Math.max(...data.tickets_by_district!.map(d => d.ticket_count))) * 100)}%`
                              }}
                            />
                          </div>
                          <span className="text-sm font-bold text-primary w-8 text-start">{item.ticket_count}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            </MotionDiv>
          )}

          {data.tickets_by_section && data.tickets_by_section.length > 0 && (
            <MotionDiv variants={itemVariants}>
              <Card>
                <CardHeader className="flex flex-row items-center gap-2">
                  <div className="rounded-lg bg-success/10 p-2">
                    <Layers className="h-4 w-4 text-success" />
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
                              className="h-full bg-success rounded-full"
                              style={{
                                width: `${Math.min(100, (item.ticket_count / Math.max(...data.tickets_by_section!.map(s => s.ticket_count))) * 100)}%`
                              }}
                            />
                          </div>
                          <span className="text-sm font-bold text-success w-8 text-start">{item.ticket_count}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            </MotionDiv>
          )}
        </div>
      ) : null}

      {/* SLA Trends Chart */}
      <SLATrendsChart className="mt-6" />

      {/* Quick Actions */}
      <MotionDiv variants={itemVariants} className="flex flex-wrap gap-3">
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
          onClick={() => router.push('/manager-ai-conversations')}
          className="gap-2"
        >
          <Bot className="h-4 w-4" />
          محادثات الذكاء الاصطناعي
        </Button>
        <Button
          variant="outline"
          onClick={() => router.push('/manager-customers')}
          className="gap-2"
        >
          <UserCircle className="h-4 w-4" />
          العملاء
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
          onClick={() => router.push('/manager-customers')}
          className="gap-2"
        >
          <Contact2 className="h-4 w-4" />
          إدارة العملاء
        </Button>
      </MotionDiv>
    </MotionDiv>
  )
}
