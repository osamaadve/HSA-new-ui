"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { Layers3, Plus, RefreshCw, Building2, Users, Ticket, LayoutTemplate } from "lucide-react"
import useSWR from "swr"

import { AppShell } from "@/components/layout/app-shell"
import { StatCard } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { DataTable, type TableColumn } from "@/components/ui/table"
import { toast } from "@/components/ui/use-toast"
import {
  aiInsights,
  quickActions,
  ticketsTrend,
} from "@/lib/data/dashboard"
import { systemAdminNavigation } from "@/lib/navigation"
import { dashboardSWRConfig } from "@/lib/swr-config"

type Tenant = {
  id: string
  name: string
  subdomain: string
  subscription_tier: string
  status: string
  created_at: string
  user_count?: number
}

type DashboardStats = {
  totalTenants: number
  activeTenants: number
  inactiveTenants: number
  totalTickets: number
  totalUsers: number
  avgResponseTime: string
  totalTemplates: number
}

type DashboardData = {
  stats: DashboardStats
  recentTenants: Tenant[]
}

// Fetcher function for dashboard data
async function fetchDashboardData(): Promise<DashboardData> {
  const stats: DashboardStats = {
    totalTenants: 0,
    activeTenants: 0,
    inactiveTenants: 0,
    totalTickets: 0,
    totalUsers: 0,
    avgResponseTime: "--",
    totalTemplates: 0,
  }
  const recentTenants: Tenant[] = []

  try {
    // Fetch tenants (using RPC-based API)
    const tenantsRes = await fetch('/api/admin/tenants?limit=5&sort=created_at&order=desc')
    if (tenantsRes.ok) {
      const tenantsData = await tenantsRes.json()
      const tenants = tenantsData.tenants || []
      recentTenants.push(...tenants)

      // Calculate tenant stats
      const activeTenants = tenants.filter((t: Tenant) => t.status === 'active').length
      const total = tenantsData.pagination?.totalCount || tenantsData.meta?.total || tenants.length
      stats.totalTenants = total
      stats.activeTenants = activeTenants
      stats.inactiveTenants = total - activeTenants
    }

    // Fetch tickets count (using new RPC-based API)
    const ticketsRes = await fetch('/api/tickets?limit=1')
    if (ticketsRes.ok) {
      const ticketsData = await ticketsRes.json()
      stats.totalTickets = ticketsData.totalCount || ticketsData.meta?.total || 0
    }

    // Fetch users count (using new RPC-based API)
    const usersRes = await fetch('/api/users?limit=1')
    if (usersRes.ok) {
      const usersData = await usersRes.json()
      stats.totalUsers = usersData.totalCount || usersData.meta?.total || 0
    }

    // Fetch templates count
    const templatesRes = await fetch('/api/admin/templates')
    if (templatesRes.ok) {
      const templatesData = await templatesRes.json()
      const activeTemplates = (templatesData.templates || []).filter((t: any) => t.is_active)
      stats.totalTemplates = activeTemplates.length
    }

    // For now, keep avg response time as hardcoded
    stats.avgResponseTime = "2.4h"

  } catch (error) {
    console.error('Error fetching dashboard data:', error)
    throw error
  }

  return { stats, recentTenants }
}

