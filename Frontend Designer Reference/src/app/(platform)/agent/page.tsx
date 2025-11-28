import { AppShell } from "@/components/layout/app-shell"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { agentNavigation } from "@/data/navigation"

export default function AgentPage() {
  return (
    <AppShell
      navigation={agentNavigation}
      title="مساحة الوكلاء"
      description="عرض مبسط لصف طوابير التذاكر اليومية."
      breadcrumbs={[
        { label: "الرئيسية", href: "/agent" },
        { label: "الوكلاء" },
      ]}
      activeHref="/agent"
    >
      <Card>
        <CardHeader>
          <CardTitle>طابور التذاكر المباشر</CardTitle>
          <CardDescription>سيظهر هنا تقسيم التذاكر حسب الأولوية والفريق.</CardDescription>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground">
            هذه الصفحة placeholder مخصّصة لدور الوكيل لتأكيد اختلاف الواجهات حسب الدور.
          </p>
        </CardContent>
      </Card>
    </AppShell>
  )
}

