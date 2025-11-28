"use client"

import { useParams } from "next/navigation"
import { zodResolver } from "@hookform/resolvers/zod"
import { useForm } from "react-hook-form"
import { Plus, UploadCloud, Pencil, Trash2 } from "lucide-react"

import { AppShell } from "@/components/layout/app-shell"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { Checkbox } from "@/components/ui/checkbox"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { DataTable, type TableColumn } from "@/components/ui/table"
import { toast } from "@/components/ui/use-toast"
import {
  emailSettingsSchema,
  ticketSettingsSchema,
  type EmailSettingsFormValues,
  type TicketSettingsFormValues,
} from "@/lib/schemas"

const users = [
  { id: "u-1", name: "أحمد يوسف", email: "ahmed@bayan.io", role: "مدير", status: "نشط" },
  { id: "u-2", name: "ليان محمد", email: "layan@bayan.io", role: "وكيل", status: "نشط" },
  { id: "u-3", name: "سارة علي", email: "sara@bayan.io", role: "مراقب", status: "معلق" },
]

const teams = [
  { id: "t-1", name: "فريق الدعم العام", method: "توزيع تلقائي", tickets: 320 },
  { id: "t-2", name: "فريق VIP", method: "توزيع مهاري", tickets: 88 },
]

const activityLog = [
  { id: "a-1", action: "تحديث خطة الاشتراك", actor: "مدير النظام", date: "12 مايو 2025" },
  { id: "a-2", action: "إضافة وكيل جديد", actor: "ليان محمد", date: "09 مايو 2025" },
  { id: "a-3", action: "تعديل إعدادات البريد", actor: "نظام الذكاء الاصطناعي", date: "05 مايو 2025" },
]

