"use client"

import { useState, useEffect } from "react"
import { 
  MessageSquare, 
  Users, 
  TrendingUp, 
  Clock, 
  ThumbsUp, 
  Loader2,
  RefreshCw,
  CalendarDays
} from "lucide-react"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { format, subDays } from "date-fns"

interface Analytics {
  total_sessions: number
  total_messages: number
  avg_messages_per_session: number
  handoff_count: number
  ai_resolved: number
  resolution_rate: number
}

interface DailyStat {
  date: string
  session_count: number
  message_count: number
}

export default function ChatAnalyticsPage() {
  const [analytics, setAnalytics] = useState<Analytics | null>(null)
  const [dailyStats, setDailyStats] = useState<DailyStat[]>([])
  const [loading, setLoading] = useState(true)
  const [dateRange, setDateRange] = useState(30)

  useEffect(() => {
    fetchAnalytics()
  }, [dateRange])

  const fetchAnalytics = async () => {
    setLoading(true)
    try {
      const startDate = format(subDays(new Date(), dateRange), 'yyyy-MM-dd')
      const endDate = format(new Date(), 'yyyy-MM-dd')

      const res = await fetch(
        `/api/analytics/chat?start_date=${startDate}&end_date=${endDate}&include_daily=true`
      )
      const data = await res.json()

      if (res.ok) {
        setAnalytics(data.analytics)
        setDailyStats(data.daily_stats || [])
      }
    } catch (error) {
      console.error("Failed to fetch analytics:", error)
    } finally {
      setLoading(false)
    }
  }

  const stats = [
    {
      title: "إجمالي المحادثات",
      value: analytics?.total_sessions ?? 0,
      icon: MessageSquare,
      description: `آخر ${dateRange} يوم`,
      color: "text-blue-500",
    },
    {
      title: "إجمالي الرسائل",
      value: analytics?.total_messages ?? 0,
      icon: Users,
      description: `معدل ${analytics?.avg_messages_per_session ?? 0} لكل محادثة`,
      color: "text-green-500",
    },
    {
      title: "معدل الحل بالذكاء الاصطناعي",
      value: `${analytics?.resolution_rate ?? 0}%`,
      icon: TrendingUp,
      description: `${analytics?.ai_resolved ?? 0} محادثة بدون تحويل`,
      color: "text-purple-500",
    },
    {
      title: "طلبات التحويل للموظف",
      value: analytics?.handoff_count ?? 0,
      icon: Clock,
      description: "محادثات تم تحويلها لموظف",
      color: "text-orange-500",
    },
  ]

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    )
  }

  return (
    <div className="container mx-auto p-6 space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <MessageSquare className="h-6 w-6" />
            تحليلات المحادثات
          </h1>
          <p className="text-muted-foreground">
            إحصائيات وأداء نظام الدردشة الذكي
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1">
            <CalendarDays className="h-4 w-4 text-muted-foreground" />
            <select
              value={dateRange}
              onChange={(e) => setDateRange(Number(e.target.value))}
              className="rounded-md border px-2 py-1 text-sm bg-background"
            >
              <option value={7}>آخر 7 أيام</option>
              <option value={30}>آخر 30 يوم</option>
              <option value={90}>آخر 90 يوم</option>
            </select>
          </div>
          <Button variant="outline" size="sm" onClick={fetchAnalytics}>
            <RefreshCw className="h-4 w-4 ml-1" />
            تحديث
          </Button>
        </div>
      </div>

      {/* Stats Grid */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        {stats.map((stat, i) => (
          <Card key={i}>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium">
                {stat.title}
              </CardTitle>
              <stat.icon className={`h-4 w-4 ${stat.color}`} />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{stat.value}</div>
              <p className="text-xs text-muted-foreground">{stat.description}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Daily Trend Chart (Simple Table) */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">اتجاه المحادثات اليومي</CardTitle>
          <CardDescription>عدد المحادثات والرسائل يومياً</CardDescription>
        </CardHeader>
        <CardContent>
          {dailyStats.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b">
                    <th className="text-right py-2 font-medium">التاريخ</th>
                    <th className="text-center py-2 font-medium">المحادثات</th>
                    <th className="text-center py-2 font-medium">الرسائل</th>
                  </tr>
                </thead>
                <tbody>
                  {dailyStats.slice(-14).map((stat, i) => (
                    <tr key={i} className="border-b last:border-0">
                      <td className="py-2">
                        {format(new Date(stat.date), 'MM/dd')}
                      </td>
                      <td className="text-center py-2">{stat.session_count}</td>
                      <td className="text-center py-2">{stat.message_count}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="text-center text-muted-foreground py-8">
              لا توجد بيانات للفترة المحددة
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
