'use client'

import { useState, useEffect } from 'react'
import {
  Bot, BarChart3, MessageSquare, Users, Activity, RefreshCw,
  Phone, MessageCircle, Instagram, Send, Music2, Loader2,
  TrendingUp, Clock, ArrowLeft,
} from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'
import Link from 'next/link'

// =====================================================
// TYPES
// =====================================================

interface PlatformStat {
  channel: string
  total_sessions: number
  total_messages: number
  active_sessions: number
  ai_messages: number
  user_messages: number
}

interface AnalyticsData {
  total_conversations: number
  total_messages: number
  active_sessions: number
  avg_messages_per_session: number
  platform_stats: PlatformStat[]
  date_from: string
  date_to: string
}

// =====================================================
// PLATFORM CONFIG
// =====================================================

const platformConfig: Record<string, {
  icon: typeof MessageCircle
  color: string
  bgColor: string
  barColor: string
  label: string
}> = {
  whatsapp: {
    icon: Phone,
    color: 'text-success',
    bgColor: 'bg-success/10 dark:bg-success/30',
    barColor: 'bg-success',
    label: 'واتساب',
  },
  messenger: {
    icon: MessageCircle,
    color: 'text-primary',
    bgColor: 'bg-primary/10 dark:bg-primary/30',
    barColor: 'bg-primary',
    label: 'ماسنجر',
  },
  instagram: {
    icon: Instagram,
    color: 'text-primary',
    bgColor: 'bg-primary/10 dark:bg-primary/30',
    barColor: 'bg-primary',
    label: 'انستغرام',
  },
  telegram: {
    icon: Send,
    color: 'text-primary',
    bgColor: 'bg-primary/10 dark:bg-primary/30',
    barColor: 'bg-primary',
    label: 'تليجرام',
  },
  tiktok: {
    icon: Music2,
    color: 'text-foreground dark:text-muted-foreground/50',
    bgColor: 'bg-background /30',
    barColor: 'bg-foreground/70',
    label: 'تيك توك',
  },
}

// =====================================================
// MAIN PAGE
// =====================================================

