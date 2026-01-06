"use client"

import { useState, useEffect } from "react"
import { 
  HelpCircle, 
  Loader2,
  RefreshCw,
  CalendarDays,
  Search,
  TrendingUp
} from "lucide-react"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { format, subDays } from "date-fns"

interface Question {
  question: string
  count: number
  last_asked: string
}

export default function QuestionsAnalyticsPage() {
  const [questions, setQuestions] = useState<Question[]>([])
  const [loading, setLoading] = useState(true)
  const [dateRange, setDateRange] = useState(30)

  useEffect(() => {
    fetchQuestions()
  }, [dateRange])

  const fetchQuestions = async () => {
    setLoading(true)
    try {
      const startDate = format(subDays(new Date(), dateRange), 'yyyy-MM-dd')
      const endDate = format(new Date(), 'yyyy-MM-dd')

      const res = await fetch(
        `/api/analytics/questions?start_date=${startDate}&end_date=${endDate}&limit=20`
      )
      const data = await res.json()

      if (res.ok) {
        setQuestions(data.questions || [])
      }
    } catch (error) {
      console.error("Failed to fetch questions:", error)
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

  return (
    <div className="container mx-auto p-6 space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <HelpCircle className="h-6 w-6" />
            أكثر الأسئلة شيوعاً
          </h1>
          <p className="text-muted-foreground">
            تحليل الاستفسارات الأكثر تكراراً من العملاء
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
          <Button variant="outline" size="sm" onClick={fetchQuestions}>
            <RefreshCw className="h-4 w-4 ml-1" />
            تحديث
          </Button>
        </div>
      </div>

      {/* Summary */}
      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">إجمالي الأسئلة</CardTitle>
            <Search className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {questions.reduce((sum, q) => sum + q.count, 0)}
            </div>
            <p className="text-xs text-muted-foreground">استفسار خلال الفترة</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">أسئلة فريدة</CardTitle>
            <HelpCircle className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{questions.length}</div>
            <p className="text-xs text-muted-foreground">سؤال مختلف</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">أكثر سؤال تكراراً</CardTitle>
            <TrendingUp className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {questions[0]?.count ?? 0}
            </div>
            <p className="text-xs text-muted-foreground">مرة</p>
          </CardContent>
        </Card>
      </div>

      {/* Questions List */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">قائمة الأسئلة الشائعة</CardTitle>
          <CardDescription>أكثر 20 سؤال تكراراً من العملاء</CardDescription>
        </CardHeader>
        <CardContent>
          {questions.length > 0 ? (
            <div className="space-y-3">
              {questions.map((q, i) => (
                <div 
                  key={i} 
                  className="flex items-start gap-3 p-3 rounded-lg border bg-muted/30"
                >
                  <Badge variant="outline" className="shrink-0 w-8 justify-center">
                    {i + 1}
                  </Badge>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium truncate">{q.question}</p>
                    <div className="flex items-center gap-3 mt-1 text-xs text-muted-foreground">
                      <span>{q.count} مرة</span>
                      <span>•</span>
                      <span>آخر سؤال: {format(new Date(q.last_asked), 'MM/dd HH:mm')}</span>
                    </div>
                  </div>
                </div>
              ))}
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
