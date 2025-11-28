"use client"

import { useState, type ReactNode } from "react"
import { AppHeader } from "@/components/layout/header"
import { AppSidebar, MobileSidebar, type NavigationItem } from "@/components/layout/sidebar"
import type { BreadcrumbItem } from "@/components/layout/breadcrumb"
import { adminNavigation } from "@/lib/data/navigation"

// Re-export for convenience
export type { NavigationItem, BreadcrumbItem }

interface AppShellProps {
  children: ReactNode
  navigation?: NavigationItem[]
  activeHref?: string
  breadcrumbs: BreadcrumbItem[]
  title: string
  description?: string
  actions?: ReactNode
}

export const AppShell = ({
  children,
  navigation = adminNavigation,
  activeHref,
  breadcrumbs,
  title,
  description,
  actions,
}: AppShellProps) => {
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false)

  return (
    <div className="flex min-h-screen flex-row-reverse bg-background text-foreground">
      <AppSidebar
        items={navigation}
        activeHref={activeHref}
        isCollapsed={isSidebarCollapsed}
        onToggle={() => setIsSidebarCollapsed(!isSidebarCollapsed)}
      />
      <div className="flex flex-1 flex-col">
        <div className="flex items-center justify-between border-b border-border/60 px-4 py-2 lg:hidden">
          <MobileSidebar items={navigation} activeHref={activeHref} />
          <div className="text-right">
            <p className="text-sm font-semibold">HSA Admin Portal</p>
            <p className="text-xs text-muted-foreground">Multi-Tenant Support Platform</p>
          </div>
        </div>
        <AppHeader
          title={title}
          description={description}
          breadcrumbs={breadcrumbs}
          actions={actions}
        />
        <main className="flex-1 px-4 py-6 lg:px-8">{children}</main>
      </div>
    </div>
  )
}

