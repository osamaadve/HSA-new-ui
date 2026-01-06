import { AppShell } from "@/components/layout/app-shell"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"

export default function ReportsPage() {
  return (
    <AppShell
      title="إعداد التقارير"
      description="ملفات ولوحات لمتابعة الأداء المالي والتشغيلي."
      breadcrumbs={[
        { label: "الرئيسية", href: "/dashboard" },
        { label: "إعداد التقارير" },
      ]}
      activeHref="/reports"
    >
      <Card>
        <CardHeader>
          <CardTitle>قوالب التقارير</CardTitle>
          <CardDescription>يمكن إضافة تقارير الذكاء الاصطناعي هنا لاحقًا.</CardDescription>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground">
            placeholder لتأكيد جاهزية المسار والتكامل مع التنقل الجانبي.
          </p>
        </CardContent>
      </Card>
    </AppShell>
  )
}

