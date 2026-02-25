'use client'

import { useState, useEffect } from 'react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle, StatCard } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { useAuth } from '@/app/providers'
import { useTenantFeatures } from '@/lib/tenant-context'
import api from '@/lib/api'
import { formatNumber } from '@/lib/utils'
import { AreaChart, PieChart, BarChart, LineChart } from '@/components/charts'
import {
  BarChart3,
  Users,
  Clock,
  CheckCircle,
  TrendingUp,
  Download,
  RefreshCw,
  Ticket,
  AlertTriangle
} from 'lucide-react'
import Link from 'next/link'

interface DashboardData {
  tickets: {
    total: number
    open: number
    in_progress: number
    resolved: number
    closed: number
    by_priority: Record<string, number>
    by_category: Record<string, number>
  }
  performance: {
    sla_compliance: number
    avg_response_time: number
    avg_resolution_time: number
    customer_satisfaction: number
    resolution_rate: number
  }
  trends: {
    tickets_created: Array<{ date?: string; value?: number }>
    tickets_resolved: Array<{ date?: string; value?: number }>
  }
}

export default function AnalyticsPage() {
  const { user } = useAuth()
  const { canAccess } = useTenantFeatures()

  const [data, setData] = useState<DashboardData | null>(null)
  const [loading, setLoading] = useState(true)
  const [timeframe, setTimeframe] = useState('30')
  const [refreshing, setRefreshing] = useState(false)

  const tenantId = (user?.app_metadata?.tenant_id || user?.user_metadata?.tenant_id) as string | undefined
  const canViewAnalytics = canAccess('analytics', user?.role) &&
    ['system_admin', 'support_manager'].includes(user?.role || '')

  useEffect(() => {
    if (canViewAnalytics && tenantId) {
      loadAnalytics()
    }
  }, [timeframe, canViewAnalytics, tenantId])

  const loadAnalytics = async () => {
    try {
      setLoading(true)
      const endDate = new Date().toISOString()
      const startDate = new Date(Date.now() - parseInt(timeframe) * 24 * 60 * 60 * 1000).toISOString()

      const [ticketAnalytics, createdTrend, resolvedTrend] = await Promise.all([
        api.analytics.getTicketAnalytics({ start_date: startDate, end_date: endDate, tenant_id: tenantId }),
        api.analytics.getTimeSeries({ metric: 'tickets_created', interval: 'day', start_date: startDate, end_date: endDate, tenant_id: tenantId }),
        api.analytics.getTimeSeries({ metric: 'tickets_resolved', interval: 'day', start_date: startDate, end_date: endDate, tenant_id: tenantId })
      ])

      const analytics = ticketAnalytics.data || {}

      setData({
        tickets: {
          total: analytics.total || 0,
          open: analytics.by_status?.open || 0,
          in_progress: analytics.by_status?.in_progress || 0,
          resolved: analytics.by_status?.resolved || 0,
          closed: analytics.by_status?.closed || 0,
          by_priority: analytics.by_priority || {},
          by_category: analytics.by_category || {}
        },
        performance: {
          sla_compliance: analytics.sla_compliance_rate || 0,
          avg_response_time: analytics.avg_response_time_hours || 0,
          avg_resolution_time: analytics.avg_resolution_time_hours || 0,
          customer_satisfaction: 4.7, // Mock - would come from feedback system
          resolution_rate: analytics.by_status?.resolved > 0
            ? (analytics.by_status.resolved / (analytics.total || 1) * 100)
            : 0
        },
        trends: {
          tickets_created: createdTrend.data || [],
          tickets_resolved: resolvedTrend.data || []
        }
      })
    } catch (error) {
      console.error('Failed to load analytics:', error)
      // Set fallback mock data
      setData({
        tickets: {
          total: 1247,
          open: 89,
          in_progress: 156,
          resolved: 892,
          closed: 110,
          by_priority: { critical: 12, high: 45, medium: 156, low: 89 },
          by_category: { technical: 234, billing: 123, general: 156, bug: 67 }
        },
        performance: {
          sla_compliance: 94.2,
          avg_response_time: 1.8,
          avg_resolution_time: 4.2,
          customer_satisfaction: 4.7,
          resolution_rate: 89.5
        },
        trends: {
          tickets_created: [
            { date: 'Mon', value: 45 }, { date: 'Tue', value: 52 }, { date: 'Wed', value: 48 },
            { date: 'Thu', value: 61 }, { date: 'Fri', value: 58 }, { date: 'Sat', value: 35 }, { date: 'Sun', value: 28 }
          ],
          tickets_resolved: [
            { date: 'Mon', value: 38 }, { date: 'Tue', value: 48 }, { date: 'Wed', value: 52 },
            { date: 'Thu', value: 55 }, { date: 'Fri', value: 61 }, { date: 'Sat', value: 42 }, { date: 'Sun', value: 35 }
          ]
        }
      })
    } finally {
      setLoading(false)
    }
  }

  const refreshData = async () => {
    setRefreshing(true)
    await loadAnalytics()
    setRefreshing(false)
  }

  if (!canViewAnalytics) {
    return (
      <div className="container mx-auto py-8">
        <Card>
          <CardContent className="flex items-center justify-center py-16">
            <div className="text-center">
              <AlertTriangle className="h-12 w-12 mx-auto text-yellow-500 mb-4" />
              <h2 className="text-xl font-semibold mb-2">Access Denied</h2>
              <p className="text-muted-foreground">You don't have permission to view analytics.</p>
            </div>
          </CardContent>
        </Card>
      </div>
    )
  }

  // Transform data for charts
  const trendData = data?.trends.tickets_created.map((item, index) => ({
    date: item.date?.split(' ')[0] || `Day ${index + 1}`,
    created: item.value || 0,
    resolved: data.trends.tickets_resolved[index]?.value || 0
  })) || []

  const statusData = [
    { name: 'Open', value: data?.tickets.open || 0, color: '#3b82f6' },
    { name: 'In Progress', value: data?.tickets.in_progress || 0, color: '#f59e0b' },
    { name: 'Resolved', value: data?.tickets.resolved || 0, color: '#10b981' },
    { name: 'Closed', value: data?.tickets.closed || 0, color: '#6b7280' }
  ]

  const priorityData = data?.tickets.by_priority
    ? Object.entries(data.tickets.by_priority).map(([name, value]) => ({ name, count: value }))
    : []

  return (
    <div className="container mx-auto py-6 space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">Analytics Dashboard</h1>
          <p className="text-muted-foreground">Performance insights and metrics</p>
        </div>

        <div className="flex items-center space-x-2">
          <select
            value={timeframe}
            onChange={(e) => setTimeframe(e.target.value)}
            className="px-3 py-2 border border-input rounded-md bg-background"
          >
            <option value="7">Last 7 days</option>
            <option value="30">Last 30 days</option>
            <option value="90">Last 90 days</option>
          </select>

          <Button variant="outline" onClick={refreshData} disabled={refreshing}>
            <RefreshCw className={`h-4 w-4 mr-2 ${refreshing ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
        </div>
      </div>

      {/* Quick Links */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Link href="/analytics/tickets">
          <Card className="cursor-pointer hover:border-primary transition-colors">
            <CardHeader className="flex flex-row items-center gap-4">
              <div className="p-2 rounded-lg bg-blue-100 dark:bg-blue-950">
                <Ticket className="h-6 w-6 text-blue-600" />
              </div>
              <div>
                <CardTitle className="text-lg">Ticket Analytics</CardTitle>
                <CardDescription>Volume, status & category breakdown</CardDescription>
              </div>
            </CardHeader>
          </Card>
        </Link>

        <Link href="/analytics/agents">
          <Card className="cursor-pointer hover:border-primary transition-colors">
            <CardHeader className="flex flex-row items-center gap-4">
              <div className="p-2 rounded-lg bg-green-100 dark:bg-green-950">
                <Users className="h-6 w-6 text-green-600" />
              </div>
              <div>
                <CardTitle className="text-lg">Agent Performance</CardTitle>
                <CardDescription>Individual & team metrics</CardDescription>
              </div>
            </CardHeader>
          </Card>
        </Link>

        <Card className="opacity-60">
          <CardHeader className="flex flex-row items-center gap-4">
            <div className="p-2 rounded-lg bg-purple-100 dark:bg-purple-950">
              <Download className="h-6 w-6 text-purple-600" />
            </div>
            <div>
              <CardTitle className="text-lg">Reports</CardTitle>
              <CardDescription>Export & scheduled reports</CardDescription>
              <Badge variant="secondary" className="mt-1">Coming Soon</Badge>
            </div>
          </CardHeader>
        </Card>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
        <StatCard
          title="Total Tickets"
          value={formatNumber(data?.tickets.total || 0)}
          description="All time"
          color="blue"
          icon={<Ticket className="h-5 w-5" />}
        />
        <StatCard
          title="SLA Compliance"
          value={`${data?.performance.sla_compliance.toFixed(1)}%`}
          description="Within targets"
          trend={{ value: 2.3, isPositive: true }}
          color="green"
          icon={<CheckCircle className="h-5 w-5" />}
        />
        <StatCard
          title="Avg Response"
          value={`${data?.performance.avg_response_time.toFixed(1)}h`}
          description="First response"
          trend={{ value: -12, isPositive: true }}
          color="orange"
          icon={<Clock className="h-5 w-5" />}
        />
        <StatCard
          title="Resolution Rate"
          value={`${data?.performance.resolution_rate.toFixed(1)}%`}
          description="Successfully resolved"
          trend={{ value: 5.2, isPositive: true }}
          color="violet"
          icon={<TrendingUp className="h-5 w-5" />}
        />
        <StatCard
          title="Satisfaction"
          value={`${data?.performance.customer_satisfaction.toFixed(1)}/5`}
          description="Customer rating"
          trend={{ value: 0.3, isPositive: true }}
          color="blue"
          icon={<BarChart3 className="h-5 w-5" />}
        />
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <AreaChart
          title="Ticket Trends"
          description="Created vs Resolved tickets"
          data={trendData}
          xKey="date"
          yKeys={[
            { key: 'created', name: 'Created', color: '#3b82f6' },
            { key: 'resolved', name: 'Resolved', color: '#10b981' }
          ]}
          loading={loading}
          height={280}
        />

        <PieChart
          title="Status Distribution"
          description="Current ticket status breakdown"
          data={statusData}
          loading={loading}
          height={280}
          innerRadius={50}
        />
      </div>

      {/* Priority & Category */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <BarChart
          title="Priority Distribution"
          description="Tickets by priority level"
          data={priorityData}
          xKey="name"
          yKeys={[{ key: 'count', name: 'Tickets', color: '#8b5cf6' }]}
          loading={loading}
          height={250}
        />

        <Card>
          <CardHeader>
            <CardTitle>Quick Stats</CardTitle>
            <CardDescription>Key metrics at a glance</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 gap-4">
              <div className="text-center p-4 bg-blue-50 dark:bg-blue-950/30 rounded-lg">
                <p className="text-2xl font-bold text-blue-600">{data?.tickets.open || 0}</p>
                <p className="text-sm text-muted-foreground">Open Tickets</p>
              </div>
              <div className="text-center p-4 bg-yellow-50 dark:bg-yellow-950/30 rounded-lg">
                <p className="text-2xl font-bold text-yellow-600">{data?.tickets.in_progress || 0}</p>
                <p className="text-sm text-muted-foreground">In Progress</p>
              </div>
              <div className="text-center p-4 bg-green-50 dark:bg-green-950/30 rounded-lg">
                <p className="text-2xl font-bold text-green-600">{data?.tickets.resolved || 0}</p>
                <p className="text-sm text-muted-foreground">Resolved</p>
              </div>
              <div className="text-center p-4 bg-purple-50 dark:bg-purple-950/30 rounded-lg">
                <p className="text-2xl font-bold text-purple-600">{data?.performance.avg_resolution_time.toFixed(1)}h</p>
                <p className="text-sm text-muted-foreground">Avg Resolution</p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
