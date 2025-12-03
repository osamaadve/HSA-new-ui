/**
 * Analytics Page
 * 
 * Detailed analytics and reports:
 * - Ticket volume trends
 * - Response time analytics
 * - Category breakdown
 * - Agent performance comparison
 * - SLA compliance
 */

'use client'

import { useState, useEffect } from 'react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { BarChart3, TrendingUp, PieChart, Clock } from 'lucide-react'

interface Analytics {
    ticket_volume: Array<{ date: string; count: number }>
    category_breakdown: Array<{ category: string; count: number; percentage: number }>
    sla_compliance: {
        met: number
        breached: number
        percentage: number
    }
    agent_comparison: Array<{
        agent_name: string
        tickets_resolved: number
        avg_rating: number
    }>
}

export default function AnalyticsPage() {
    const [data, setData] = useState<Analytics | null>(null)
    const [loading, setLoading] = useState(true)
    const [timeRange, setTimeRange] = useState('7d')

    useEffect(() => {
        loadAnalytics()
    }, [timeRange])

    const loadAnalytics = async () => {
        try {
            const response = await fetch(`/api/manager/analytics?range=${timeRange}`)
            if (!response.ok) throw new Error('Failed to load analytics')

            const result = await response.json()
            setData(result.data)
        } catch (error) {
            console.error('Error loading analytics:', error)
        } finally {
            setLoading(false)
        }
    }

    if (loading) {
        return (
            <div className="flex justify-center py-12">
                <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
            </div>
        )
    }

    if (!data) return null

    return (
        <div className="space-y-6">
            {/* Header */}
            <div className="flex items-center justify-between">
                <div>
                    <h1 className="text-3xl font-bold">التحليلات والتقارير</h1>
                    <p className="text-muted-foreground">رؤى مفصلة حول الأداء والاتجاهات</p>
                </div>
                <select
                    value={timeRange}
                    onChange={(e) => setTimeRange(e.target.value)}
                    className="rounded-md border px-3 py-2"
                >
                    <option value="7d">آخر 7 أيام</option>
                    <option value="30d">آخر 30 يوم</option>
                    <option value="90d">آخر 90 يوم</option>
                </select>
            </div>

            <div className="grid gap-6 lg:grid-cols-2">
                {/* SLA Compliance */}
                <Card>
                    <CardHeader>
                        <CardTitle className="flex items-center gap-2">
                            <Clock className="h-5 w-5" />
                            الالتزام بـ SLA
                        </CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="space-y-4">
                            <div className="text-center">
                                <div className="text-4xl font-bold text-green-600">
                                    {data.sla_compliance.percentage}%
                                </div>
                                <p className="text-sm text-muted-foreground">معدل الالتزام</p>
                            </div>
                            <div className="grid grid-cols-2 gap-4">
                                <div className="rounded-lg bg-green-50 p-3 text-center">
                                    <p className="text-2xl font-bold text-green-600">
                                        {data.sla_compliance.met}
                                    </p>
                                    <p className="text-sm text-green-700">تم الالتزام</p>
                                </div>
                                <div className="rounded-lg bg-red-50 p-3 text-center">
                                    <p className="text-2xl font-bold text-red-600">
                                        {data.sla_compliance.breached}
                                    </p>
                                    <p className="text-sm text-red-700">تم الخرق</p>
                                </div>
                            </div>
                        </div>
                    </CardContent>
                </Card>

                {/* Category Breakdown */}
                <Card>
                    <CardHeader>
                        <CardTitle className="flex items-center gap-2">
                            <PieChart className="h-5 w-5" />
                            التوزيع حسب التصنيف
                        </CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="space-y-3">
                            {data.category_breakdown.map((cat, index) => (
                                <div key={index} className="space-y-1">
                                    <div className="flex items-center justify-between text-sm">
                                        <span>{cat.category}</span>
                                        <span className="font-bold">{cat.count}</span>
                                    </div>
                                    <div className="h-2 rounded-full bg-muted">
                                        <div
                                            className="h-2 rounded-full bg-primary"
                                            style={{ width: `${cat.percentage}%` }}
                                        />
                                    </div>
                                </div>
                            ))}
                        </div>
                    </CardContent>
                </Card>

                {/* Ticket Volume */}
                <Card className="lg:col-span-2">
                    <CardHeader>
                        <CardTitle className="flex items-center gap-2">
                            <BarChart3 className="h-5 w-5" />
                            حجم التذاكر
                        </CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="flex h-64 items-end justify-between gap-2">
                            {data.ticket_volume.map((day, index) => (
                                <div key={index} className="flex flex-1 flex-col items-center gap-2">
                                    <div
                                        className="w-full rounded-t-md bg-primary"
                                        style={{
                                            height: `${(day.count / Math.max(...data.ticket_volume.map(d => d.count))) * 100}%`,
                                            minHeight: '20px',
                                        }}
                                    />
                                    <span className="text-xs text-muted-foreground">
                                        {new Date(day.date).toLocaleDateString('ar-SA', {
                                            month: 'short',
                                            day: 'numeric',
                                        })}
                                    </span>
                                </div>
                            ))}
                        </div>
                    </CardContent>
                </Card>

                {/* Agent Comparison */}
                <Card className="lg:col-span-2">
                    <CardHeader>
                        <CardTitle className="flex items-center gap-2">
                            <TrendingUp className="h-5 w-5" />
                            مقارنة أداء الوكلاء
                        </CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="space-y-4">
                            {data.agent_comparison.map((agent, index) => (
                                <div
                                    key={index}
                                    className="flex items-center justify-between rounded-lg border p-3"
                                >
                                    <div>
                                        <p className="font-medium">{agent.agent_name}</p>
                                        <p className="text-sm text-muted-foreground">
                                            {agent.tickets_resolved} تذكرة محلولة
                                        </p>
                                    </div>
                                    <div className="text-center">
                                        <div className="text-lg font-bold">{agent.avg_rating.toFixed(1)}</div>
                                        <p className="text-xs text-muted-foreground">التقييم</p>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </CardContent>
                </Card>
            </div>
        </div>
    )
}