export default function DashboardPage() {
  const router = useRouter()
  const [refreshing, setRefreshing] = useState(false)

  // Use SWR for dashboard data with cache-first loading
  const { data, error, isLoading, mutate } = useSWR<DashboardData>(
    '/dashboard-data',
    fetchDashboardData,
    {
      ...dashboardSWRConfig,
      onError: (err) => {
        console.error('Error loading dashboard:', err)
        toast({
          title: "خطأ",
          description: "فشل في تحميل بيانات لوحة التحكم",
          variant: "destructive",
        })
      }
    }
  )

  // Default values while loading or on error
  const stats = data?.stats || {
    totalTenants: 0,
    activeTenants: 0,
    inactiveTenants: 0,
    totalTickets: 0,
    totalUsers: 0,
    avgResponseTime: "--",
    totalTemplates: 0,
  }
  const recentTenants = data?.recentTenants || []

  const handleRefresh = async () => {
    setRefreshing(true)
    try {
      await mutate()
    } finally {
      setRefreshing(false)
    }
  }
  const dashboardMetrics = [
    {
      title: "إجمالي المستأجرين",
      value: isLoading ? "--" : stats.totalTenants.toString(),
      change: `${stats.activeTenants} نشط`,
      positive: true,
      trendValue: 5
    },
    {
      title: "المستأجرون النشطون",
      value: isLoading ? "--" : stats.activeTenants.toString(),
      change: "متصلين الآن",
      positive: true,
      trendValue: 2
    },
    {
      title: "المستأجرون غير النشطين",
      value: isLoading ? "--" : stats.inactiveTenants.toString(),
      change: "معلق أو قيد الانتظار",
      positive: stats.inactiveTenants === 0,
      trendValue: 0
    },
    {
      title: "إجمالي التذاكر",
      value: isLoading ? "--" : stats.totalTickets.toLocaleString(),
      change: "كل الوقت",
      positive: true,
      trendValue: 3
    },
    {
      title: "إجمالي المستخدمين",
      value: isLoading ? "--" : stats.totalUsers.toString(),
      change: "عبر جميع المستأجرين",
      positive: true,
      trendValue: 4
    },
    {
      title: "متوسط وقت الاستجابة",
      value: stats.avgResponseTime,
      change: "آخر 30 يوم",
      positive: true,
      trendValue: 12
    },
    {
      title: "القوالب",
      value: isLoading ? "--" : stats.totalTemplates.toString(),
      change: "القوالب النشطة",
      positive: true,
      trendValue: 0,
      href: "/templates"
    },
  ]

  const columns: TableColumn<Tenant>[] = [
    {
      key: "name",
      label: "اسم المستأجر",
      sortable: true,
      render: (_, row) => (
        <div className="space-y-1">
          <p className="font-medium">{row.name}</p>
          <p className="text-xs text-muted-foreground">
            {row.subdomain}
          </p>
        </div>
      ),
    },
    {
      key: "subscription_tier",
      label: "الاشتراك",
      render: (value) => (
        <Badge variant={value === "enterprise" ? "default" : "secondary"} size="sm">
          {String(value).charAt(0).toUpperCase() + String(value).slice(1)}
        </Badge>
      ),
    },
    {
      key: "status",
      label: "الحالة",
      render: (value) => (
        <Badge variant={value === "active" ? "success" : "warning"} size="sm">
          {String(value).charAt(0).toUpperCase() + String(value).slice(1)}
        </Badge>
      ),
    },
    {
      key: "created_at",
      label: "تاريخ الإنشاء",
      render: (value) => <span>{new Date(String(value)).toLocaleDateString()}</span>,
    },
  ]

  return (
    <AppShell
      navigation={systemAdminNavigation}
      title="لوحة التحكم"
      description="نظرة عامة شاملة على جميع المستأجرين والتذاكر وأداء النظام."
      breadcrumbs={[
        { label: "لوحة التحكم", href: "/dashboard" },
        { label: "نظرة عامة" }
      ]}
      activeHref="/dashboard"
      actions={
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="outline" size="sm" onClick={handleRefresh} disabled={isLoading || refreshing}>
            <RefreshCw className={`h-4 w-4 ${isLoading || refreshing ? 'animate-spin' : ''}`} />
            تحديث
          </Button>
        </div>
      }
    >
      {/* Metrics Cards */}
      <section className="grid gap-4 lg:grid-cols-3">
        {dashboardMetrics.map((metric) => (
          <StatCard
            key={metric.title}
            title={metric.title}
            value={metric.value}
            description={metric.change}
            trend={{ value: metric.trendValue, isPositive: metric.positive }}
            icon={
              metric.title.includes("مستأجر") ? (
                <Building2 className="h-5 w-5" />
              ) : metric.title.includes("مستخدم") ? (
                <Users className="h-5 w-5" />
              ) : (
                <Ticket className="h-5 w-5" />
              )
            }
            color={metric.positive ? "green" : "orange"}
          />
        ))}
      </section>

      {/* Tickets Trend Chart */}
      <section className="mt-6">
        <div className="rounded-2xl border border-border bg-card p-6 shadow-card-soft">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <p className="text-lg font-semibold">اتجاه التذاكر الشهري</p>
              <p className="text-sm text-muted-foreground">نظرة سريعة على الـ 6 أشهر الأخيرة</p>
            </div>
            <Badge variant="outline">بيانات حية</Badge>
          </div>
          <div className="flex items-end gap-4">
            {ticketsTrend.map((item) => (
              <div key={item.label} className="flex flex-1 flex-col items-center gap-2">
                <span className="text-sm font-medium">{item.value}</span>
                <div
                  className="w-full rounded-full bg-primary/20"
                  style={{ height: "160px" }}
                >
                  <div
                    className="w-full rounded-full bg-primary"
                    style={{ height: `${(item.value / 1200) * 160}px` }}
                  />
                </div>
                <span className="text-xs text-muted-foreground">{item.label}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Recent Tenants Table and Quick Actions */}
      <section className="mt-6 grid gap-6 lg:grid-cols-3">
        {/* Recent Tenants */}
        <div className="lg:col-span-2 rounded-2xl border border-border bg-card p-6 shadow-card-soft">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <p className="text-lg font-semibold">المستأجرون الأخيرون</p>
              <p className="text-sm text-muted-foreground">آخر عمليات التسجيل</p>
            </div>
            <Button variant="link" className="px-0" onClick={() => router.push('/tenants')}>
              عرض الكل
            </Button>
          </div>
          {isLoading ? (
            <div className="flex items-center justify-center py-8">
              <RefreshCw className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          ) : recentTenants.length > 0 ? (
            <DataTable
              columns={columns}
              data={recentTenants}
              sorting={{
                column: "name",
                direction: "asc",
                onSort: () => { },
              }}
            />
          ) : (
            <div className="flex items-center justify-center py-8 text-sm text-muted-foreground">
              لا يوجد مستأجرون
            </div>
          )}
        </div>

        {/* Quick Actions */}
        <div className="space-y-6">
          {/* Quick Actions Card */}
          <div className="rounded-2xl border border-border bg-card p-6 shadow-card-soft">
            <p className="mb-4 text-lg font-semibold">إجراءات سريعة</p>
            <div className="space-y-3">
              {quickActions.map((action) => (
                <button
                  key={action.label}
                  onClick={() => router.push(action.action)}
                  className="w-full rounded-2xl border border-dashed border-primary/40 bg-primary-50/50 p-4 text-left transition hover:border-primary hover:bg-primary-50 dark:bg-primary-900/10 dark:hover:bg-primary-900/20"
                >
                  <p className="font-semibold">{action.label}</p>
                  <p className="text-sm text-muted-foreground">{action.description}</p>
                </button>
              ))}
            </div>
          </div>

          {/* AI Insights Card */}
          <div className="space-y-4 rounded-2xl border border-border bg-card p-6 shadow-card-soft">
            <div className="flex items-center justify-between">
              <p className="text-lg font-semibold">رؤى الذكاء الاصطناعي</p>
              <Badge variant="success">نشط</Badge>
            </div>
            <ul className="space-y-3">
              {aiInsights.map((insight) => (
                <li key={insight.title} className="rounded-xl border border-border/60 p-4">
                  <p className="text-sm font-semibold">{insight.title}</p>
                  <p className="text-xs text-muted-foreground">{insight.detail}</p>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>
    </AppShell>
  )
}