export default function AIConversationAnalyticsPage() {
  const [analytics, setAnalytics] = useState<AnalyticsData | null>(null)
  const [loading, setLoading] = useState(true)
  const [period, setPeriod] = useState<'7d' | '30d' | '90d'>('7d')
  const [refreshKey, setRefreshKey] = useState(0)

  useEffect(() => {
    async function loadAnalytics() {
      setLoading(true)
      try {
        const now = new Date()
        const daysMap = { '7d': 7, '30d': 30, '90d': 90 }
        const dateFrom = new Date(now.getTime() - daysMap[period] * 24 * 60 * 60 * 1000)

        const params = new URLSearchParams({
          date_from: dateFrom.toISOString(),
          date_to: now.toISOString(),
        })

        const response = await fetch(`/api/manager/conversation-analytics?${params}`)
        if (response.ok) {
          const data = await response.json()
          setAnalytics(data.data || null)
        }
      } catch (error) {
        console.error('Error loading analytics:', error)
      } finally {
        setLoading(false)
      }
    }
    loadAnalytics()
  }, [period, refreshKey])

  const maxMessages = analytics?.platform_stats
    ? Math.max(...analytics.platform_stats.map((s) => s.total_messages), 1)
    : 1

  const totalPlatformSessions = analytics?.platform_stats
    ? analytics.platform_stats.reduce((sum, s) => sum + s.total_sessions, 0)
    : 0

  if (loading && !analytics) {
    return (
      <div className="flex h-[60vh] items-center justify-center">
        <div className="text-center space-y-3">
          <Loader2 className="h-8 w-8 animate-spin text-primary mx-auto" />
          <p className="text-muted-foreground">جاري تحميل التحليلات...</p>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-3 mb-1">
            <Link href="/manager-ai-conversations">
              <Button variant="ghost" size="icon" className="shrink-0">
                <ArrowLeft className="h-5 w-5" />
              </Button>
            </Link>
            <h1 className="text-3xl font-heading font-bold tracking-tight flex items-center gap-3">
              <BarChart3 className="h-8 w-8 text-primary" />
              تحليلات محادثات الذكاء الاصطناعي
            </h1>
          </div>
          <p className="text-muted-foreground mt-1 me-12">
            نظرة شاملة على أداء المساعد الذكي عبر جميع المنصات
          </p>
        </div>
        <div className="flex items-center gap-2">
          {(['7d', '30d', '90d'] as const).map((p) => (
            <Button
              key={p}
              variant={period === p ? 'default' : 'outline'}
              size="sm"
              onClick={() => setPeriod(p)}
            >
              {p === '7d' ? '7 أيام' : p === '30d' ? '30 يوم' : '90 يوم'}
            </Button>
          ))}
          <Button
            variant="outline"
            size="icon"
            onClick={() => setRefreshKey((k) => k + 1)}
            disabled={loading}
          >
            <RefreshCw className={cn('h-4 w-4', loading && 'animate-spin')} />
          </Button>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Card className="bg-gradient-to-br from-primary/10 to-transparent border-primary/30">
          <CardContent className="p-5">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-muted-foreground">إجمالي المحادثات</p>
                <p className="text-3xl font-heading font-bold text-primary mt-1">
                  {analytics?.total_conversations || 0}
                </p>
              </div>
              <MessageSquare className="h-10 w-10 text-primary/40" />
            </div>
          </CardContent>
        </Card>

        <Card className="bg-gradient-to-br from-success/10 to-transparent border-success/30">
          <CardContent className="p-5">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-muted-foreground">إجمالي الرسائل</p>
                <p className="text-3xl font-heading font-bold text-success mt-1">
                  {analytics?.total_messages || 0}
                </p>
              </div>
              <Activity className="h-10 w-10 text-success/40" />
            </div>
          </CardContent>
        </Card>

        <Card className="bg-gradient-to-br from-warning/10 to-transparent border-warning/30">
          <CardContent className="p-5">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-muted-foreground">جلسات نشطة الآن</p>
                <p className="text-3xl font-heading font-bold text-warning mt-1">
                  {analytics?.active_sessions || 0}
                </p>
              </div>
              <Users className="h-10 w-10 text-warning/40" />
            </div>
          </CardContent>
        </Card>

        <Card className="bg-gradient-to-br from-primary/10 to-transparent border-primary/30">
          <CardContent className="p-5">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-muted-foreground">متوسط الرسائل/جلسة</p>
                <p className="text-3xl font-heading font-bold text-primary mt-1">
                  {analytics?.avg_messages_per_session || 0}
                </p>
              </div>
              <TrendingUp className="h-10 w-10 text-primary/40" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Platform Distribution */}
      <div className="grid gap-6 lg:grid-cols-2">
        {/* Messages by Platform */}
        <Card>
          <CardHeader>
            <CardTitle className="text-lg flex items-center gap-2">
              <BarChart3 className="h-5 w-5" />
              الرسائل حسب المنصة
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {analytics?.platform_stats && analytics.platform_stats.length > 0 ? (
              analytics.platform_stats
                .sort((a, b) => b.total_messages - a.total_messages)
                .map((stat) => {
                  const config = platformConfig[stat.channel]
                  if (!config) return null
                  const Icon = config.icon
                  const percentage = maxMessages > 0
                    ? Math.round((stat.total_messages / maxMessages) * 100)
                    : 0

                  return (
                    <div key={stat.channel} className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <Icon className={cn('h-4 w-4', config.color)} />
                          <span className="text-sm font-medium">{config.label}</span>
                        </div>
                        <span className="text-sm font-bold">{stat.total_messages}</span>
                      </div>
                      <div className="h-3 rounded-full bg-muted overflow-hidden">
                        <div
                          className={cn('h-full rounded-full transition-all duration-500', config.barColor)}
                          style={{ width: `${percentage}%` }}
                        />
                      </div>
                    </div>
                  )
                })
            ) : (
              <div className="text-center py-8 text-muted-foreground">
                <BarChart3 className="h-12 w-12 mx-auto mb-2 opacity-30" />
                <p>لا توجد بيانات للفترة المحددة</p>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Sessions by Platform */}
        <Card>
          <CardHeader>
            <CardTitle className="text-lg flex items-center gap-2">
              <Clock className="h-5 w-5" />
              الجلسات حسب المنصة
            </CardTitle>
          </CardHeader>
          <CardContent>
            {analytics?.platform_stats && analytics.platform_stats.length > 0 ? (
              <div className="space-y-4">
                {analytics.platform_stats
                  .sort((a, b) => b.total_sessions - a.total_sessions)
                  .map((stat) => {
                    const config = platformConfig[stat.channel]
                    if (!config) return null
                    const Icon = config.icon
                    const sessionPercent = totalPlatformSessions > 0
                      ? Math.round((stat.total_sessions / totalPlatformSessions) * 100)
                      : 0

                    return (
                      <div key={stat.channel} className={cn('rounded-lg p-4 border', config.bgColor)}>
                        <div className="flex items-center justify-between mb-3">
                          <div className="flex items-center gap-2">
                            <Icon className={cn('h-5 w-5', config.color)} />
                            <span className="font-semibold">{config.label}</span>
                          </div>
                          <Badge variant="secondary">{sessionPercent}%</Badge>
                        </div>
                        <div className="grid grid-cols-3 gap-3 text-center">
                          <div>
                            <p className="text-lg font-bold">{stat.total_sessions}</p>
                            <p className="text-[10px] text-muted-foreground">جلسة</p>
                          </div>
                          <div>
                            <p className="text-lg font-bold">{stat.active_sessions}</p>
                            <p className="text-[10px] text-muted-foreground">نشطة</p>
                          </div>
                          <div>
                            <p className="text-lg font-bold">{stat.ai_messages}</p>
                            <p className="text-[10px] text-muted-foreground">رد ذكي</p>
                          </div>
                        </div>
                      </div>
                    )
                  })}
              </div>
            ) : (
              <div className="text-center py-8 text-muted-foreground">
                <Clock className="h-12 w-12 mx-auto mb-2 opacity-30" />
                <p>لا توجد بيانات للفترة المحددة</p>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* AI vs User Messages */}
      {analytics?.platform_stats && analytics.platform_stats.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-lg flex items-center gap-2">
              <Bot className="h-5 w-5" />
              مقارنة رسائل الذكاء الاصطناعي والعملاء
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
              {analytics.platform_stats
                .sort((a, b) => b.total_messages - a.total_messages)
                .map((stat) => {
                  const config = platformConfig[stat.channel]
                  if (!config) return null
                  const Icon = config.icon
                  const totalMsgs = stat.ai_messages + stat.user_messages
                  const aiPercent = totalMsgs > 0
                    ? Math.round((stat.ai_messages / totalMsgs) * 100)
                    : 0

                  return (
                    <div key={stat.channel} className="text-center space-y-3">
                      <div className="flex items-center justify-center gap-2">
                        <Icon className={cn('h-4 w-4', config.color)} />
                        <span className="text-sm font-medium">{config.label}</span>
                      </div>
                      {/* Simple donut visual */}
                      <div className="relative mx-auto w-20 h-20">
                        <svg viewBox="0 0 36 36" className="w-full h-full">
                          <path
                            className="text-muted"
                            strokeDasharray="100, 100"
                            d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="3"
                          />
                          <path
                            className={config.color}
                            strokeDasharray={`${aiPercent}, 100`}
                            d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="3"
                            strokeLinecap="round"
                          />
                        </svg>
                        <div className="absolute inset-0 flex items-center justify-center">
                          <span className="text-sm font-bold">{aiPercent}%</span>
                        </div>
                      </div>
                      <div className="space-y-1 text-xs text-muted-foreground">
                        <p>🤖 {stat.ai_messages} رد</p>
                        <p>👤 {stat.user_messages} رسالة</p>
                      </div>
                    </div>
                  )
                })}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  )
}
