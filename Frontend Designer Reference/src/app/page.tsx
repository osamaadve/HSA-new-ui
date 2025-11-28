import { AppShell } from "@/components/layout/app-shell"
import { DesignSystemPreview } from "@/components/docs/design-system-preview"
import { Button } from "@/components/ui/button"
import { adminNavigation } from "@/data/navigation"

export default function Home() {
  return (
    <AppShell
      navigation={adminNavigation}
      activeHref="/tickets"
      breadcrumbs={[
        { label: "Design System" },
        { label: "Foundations" },
      ]}
      title="AI Ticketing UI Foundations"
      description="Review the tokens, components, and responsive layout primitives before page-level work."
      actions={<Button variant="success">Generate Schema Sync</Button>}
    >
      <DesignSystemPreview />
    </AppShell>
  )
}
