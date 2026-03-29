"use client"

import { useState, useEffect } from "react"
import { 
  Users, 
  Loader2,
  RefreshCw,
  CalendarDays,
  Clock,
  UserCheck,
  UserX
} from "lucide-react"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { format, subDays } from "date-fns"

interface AgentStats {
  agent_id: string
  agent_name: string
  handoffs_accepted: number
  handoffs_declined: number
  avg_response_time_seconds: number | null
}

export default function ChatAgentsAnalyticsPage() {
  const [agents, setAgents] = useState<AgentStats[]>([])
  const [loading, setLoading] = useState(true)
  const [dateRange, setDateRange] = useState(30)

  useEffect(() => {
    fetchAgentStats()
  }, [dateRange])

  const fetchAgentStats = async () => {
    setLoading(true)
    try {
      const startDate = format(subDays(new Date(), dateRange), 'yyyy-MM-dd')
      const endDate = format(new Date(), 'yyyy-MM-dd')

      const res = await fetch(
        `/api/analytics/chat-agents?start_date=${startDate}&end_date=${endDate}`
      )
      const data = await res.json()

      if (res.ok) {
        setAgents(data.agents || [])
      }
    } catch (error) {
      console.error("Failed to fetch agent stats:", error)
    } finally {
      setLoading(false)
    }
  }

  const formatTime = (seconds: number | null) => {
    if (seconds === null) return "-"
    if (seconds < 60) return `${Math.round(seconds)} ث`
    if (seconds < 3600) return `${Math.round(seconds / 60)} د`
    return `${Math.round(seconds / 3600)} س`
  }

  const totalAccepted = agents.reduce((sum, a) => sum + a.handoffs_accepted, 0)
  const totalDeclined = agents.reduce((sum, a) => sum + a.handoffs_declined, 0)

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
            <Users className="h-6 w-6" />
            أداء الموظفين في المحادثات
          </h1>
          <p className="text-muted-foreground">
            إحصائيات استقبال طلبات التحويل للمحادثات المباشرة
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
          <Button variant="outline" size="sm" onClick={fetchAgentStats}>
            <RefreshCw className="h-4 w-4 ml-1" />
            تحديث
          </Button>
        </div>
      </div>

      {/* Summary */}
      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">طلبات مقبولة</CardTitle>
            <UserCheck className="h-4 w-4 text-success" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-success">{totalAccepted}</div>
            <p className="text-xs text-muted-foreground">طلب تم استقباله</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">طلبات مرفوضة</CardTitle>
            <UserX className="h-4 w-4 text-destructive" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-destructive">{totalDeclined}</div>
            <p className="text-xs text-muted-foreground">طلب تم رفضه</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">موظفين نشطين</CardTitle>
            <Users className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {agents.filter(a => a.handoffs_accepted > 0 || a.handoffs_declined > 0).length}
            </div>
            <p className="text-xs text-muted-foreground">من أصل {agents.length}</p>
          </CardContent>
        </Card>
      </div>

      {/* Agent List */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">أداء الموظفين</CardTitle>
          <CardDescription>
            إحصائيات كل موظف في استقبال طلبات التحويل
          </CardDescription>
        </CardHeader>
        <CardContent>
          {agents.length > 0 ? (
            <div className="space-y-3">
              {agents.map((agent) => (
                <div 
                  key={agent.agent_id} 
                  className="flex items-center gap-4 p-3 rounded-lg border"
                >
                  <Avatar className="h-10 w-10">
                    <AvatarFallback>
                      {agent.agent_name?.charAt(0) || '?'}
                    </AvatarFallback>
                  </Avatar>
                  
                  <div className="flex-1">
                    <p className="font-medium">{agent.agent_name || 'غير معروف'}</p>
                  </div>

                  <div className="flex items-center gap-4 text-sm">
                    <div className="flex items-center gap-1 text-success">
                      <UserCheck className="h-4 w-4" />
                      <span>{agent.handoffs_accepted}</span>
                    </div>
                    <div className="flex items-center gap-1 text-destructive">
                      <UserX className="h-4 w-4" />
                      <span>{agent.handoffs_declined}</span>
                    </div>
                    <div className="flex items-center gap-1 text-muted-foreground">
                      <Clock className="h-4 w-4" />
                      <span>{formatTime(agent.avg_response_time_seconds)}</span>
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
