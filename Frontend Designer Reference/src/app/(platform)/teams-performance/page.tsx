import { AppShell } from "@/components/layout/app-shell"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"

export default function TeamsPerformancePage() {
  return (
    <AppShell
      title="أداء الفرق"
      description="رصد مؤشرات SLA ورضا العملاء لكل فريق."
      breadcrumbs={[
        { label: "الرئيسية", href: "/dashboard" },
        { label: "أداء الفرق" },
      ]}
      activeHref="/teams-performance"
    >
      <Card>
        <CardHeader>
          <CardTitle>لوحة المتابعة</CardTitle>
          <CardDescription>ستعرض هنا المخططات التفصيلية لكل فريق.</CardDescription>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground">
            placeholder لضمان اكتمال تجربة التنقل حتى يتم بناء البيانات الحية.
          </p>
        </CardContent>
      </Card>
    </AppShell>
  )
}

