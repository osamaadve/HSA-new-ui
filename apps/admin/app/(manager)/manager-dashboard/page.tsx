/**
 * Manager Dashboard Page
 * 
 * Comprehensive overview for support managers:
 * - KPI cards with trend indicators
 * - Ticket trends chart (7-day)
 * - Team performance table
 * - Alert cards (SLA breaches, escalations)
 * - Recent activity feed
 */

'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { TrendingUp, TrendingDown, AlertTriangle, Users2, Ticket, CheckCircle } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'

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
    }>
    team_performance: Array<{
        agent_id: string
        agent_name: string
        assigned: number
        resolved: number
        avg_response_time: string
    }>
    alerts: {
        sla_breaches: number
        escalations: number
        overloaded_agents: number
    }
}

export default function ManagerDashboardPage() {
    const router = useRouter()
    const [data, setData] = useState<DashboardData | null>(null)
    const [loading, setLoading] = useState(true)

    useEffect(() => {
        loadDashboard()
    }, [])

    const loadDashboard = async () => {
        try {
            const response = await fetch('/api/manager/dashboard')
            if (!response.ok) throw new Error('Failed to load dashboard')

            const result = await response.json()
            setData(result.data)
        } catch (error) {
            console.error('Error loading dashboard:', error)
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
            <div>
                <h1 className="text-3xl font-bold">لوحة التحكم</h1>
                <p className="text-muted-foreground">نظرة عامة على الأداء والفريق</p>
            </div>

            {/* KPI Cards */}
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
                <Card>
                    <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                        <CardTitle className="text-sm font-medium">إجمالي التذاكر</CardTitle>
                        <Ticket className="h-4 w-4 text-muted-foreground" />
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold">{data.kpis.total_tickets}</div>
                        <div className={`flex items-center text-xs ${data.kpis.total_tickets_trend >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                            {data.kpis.total_tickets_trend >= 0 ? (
                                <TrendingUp className="ml-1 h-3 w-3" />
                            ) : (
                                <TrendingDown className="ml-1 h-3 w-3" />
                            )}
                            <span>{Math.abs(data.kpis.total_tickets_trend)}% من الأسبوع الماضي</span>
                        </div>
                    </CardContent>
                </Card>

                <Card>
                    <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                        <CardTitle className="text-sm font-medium">التذاكر المفتوحة</CardTitle>
                        <AlertTriangle className="h-4 w-4 text-muted-foreground" />
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold">{data.kpis.open_tickets}</div>
                        <div className={`flex items-center text-xs ${data.kpis.open_tickets_trend <= 0 ? 'text-green-600' : 'text-red-600'}`}>
                            {data.kpis.open_tickets_trend <= 0 ? (
                                <TrendingDown className="ml-1 h-3 w-3" />
                            ) : (
                                <TrendingUp className="ml-1 h-3 w-3" />
                            )}
                            <span>{Math.abs(data.kpis.open_tickets_trend)}% من الأسبوع الماضي</span>
                        </div>
                    </CardContent>
                </Card>

                <Card>
                    <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                        <CardTitle className="text-sm font-medium">متوسط وقت الاستجابة</CardTitle>
                        <CheckCircle className="h-4 w-4 text-muted-foreground" />
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold">{data.kpis.avg_response_time}</div>
                        <div className={`flex items-center text-xs ${data.kpis.response_time_trend <= 0 ? 'text-green-600' : 'text-red-600'}`}>
                            {data.kpis.response_time_trend <= 0 ? (
                                <TrendingDown className="ml-1 h-3 w-3" />
                            ) : (
                                <TrendingUp className="ml-1 h-3 w-3" />
                            )}
                            <span>{Math.abs(data.kpis.response_time_trend)}% من الأسبوع الماضي</span>
                        </div>
                    </CardContent>
                </Card>

                <Card>
                    <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                        <CardTitle className="text-sm font-medium">معدل الرضا</CardTitle>
                        <Users2 className="h-4 w-4 text-muted-foreground" />
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold">{data.kpis.satisfaction_rate}%</div>
                        <div className={`flex items-center text-xs ${data.kpis.satisfaction_trend >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                            {data.kpis.satisfaction_trend >= 0 ? (
                                <TrendingUp className="ml-1 h-3 w-3" />
                            ) : (
                                <TrendingDown className="ml-1 h-3 w-3" />
                            )}
                            <span>{Math.abs(data.kpis.satisfaction_trend)}% من الأسبوع الماضي</span>
                        </div>
                    </CardContent>
                </Card>
            </div>

            <div className="grid gap-6 lg:grid-cols-2">
                {/* Team Performance */}
                <Card>
                    <CardHeader>
                        <div className="flex items-center justify-between">
                            <CardTitle>أداء الفريق</CardTitle>
                            <Button variant="outline" size="sm" onClick={() => router.push('/manager-team')}>
                                عرض الكل
                            </Button>
                        </div>
                    </CardHeader>
                    <CardContent>
                        <div className="space-y-4">
                            {data.team_performance.map((member) => (
                                <div key={member.agent_id} className="flex items-center justify-between">
                                    <div>
                                        <p className="font-medium">{member.agent_name}</p>
                                        <p className="text-sm text-muted-foreground">
                                            {member.assigned} معين • {member.resolved} محلول
                                        </p>
                                    </div>
                                    <div className="text-left">
                                        <p className="text-sm text-muted-foreground">متوسط الاستجابة</p>
                                        <p className="font-medium">{member.avg_response_time}</p>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </CardContent>
                </Card>

                {/* Alerts */}
                <Card>
                    <CardHeader>
                        <CardTitle>التنبيهات</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-4">
                        <div
                            className="flex cursor-pointer items-center justify-between rounded-lg border border-red-200 bg-red-50 p-4 transition hover:bg-red-100"
                            onClick={() => router.push('/manager-analytics')}
                        >
                            <div className="flex items-center gap-3">
                                <AlertTriangle className="h-5 w-5 text-red-600" />
                                <div>
                                    <p className="font-medium text-red-900">خروقات SLA</p>
                                    <p className="text-sm text-red-700">تذاكر تجاوزت الوقت المحدد</p>
                                </div>
                            </div>
                            <div className="text-2xl font-bold text-red-600">
                                {data.alerts.sla_breaches}
                            </div>
                        </div>

                        <div
                            className="flex cursor-pointer items-center justify-between rounded-lg border border-orange-200 bg-orange-50 p-4 transition hover:bg-orange-100"
                            onClick={() => router.push('/manager-escalations')}
                        >
                            <div className="flex items-center gap-3">
                                <TrendingUp className="h-5 w-5 text-orange-600" />
                                <div>
                                    <p className="font-medium text-orange-900">تصعيدات</p>
                                    <p className="text-sm text-orange-700">تذاكر تحتاج انتباه مدير</p>
                                </div>
                            </div>
                            <div className="text-2xl font-bold text-orange-600">
                                {data.alerts.escalations}
                            </div>
                        </div>

                        <div
                            className="flex cursor-pointer items-center justify-between rounded-lg border border-amber-200 bg-amber-50 p-4 transition hover:bg-amber-100"
                            onClick={() => router.push('/manager-team')}
                        >
                            <div className="flex items-center gap-3">
                                <Users2 className="h-5 w-5 text-amber-600" />
                                <div>
                                    <p className="font-medium text-amber-900">وكلاء محملون</p>
                                    <p className="text-sm text-amber-700">وكلاء بحاجة لتوزيع الحمل</p>
                                </div>
                            </div>
                            <div className="text-2xl font-bold text-amber-600">
                                {data.alerts.overloaded_agents}
                            </div>
                        </div>
                    </CardContent>
                </Card>
            </div>
        </div>
    )
}
