import { AppShell } from "@/components/layout/app-shell"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"

export default function KnowledgePage() {
  return (
    <AppShell
      title="المعرفة والدعم"
      description="مستودع المقالات والقوالب المشتركة عبر المستأجرين."
      breadcrumbs={[
        { label: "الرئيسية", href: "/dashboard" },
        { label: "المعرفة والدعم" },
      ]}
      activeHref="/knowledge"
    >
      <Card>
        <CardHeader>
          <CardTitle>لوحة قاعدة المعرفة</CardTitle>
          <CardDescription>أضف مقالات وروابط تعليمية للمستأجرين.</CardDescription>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground">
            placeholder لحين ربط هذه الصفحة مع المخزن الحقيقي للمحتوى.
          </p>
        </CardContent>
      </Card>
    </AppShell>
  )
}