export default function CompanySettingsPage() {
  const params = useParams<{ companyId: string }>()
  const companyId = params.companyId ?? "bayan"

  const ticketForm = useForm<TicketSettingsFormValues>({
    resolver: zodResolver(ticketSettingsSchema),
    defaultValues: {
      defaultPriority: "high",
      reopenWindowHours: "48",
      autoAssign: true,
      slaTemplate: "enterprise",
    },
  })

  const emailForm = useForm<EmailSettingsFormValues>({
    resolver: zodResolver(emailSettingsSchema),
    defaultValues: {
      smtpHost: "smtp.bayan.io",
      smtpPort: "587",
      senderName: "دعم بيان",
      senderAddress: "support@bayan.io",
      templateName: "إشعار إنشاء تذكرة",
    },
  })

  const userColumns: TableColumn<(typeof users)[number]>[] = [
    { key: "name", label: "الاسم" },
    {
      key: "email",
      label: "البريد",
      render: (value) => (
        <span dir="ltr" className="font-mono text-xs">
          {value}
        </span>
      ),
    },
    { key: "role", label: "الدور" },
    {
      key: "status",
      label: "الحالة",
      render: (value) => (
        <Badge variant={value === "نشط" ? "success" : "warning"} size="sm">
          {value}
        </Badge>
      ),
    },
  ]

  const teamColumns: TableColumn<(typeof teams)[number]>[] = [
    { key: "name", label: "اسم الفريق" },
    { key: "method", label: "طريقة التوزيع" },
    { key: "tickets", label: "التذاكر النشطة" },
  ]

  const settingsTabs = [
    "overview",
    "users",
    "teams",
    "tickets",
    "email",
    "notifications",
    "knowledge",
    "integrations",
  ]

  return (
    <AppShell
      title={`إعدادات الشركة: ${companyId.toUpperCase()}`}
      description="إدارة متكاملة لجميع إعدادات المستأجر."
      breadcrumbs={[
        { label: "الرئيسية", href: "/dashboard" },
        { label: "إدارة الشركات", href: "/companies" },
        { label: "إعدادات الشركة" },
      ]}
      activeHref="/companies"
    >
      <Tabs defaultValue="overview" className="flex flex-col gap-4 lg:flex-row" orientation="vertical">
        <TabsList className="flex flex-col gap-2 rounded-2xl bg-muted/40 p-2 lg:w-56">
          {settingsTabs.map((tab) => (
            <TabsTrigger
              key={tab}
              value={tab}
              className="justify-between rounded-xl px-4 py-2 data-[state=active]:bg-card"
            >
              {tabLabel(tab)}
              <span className="text-xs text-muted-foreground">↲</span>
            </TabsTrigger>
          ))}
        </TabsList>
        <div className="flex-1">
          <TabsContent value="overview" className="rounded-2xl border border-border bg-card p-6">
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
              <OverviewTile label="معلومات الشركة" value="شركة بيان الرقمية" />
              <OverviewTile label="عدد المستخدمين" value="92" />
              <OverviewTile label="الفرق" value="6" />
              <OverviewTile label="الاشتراك" value="Enterprise AI" />
            </div>
            <div className="mt-6 grid gap-4 lg:grid-cols-2">
              <Card>
                <CardHeader>
                  <CardTitle>سجل النشاط</CardTitle>
                  <CardDescription>آخر التعديلات على إعدادات المستأجر.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  {activityLog.map((item) => (
                    <div key={item.id} className="rounded-xl border border-border/60 p-3">
                      <p className="text-sm font-semibold">{item.action}</p>
                      <p className="text-xs text-muted-foreground">
                        {item.actor} • {item.date}
                      </p>
                    </div>
                  ))}
                </CardContent>
              </Card>
              <Card>
                <CardHeader>
                  <CardTitle>مستويات الاستخدام</CardTitle>
                  <CardDescription>موراد المنصة المستهلكة لهذا المستأجر.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  {usageStats.map((stat) => (
                    <div key={stat.label}>
                      <div className="flex items-center justify-between text-sm">
                        <span>{stat.label}</span>
                        <span className="font-semibold">{stat.value}</span>
                      </div>
                      <div className="h-2 rounded-full bg-muted">
                        <div
                          className="h-2 rounded-full bg-primary"
                          style={{ width: `${stat.percentage}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </CardContent>
              </Card>
            </div>
          </TabsContent>

          <TabsContent value="users" className="rounded-2xl border border-border bg-card p-6">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-lg font-semibold">إدارة المستخدمين</p>
                <p className="text-sm text-muted-foreground">تحكم كامل بالأدوار والدعوات.</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button>
                  <Plus className="h-4 w-4" />
                  إضافة مستخدم
                </Button>
                <Button variant="outline">دعوة مستخدم</Button>
              </div>
            </div>
            <DataTable columns={userColumns} data={users} />
          </TabsContent>

          <TabsContent value="teams" className="rounded-2xl border border-border bg-card p-6">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-lg font-semibold">إدارة الفريق</p>
                <p className="text-sm text-muted-foreground">راقب طرق توزيع التذاكر.</p>
              </div>
              <div className="flex gap-2">
                <Button>
                  <Plus className="h-4 w-4" />
                  إنشاء فريق
                </Button>
                <Button variant="outline">تعديل طريقة التوزيع</Button>
              </div>
            </div>
            <DataTable columns={teamColumns} data={teams} />
          </TabsContent>

          <TabsContent value="tickets" className="rounded-2xl border border-border bg-card p-6">
            <div className="mb-6 flex items-center justify-between" dir="rtl">
              <div>
                <p className="text-lg font-semibold">إعدادات التذاكر - مستويات الأولوية</p>
                <p className="text-sm text-muted-foreground">
                  تحكم في الأولويات وأوقات الاستجابة والحل.
                </p>
              </div>
              <Button>
                <Plus className="h-4 w-4" />
                إضافة مستوى أولوية
              </Button>
            </div>
            <DataTable
              columns={[
                {
                  key: "name",
                  label: "الاسم",
                  render: (value) => <span className="font-medium">{value}</span>,
                },
                {
                  key: "level",
                  label: "المستوى",
                  render: (value) => <span className="text-center">{value}</span>,
                },
                {
                  key: "color",
                  label: "اللون",
                  render: (value) => (
                    <div className="flex items-center gap-2">
                      <div
                        className="h-6 w-12 rounded-md border border-border"
                        style={{ backgroundColor: value }}
                      />
                      <span className="font-mono text-xs text-muted-foreground">{value}</span>
                    </div>
                  ),
                },
                {
                  key: "responseTime",
                  label: "وقت الاستجابة (ساعة)",
                  render: (value) => <span>{value} ساعة</span>,
                },
                {
                  key: "resolutionTime",
                  label: "وقت الحل (ساعة)",
                  render: (value) => <span>{value} ساعة</span>,
                },
                {
                  key: "isDefault",
                  label: "افتراضي",
                  render: (value) =>
                    value ? (
                      <Badge variant="success" size="sm">
                        افتراضي
                      </Badge>
                    ) : null,
                },
                {
                  key: "actions",
                  label: "الإجراءات",
                  render: () => (
                    <div className="flex gap-2">
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => toast({ title: "تعديل الأولوية" })}
                      >
                        <Pencil className="h-4 w-4" />
                        تعديل
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => toast({ title: "حذف الأولوية" })}
                      >
                        <Trash2 className="h-4 w-4" />
                        حذف
                      </Button>
                    </div>
                  ),
                },
              ]}
              data={[
                {
                  id: "1",
                  name: "حرج",
                  level: 1,
                  color: "#ef4444",
                  responseTime: 1,
                  resolutionTime: 4,
                  isDefault: false,
                },
                {
                  id: "2",
                  name: "عالي",
                  level: 2,
                  color: "#f59e0b",
                  responseTime: 4,
                  resolutionTime: 24,
                  isDefault: true,
                },
                {
                  id: "3",
                  name: "متوسط",
                  level: 3,
                  color: "#3b82f6",
                  responseTime: 8,
                  resolutionTime: 48,
                  isDefault: false,
                },
                {
                  id: "4",
                  name: "منخفض",
                  level: 4,
                  color: "#10b981",
                  responseTime: 24,
                  resolutionTime: 72,
                  isDefault: false,
                },
              ]}
            />
            <div className="mt-6 flex justify-end">
              <Button variant="outline">
                حفظ جميع التغييرات
              </Button>
            </div>
          </TabsContent>

          <TabsContent value="email" className="rounded-2xl border border-border bg-card p-6">
            <div className="mb-6">
              <p className="text-lg font-semibold">إعدادات البريد الإلكتروني</p>
              <p className="text-sm text-muted-foreground">
                تحكم في SMTP وعناوين المرسل وقوالب الرسائل.
              </p>
            </div>
            <form
              className="grid gap-4 md:grid-cols-2"
              onSubmit={emailForm.handleSubmit((data) =>
                toast({ title: "تم تحديث إعدادات البريد", description: JSON.stringify(data) }),
              )}
            >
              <Input
                label="مضيف SMTP"
                placeholder="smtp.domain.com"
                {...emailForm.register("smtpHost")}
                error={emailForm.formState.errors.smtpHost?.message}
              />
              <Input
                label="منفذ SMTP"
                placeholder="587"
                {...emailForm.register("smtpPort")}
                error={emailForm.formState.errors.smtpPort?.message}
              />
              <Input
                label="اسم المرسل"
                {...emailForm.register("senderName")}
                error={emailForm.formState.errors.senderName?.message}
              />
              <Input
                label="عنوان المرسل"
                dir="ltr"
                {...emailForm.register("senderAddress")}
                error={emailForm.formState.errors.senderAddress?.message}
              />
              <Input
                label="قالب الرسائل"
                {...emailForm.register("templateName")}
                error={emailForm.formState.errors.templateName?.message}
              />
              <div className="flex flex-col gap-2 md:col-span-2">
                <label className="text-sm font-medium text-foreground">قوالب HTML</label>
                <Button variant="outline">
                  <UploadCloud className="h-4 w-4" />
                  رفع قالب جديد
                </Button>
              </div>
              <Button type="submit" className="md:col-span-2">
                حفظ إعدادات البريد
              </Button>
            </form>
          </TabsContent>

          <TabsContent value="notifications" className="rounded-2xl border border-border bg-card p-6 space-y-4">
            <SectionHeading title="إعدادات الإشعارات" description="حدد القنوات والأحداث النشطة." />
            <NotificationRow label="البريد الإلكتروني" description="إرسال إشعارات عبر البريد" />
            <NotificationRow label="الرسائل داخل النظام" description="تنبيهات فورية داخل لوحة التحكم" />
            <NotificationRow label="Webhooks" description="إرسال الأحداث إلى الأنظمة الخارجية" />
          </TabsContent>

          <TabsContent value="knowledge" className="rounded-2xl border border-border bg-card p-6 space-y-4">
            <SectionHeading title="قاعدة المعرفة" description="إدارة الوثائق والمقالات والتصنيفات." />
            <Button>
              <UploadCloud className="h-4 w-4" />
              رفع وثيقة
            </Button>
            <Button variant="outline">إدارة المقالات</Button>
            <Button variant="ghost">تنظيم التصنيفات</Button>
          </TabsContent>

          <TabsContent value="integrations" className="rounded-2xl border border-border bg-card p-6 space-y-6">
            <SectionHeading title="التكاملات" description="مفاتيح API و Webhooks والوضع الحالي." />
            <Card>
              <CardHeader>
                <CardTitle>مفاتيح API</CardTitle>
                <CardDescription>قم بتدوير المفتاح أو إنشاء مفتاح جديد.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="flex items-center justify-between rounded-xl border border-border/60 p-3">
                  <span dir="ltr" className="font-mono text-xs">
                    sk_live_4f2D...98Q
                  </span>
                  <Button variant="outline" size="sm">
                    نسخ
                  </Button>
                </div>
                <Button size="sm">إنشاء مفتاح جديد</Button>
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle>Webhooks</CardTitle>
                <CardDescription>مزامنة الأحداث مع الأنظمة الخارجية.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <OverviewTile label="عدد التكاملات" value="5" />
                <OverviewTile label="الحالة" value="كل القنوات نشطة" />
              </CardContent>
            </Card>
          </TabsContent>
        </div>
      </Tabs>
    </AppShell>
  )
}

const tabLabel = (value: string) => {
  switch (value) {
    case "overview":
      return "نظرة عامة"
    case "users":
      return "إدارة المستخدمين"
    case "teams":
      return "إدارة الفريق"
    case "tickets":
      return "إعدادات التذاكر"
    case "email":
      return "إعدادات البريد الإلكتروني"
    case "notifications":
      return "إعدادات الإشعارات"
    case "knowledge":
      return "قاعدة المعرفة"
    case "integrations":
      return "التكاملات"
    default:
      return value
  }
}

const OverviewTile = ({ label, value }: { label: string; value: string }) => (
  <div className="rounded-2xl border border-border/70 bg-muted/30 p-4 text-center">
    <p className="text-sm text-muted-foreground">{label}</p>
    <p className="text-2xl font-semibold">{value}</p>
  </div>
)

const usageStats = [
  { label: "حجم قاعدة البيانات", value: "68%", percentage: 68 },
  { label: "المرفقات", value: "54%", percentage: 54 },
  { label: "سعة التذاكر", value: "82%", percentage: 82 },
]

const SectionHeading = ({ title, description }: { title: string; description: string }) => (
  <div>
    <p className="text-lg font-semibold">{title}</p>
    <p className="text-sm text-muted-foreground">{description}</p>
  </div>
)

const NotificationRow = ({ label, description }: { label: string; description: string }) => (
  <div className="flex items-center justify-between rounded-2xl border border-border/70 bg-muted/30 p-4">
    <div>
      <p className="font-medium">{label}</p>
      <p className="text-sm text-muted-foreground">{description}</p>
    </div>
    <Button variant="outline" size="sm">
      تنشيط/تعطيل
    </Button>
  </div>
)

