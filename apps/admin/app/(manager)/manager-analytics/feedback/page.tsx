"use client"

import { useState, useEffect } from "react"
import { 
  ThumbsUp, 
  ThumbsDown, 
  Loader2,
  RefreshCw,
  CalendarDays,
  TrendingUp,
  AlertCircle
} from "lucide-react"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { format, subDays } from "date-fns"

interface FeedbackStats {
  positive: number
  negative: number
  total: number
  satisfaction_rate: number
}

interface NegativeResponse {
  message_id: string
  content: string
  feedback_at: string
  session_id: string
}

export default function FeedbackAnalyticsPage() {
  const [stats, setStats] = useState<FeedbackStats | null>(null)
  const [negativeResponses, setNegativeResponses] = useState<NegativeResponse[]>([])
  const [loading, setLoading] = useState(true)
  const [dateRange, setDateRange] = useState(30)

  useEffect(() => {
    fetchFeedback()
  }, [dateRange])

  const fetchFeedback = async () => {
    setLoading(true)
    try {
      const startDate = format(subDays(new Date(), dateRange), 'yyyy-MM-dd')
      const endDate = format(new Date(), 'yyyy-MM-dd')

      const res = await fetch(
        `/api/analytics/feedback?start_date=${startDate}&end_date=${endDate}&include_negative=true`
      )
      const data = await res.json()

      if (res.ok) {
        setStats(data.stats)
        setNegativeResponses(data.negative_responses || [])
      }
    } catch (error) {
      console.error("Failed to fetch feedback:", error)
    } finally {
      setLoading(false)
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    )
  }

  const satisfactionColor = (stats?.satisfaction_rate ?? 0) >= 70 
    ? "text-success" 
    : (stats?.satisfaction_rate ?? 0) >= 50 
      ? "text-warning" 
      : "text-destructive"

  return (
    <div className="container mx-auto p-6 space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <ThumbsUp className="h-6 w-6" />
            تحليلات التقييم
          </h1>
          <p className="text-muted-foreground">
            تتبع رضا العملاء عن ردود الذكاء الاصطناعي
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
          <Button variant="outline" size="sm" onClick={fetchFeedback}>
            <RefreshCw className="h-4 w-4 ml-1" />
            تحديث
          </Button>
        </div>
      </div>

      {/* Stats Grid */}
      <div className="grid gap-4 md:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">معدل الرضا</CardTitle>
            <TrendingUp className={`h-4 w-4 ${satisfactionColor}`} />
          </CardHeader>
          <CardContent>
            <div className={`text-2xl font-bold ${satisfactionColor}`}>
              {stats?.satisfaction_rate ?? 0}%
            </div>
            <p className="text-xs text-muted-foreground">من إجمالي التقييمات</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">تقييمات إيجابية</CardTitle>
            <ThumbsUp className="h-4 w-4 text-success" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-success">
              {stats?.positive ?? 0}
            </div>
            <p className="text-xs text-muted-foreground">👍 إعجاب</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">تقييمات سلبية</CardTitle>
            <ThumbsDown className="h-4 w-4 text-destructive" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-destructive">
              {stats?.negative ?? 0}
            </div>
            <p className="text-xs text-muted-foreground">👎 عدم إعجاب</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">إجمالي التقييمات</CardTitle>
            <AlertCircle className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats?.total ?? 0}</div>
            <p className="text-xs text-muted-foreground">تقييم</p>
          </CardContent>
        </Card>
      </div>

      {/* Negative Responses */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <ThumbsDown className="h-4 w-4 text-destructive" />
            ردود تحتاج تحسين
          </CardTitle>
          <CardDescription>
            ردود الذكاء الاصطناعي التي حصلت على تقييم سلبي
          </CardDescription>
        </CardHeader>
        <CardContent>
          {negativeResponses.length > 0 ? (
            <div className="space-y-3">
              {negativeResponses.map((response, i) => (
                <div 
                  key={response.message_id} 
                  className="p-3 rounded-lg border border-destructive/30 bg-destructive/10 dark:bg-destructive/30"
                >
                  <p className="text-sm">{response.content?.slice(0, 300)}...</p>
                  <div className="flex items-center gap-3 mt-2 text-xs text-muted-foreground">
                    {response.feedback_at && (
                      <span>
                        {format(new Date(response.feedback_at), 'MM/dd HH:mm')}
                      </span>
                    )}
                    <Badge variant="destructive" className="text-xs">
                      يحتاج مراجعة
                    </Badge>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-center text-muted-foreground py-8">
              لا توجد ردود سلبية 🎉
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
