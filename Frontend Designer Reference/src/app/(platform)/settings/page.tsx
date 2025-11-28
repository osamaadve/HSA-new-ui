import { AppShell } from "@/components/layout/app-shell"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"

export default function PlatformSettingsPage() {
  return (
    <AppShell
      title="الإعدادات العامة"
      description="ضبط سياسات الأمن والهوية ومكونات النظام."
      breadcrumbs={[
        { label: "الرئيسية", href: "/dashboard" },
        { label: "الإعدادات العامة" },
      ]}
      activeHref="/settings"
    >
      <Card>
        <CardHeader>
          <CardTitle>الإعدادات المركزية</CardTitle>
          <CardDescription>تحكم في نطاقات البريد، المصادقة، وحدود الاستهلاك.</CardDescription>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground">
            placeholder لحين بناء صفحة الإعدادات الرئيسية.
          </p>
        </CardContent>
      </Card>
    </AppShell>
  )
}

