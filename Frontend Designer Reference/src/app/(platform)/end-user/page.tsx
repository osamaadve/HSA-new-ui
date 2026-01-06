import { AppShell } from "@/components/layout/app-shell"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { endUserNavigation } from "@/data/navigation"

export default function EndUserPortal() {
  return (
    <AppShell
      navigation={endUserNavigation}
      title="مركز المساعدة للعملاء"
      description="واجهة خفيفة تسمح للمستخدم النهائي بمتابعة تذاكره."
      breadcrumbs={[
        { label: "الرئيسية", href: "/end-user" },
        { label: "مركز المساعدة" },
      ]}
      activeHref="/end-user"
    >
      <Card>
        <CardHeader>
          <CardTitle>تذاكري</CardTitle>
          <CardDescription>سيتاح هنا عرض حالة الطلبات والردود.</CardDescription>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground">
            تم توفير هذه الصفحة لإثبات دعم أدوار متعددة بواجهات مختلفة ضمن النظام.
          </p>
        </CardContent>
      </Card>
    </AppShell>
  )
}

