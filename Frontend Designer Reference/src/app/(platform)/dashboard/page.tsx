"use client"

import { Layers3, Plus, RefreshCw } from "lucide-react"

import { AppShell } from "@/components/layout/app-shell"
import { StatCard } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { DataTable, type TableColumn } from "@/components/ui/table"
import {
  aiInsights,
  dashboardMetrics,
  quickActions,
  recentCompanies,
  ticketsTrend,
} from "@/data/dashboard"

export default function DashboardPage() {
  const columns: TableColumn<(typeof recentCompanies)[number]>[] = [
    {
      key: "name",
      label: "اسم الشركة",
      sortable: true,
      render: (_, row) => (
        <div className="space-y-1">
          <p className="font-medium">{row.name}</p>
          <p className="text-xs text-muted-foreground" dir="ltr">
            {row.domain}
          </p>
        </div>
      ),
    },
    {
      key: "users",
      label: "عدد المستخدمين",
      sortable: true,
    },
    {
      key: "teams",
      label: "عدد الفرق",
      sortable: true,
    },
    {
      key: "status",
      label: "الحالة",
      render: (value) => (
        <Badge variant={value === "نشطة" ? "success" : "warning"} size="sm">
          {value}
        </Badge>
      ),
    },
    {
      key: "createdAt",
      label: "تاريخ الإنشاء",
    },
  ]

  return (
    <AppShell
      title="لوحة التحكم"
      description="رؤية شاملة لكل الشركات، التذاكر، وأداء الذكاء الاصطناعي."
      breadcrumbs={[{ label: "الرئيسية", href: "/dashboard" }, { label: "لوحة التحكم" }]}
      activeHref="/dashboard"
    // Removed action buttons (Refresh and Create Ticket) - preserved for reuse
    // actions={
    //   <div className="flex flex-wrap justify-end gap-2">
    //     <Button variant="outline" size="sm">
    //       <RefreshCw className="h-4 w-4" />
    //       تحديث
    //     </Button>
    //     <Button size="sm">
    //       <Plus className="h-4 w-4" />
    //       إنشاء تذكرة
    //     </Button>
    //   </div>
    // }
    >
      <section className="grid gap-4 lg:grid-cols-3">
        {dashboardMetrics.map((metric) => (
          <StatCard
            key={metric.title}
            title={metric.title}
            value={metric.value}
            description={metric.change}
            trend={{ value: metric.trendValue, isPositive: metric.positive }}
            icon={<Layers3 className="h-5 w-5" />}
            color={metric.positive ? "green" : "orange"}
          />
        ))}
      </section>

      <section className="mt-6">
        <div className="rounded-2xl border border-border bg-card p-6 shadow-card-soft">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <p className="text-lg font-semibold">اتجاه التذاكر الشهري</p>
              <p className="text-sm text-muted-foreground">قراءة سريعة للستة أشهر الماضية</p>
            </div>
            <Badge variant="outline">بيانات محدثة</Badge>
          </div>
          <div className="flex items-end gap-4" dir="ltr">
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
        {/* Removed AI Statistics card - preserved for reuse */}
        {/* <div className="space-y-4 rounded-2xl border border-border bg-card p-6 shadow-card-soft">
          <div className="flex items-center justify-between">
            <p className="text-lg font-semibold">إحصائيات الذكاء الاصطناعي</p>
            <Badge variant="success">مستقر</Badge>
          </div>
          <ul className="space-y-3">
            {aiInsights.map((insight) => (
              <li key={insight.title} className="rounded-xl border border-border/60 p-4">
                <p className="text-sm font-semibold">{insight.title}</p>
                <p className="text-xs text-muted-foreground">{insight.detail}</p>
              </li>
            ))}
          </ul>
        </div> */}
      </section>

      <section className="mt-6">
        {/* Removed Quick Actions card - preserved for reuse */}
        {/* <div className="rounded-2xl border border-border bg-card p-6 shadow-card-soft">
          <p className="mb-4 text-lg font-semibold">إجراءات سريعة</p>
          <div className="space-y-3">
            {quickActions.map((action) => (
              <button
                key={action.label}
                className="w-full rounded-2xl border border-dashed border-primary/40 bg-primary-50/50 p-4 text-right transition hover:border-primary hover:bg-primary-50"
              >
                <p className="font-semibold">{action.label}</p>
                <p className="text-sm text-muted-foreground">{action.description}</p>
              </button>
            ))}
          </div>
        </div> */}
        <div className="rounded-2xl border border-border bg-card p-6 shadow-card-soft">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <p className="text-lg font-semibold">أحدث الشركات</p>
              <p className="text-sm text-muted-foreground">مراقبة الاست onboarding</p>
            </div>
            <Button variant="link" className="px-0">
              عرض الكل
            </Button>
          </div>
          <DataTable
            columns={columns}
            data={recentCompanies}
            sorting={{
              column: "name",
              direction: "asc",
              onSort: () => { },
            }}
          />
        </div>
      </section>
    </AppShell>
  )
}

