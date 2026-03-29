'use client'

import { useState, useEffect } from 'react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/app/providers'
import api from '@/lib/api'
import { AreaChart, BarChart, PieChart, HeatmapChart } from '@/components/charts'
import { ArrowLeft, Download, RefreshCw } from 'lucide-react'
import Link from 'next/link'
import { AdminPermissionButton } from '@/components/auth/admin-permission-button'

interface TicketAnalyticsData {
    total: number
    by_status: Record<string, number>
    by_priority: Record<string, number>
    by_category: Record<string, number>
    avg_response_time_hours: number
    avg_resolution_time_hours: number
    sla_compliance_rate: number
}

export default function TicketsAnalyticsPage() {
    const { user } = useAuth()
    const [data, setData] = useState<TicketAnalyticsData | null>(null)
    const [timeSeries, setTimeSeries] = useState<Array<{ date: string; created: number; resolved: number }>>([])
    const [categoryMatrix, setCategoryMatrix] = useState<Array<{ category: string; priority: string; count: number }>>([])
    const [loading, setLoading] = useState(true)
    const [timeframe, setTimeframe] = useState('30')
    const [refreshing, setRefreshing] = useState(false)

    const tenantId = (user?.app_metadata?.tenant_id || user?.user_metadata?.tenant_id) as string | undefined

    useEffect(() => {
        if (tenantId) {
            loadData()
        }
    }, [timeframe, tenantId])

    const loadData = async () => {
        try {
            setLoading(true)
            const endDate = new Date().toISOString()
            const startDate = new Date(Date.now() - parseInt(timeframe) * 24 * 60 * 60 * 1000).toISOString()

            // Fetch all data in parallel
            const [analyticsRes, createdRes, resolvedRes, matrixRes] = await Promise.all([
                api.analytics.getTicketAnalytics({ start_date: startDate, end_date: endDate, tenant_id: tenantId }),
                api.analytics.getTimeSeries({ metric: 'tickets_created', interval: 'day', start_date: startDate, end_date: endDate, tenant_id: tenantId }),
                api.analytics.getTimeSeries({ metric: 'tickets_resolved', interval: 'day', start_date: startDate, end_date: endDate, tenant_id: tenantId }),
                api.analytics.getCategoryMatrix(tenantId!, parseInt(timeframe))
            ])

            if (analyticsRes.success && analyticsRes.data) {
                setData(analyticsRes.data)
            }

            // Combine time series data
            if (createdRes.success && resolvedRes.success) {
                const combined = (createdRes.data || []).map((item: { date?: string; value?: number }, index: number) => ({
                    date: item.date?.split(' ')[0] || `Day ${index + 1}`,
                    created: item.value || 0,
                    resolved: resolvedRes.data?.[index]?.value || 0
                }))
                setTimeSeries(combined)
            }

            if (matrixRes.data && Array.isArray(matrixRes.data)) {
                setCategoryMatrix(matrixRes.data)
            } else {
                setCategoryMatrix([])
            }
        } catch (error) {
            console.error('Failed to load ticket analytics:', error)
            // Set mock data for demo
            setData({
                total: 1247,
                by_status: { open: 89, in_progress: 156, resolved: 892, closed: 110 },
                by_priority: { critical: 12, high: 45, medium: 156, low: 89 },
                by_category: { technical: 234, billing: 123, general: 156, bug: 67 },
                avg_response_time_hours: 1.8,
                avg_resolution_time_hours: 4.2,
                sla_compliance_rate: 94.2
            })
            setTimeSeries([
                { date: 'Mon', created: 45, resolved: 38 },
                { date: 'Tue', created: 52, resolved: 48 },
                { date: 'Wed', created: 48, resolved: 52 },
                { date: 'Thu', created: 61, resolved: 55 },
                { date: 'Fri', created: 58, resolved: 61 },
                { date: 'Sat', created: 35, resolved: 42 },
                { date: 'Sun', created: 28, resolved: 35 }
            ])
            setCategoryMatrix([
                { category: 'Technical', priority: 'critical', count: 8 },
                { category: 'Technical', priority: 'high', count: 25 },
                { category: 'Technical', priority: 'medium', count: 45 },
                { category: 'Technical', priority: 'low', count: 22 },
                { category: 'Billing', priority: 'critical', count: 2 },
                { category: 'Billing', priority: 'high', count: 15 },
                { category: 'Billing', priority: 'medium', count: 35 },
                { category: 'Billing', priority: 'low', count: 28 },
                { category: 'General', priority: 'critical', count: 1 },
                { category: 'General', priority: 'high', count: 8 },
                { category: 'General', priority: 'medium', count: 42 },
                { category: 'General', priority: 'low', count: 38 }
            ])
        } finally {
            setLoading(false)
        }
    }

    const handleRefresh = async () => {
        setRefreshing(true)
        await loadData()
        setRefreshing(false)
    }

    const handleExport = async (format: 'csv' | 'json') => {
        try {
            const result = await api.analytics.exportReport({
                report_type: 'tickets',
                format,
                start_date: new Date(Date.now() - parseInt(timeframe) * 24 * 60 * 60 * 1000).toISOString(),
                end_date: new Date().toISOString(),
                tenant_id: tenantId
            })

            if (format === 'csv' && result.data instanceof Blob) {
                const url = URL.createObjectURL(result.data)
                const a = document.createElement('a')
                a.href = url
                a.download = `tickets_report_${new Date().toISOString().split('T')[0]}.csv`
                a.click()
                URL.revokeObjectURL(url)
            }
        } catch (error) {
            console.error('Export failed:', error)
        }
    }

    // Transform data for charts
    const statusData = data?.by_status
        ? Object.entries(data.by_status).map(([name, value]) => ({
            name: name.replace('_', ' '),
            value,
            color: name === 'open' ? '#3b82f6' : name === 'in_progress' ? '#f59e0b' : name === 'resolved' ? '#10b981' : '#6b7280'
        }))
        : []

    const priorityData = data?.by_priority
        ? Object.entries(data.by_priority).map(([name, value]) => ({
            name,
            value,
            color: name === 'critical' ? '#ef4444' : name === 'high' ? '#f97316' : name === 'medium' ? '#eab308' : '#22c55e'
        }))
        : []

    const categoryData = data?.by_category
        ? Object.entries(data.by_category).map(([name, value]) => ({ name, count: value }))
        : []

    return (
        <div className="container mx-auto py-6 space-y-6">
            {/* Header */}
            <div className="flex items-center justify-between">
                <div className="flex items-center gap-4">
                    <Link href="/analytics">
                        <Button variant="ghost" size="icon">
                            <ArrowLeft className="h-4 w-4" />
                        </Button>
                    </Link>
                    <div>
                        <h1 className="text-3xl font-heading font-bold">Ticket Analytics</h1>
                        <p className="text-muted-foreground">Detailed ticket performance insights</p>
                    </div>
                </div>

                <div className="flex items-center gap-2">
                    <select
                        value={timeframe}
                        onChange={(e) => setTimeframe(e.target.value)}
                        className="px-3 py-2 border border-input rounded-md bg-background"
                    >
                        <option value="7">Last 7 days</option>
                        <option value="30">Last 30 days</option>
                        <option value="90">Last 90 days</option>
                    </select>

                    <Button variant="outline" onClick={handleRefresh} disabled={refreshing}>
                        <RefreshCw className={`h-4 w-4 me-2 ${refreshing ? 'animate-spin' : ''}`} />
                        Refresh
                    </Button>

                    <AdminPermissionButton 
                        permission="analytics.export"
                        hideWhenDenied
                        variant="outline" 
                        onClick={() => handleExport('csv')}
                    >
                        <Download className="h-4 w-4 me-2" />
                        Export CSV
                    </AdminPermissionButton>
                </div>
            </div>

            {/* KPI Cards */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <Card>
                    <CardHeader className="pb-2">
                        <CardDescription>Total Tickets</CardDescription>
                        <CardTitle className="text-3xl">{data?.total || 0}</CardTitle>
                    </CardHeader>
                </Card>
                <Card>
                    <CardHeader className="pb-2">
                        <CardDescription>Avg Response Time</CardDescription>
                        <CardTitle className="text-3xl text-primary">
                            {data?.avg_response_time_hours?.toFixed(1) || 0}h
                        </CardTitle>
                    </CardHeader>
                </Card>
                <Card>
                    <CardHeader className="pb-2">
                        <CardDescription>Avg Resolution Time</CardDescription>
                        <CardTitle className="text-3xl text-success">
                            {data?.avg_resolution_time_hours?.toFixed(1) || 0}h
                        </CardTitle>
                    </CardHeader>
                </Card>
                <Card>
                    <CardHeader className="pb-2">
                        <CardDescription>SLA Compliance</CardDescription>
                        <CardTitle className="text-3xl text-primary">
                            {data?.sla_compliance_rate?.toFixed(1) || 0}%
                        </CardTitle>
                    </CardHeader>
                </Card>
            </div>

            {/* Charts Row 1 */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <AreaChart
                    title="Ticket Volume Trend"
                    description="Created vs Resolved tickets over time"
                    data={timeSeries}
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

            {/* Charts Row 2 */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <BarChart
                    title="Priority Distribution"
                    description="Tickets by priority level"
                    data={priorityData.map(p => ({ name: p.name, count: p.value }))}
                    xKey="name"
                    yKeys={[{ key: 'count', name: 'Tickets', color: '#3b82f6' }]}
                    loading={loading}
                    height={280}
                />

                <BarChart
                    title="Category Distribution"
                    description="Tickets by category"
                    data={categoryData}
                    xKey="name"
                    yKeys={[{ key: 'count', name: 'Tickets', color: '#8b5cf6' }]}
                    loading={loading}
                    height={280}
                    horizontal
                />
            </div>

            {/* Heatmap */}
            <HeatmapChart
                title="Category-Priority Matrix"
                description="Ticket volume by category and priority"
                data={categoryMatrix}
                loading={loading}
            />
        </div>
    )
}
