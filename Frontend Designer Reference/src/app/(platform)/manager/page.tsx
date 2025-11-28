import { AppShell } from "@/components/layout/app-shell"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { managerNavigation } from "@/data/navigation"

export default function ManagerPage() {
  return (
    <AppShell
      navigation={managerNavigation}
      title="لوحة المدير"
      description="نظرة خاصة بمديري الفرق تشمل مؤشرات الأداء."
      breadcrumbs={[
        { label: "الرئيسية", href: "/manager" },
        { label: "لوحة المدير" },
      ]}
      activeHref="/manager"
    >
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>التذاكر قيد المتابعة</CardTitle>
            <CardDescription>مقسمة حسب الفرق المسؤولة.</CardDescription>
          </CardHeader>
          <CardContent className="text-sm text-muted-foreground">
            هذه الواجهة توفر تحكمًا مبسطًا يستهدف مديري الشركات دون صلاحيات النظام الكامل.
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>المهام العاجلة</CardTitle>
            <CardDescription>طلبات تنتظر اعتماد المدير.</CardDescription>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-muted-foreground">لا توجد مهام عاجلة حاليًا.</p>
          </CardContent>
        </Card>
      </div>
    </AppShell>
  )
}

