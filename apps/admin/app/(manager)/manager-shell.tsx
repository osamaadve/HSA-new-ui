'use client'

import { useState } from 'react'
import { usePathname } from 'next/navigation'
import { AppSidebar, MobileSidebar } from '@/components/layout/sidebar'
import { supportManagerNavigation } from '@/lib/navigation'
import { useBranding } from '@/lib/branding/branding-context'
import { useTenantSlug } from '@/lib/hooks/use-tenant-slug'
import { TenantBrandingOverride } from '@/lib/branding/tenant-branding-override'
import { UserMenu } from '@/components/auth/user-menu'
import { Badge } from '@/components/ui/badge'
import { NotificationBell } from '@/components/realtime/notification-bell'
import { ThemeToggle } from '@/components/ui/theme-toggle'

interface ManagerShellProps {
  children: React.ReactNode
  tenantName?: string
  userRole?: string
}

export function ManagerShell({ children }: ManagerShellProps) {
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false)
  const pathname = usePathname()
  const { branding } = useBranding()
  const { tenantSlug } = useTenantSlug()

  const navigation = supportManagerNavigation

  return (
    <div className={`flex h-[100dvh] overflow-hidden bg-background text-foreground ${
      branding.default_direction === 'rtl' ? 'flex-row-reverse' : 'flex-row'
    }`}>
      <TenantBrandingOverride />
      {branding.default_direction === 'rtl' ? (
        // RTL: Main content first, sidebar second (reversed by flex-row-reverse)
        <>
          <div className="flex flex-1 flex-col min-w-0">
            <div className={`flex items-center justify-between border-b border-border/60 px-4 py-2 lg:hidden flex-none ${
              branding.default_direction === 'rtl' ? 'flex-row-reverse' : 'flex-row'
            }`}>
              <MobileSidebar items={navigation} activeHref={pathname} tenantSlug={tenantSlug} />
              <div className={branding.default_direction === 'rtl' ? 'text-end' : 'text-start'}>
                <p className="text-sm font-semibold">{branding.platform_name}</p>
                <p className="text-xs text-muted-foreground">{branding.tagline}</p>
              </div>
            </div>
            
            <div className="flex-none">
              {/* Manager-specific header bar */}
              <div className="flex items-center justify-between border-b border-border/60 px-4 py-3 lg:px-6">
                <div className="flex items-center gap-3">
                  <h1 className="text-xl font-semibold text-foreground">لوحة مدير الدعم</h1>
                  <Badge variant="outline">مدير</Badge>
                </div>
                <div className="flex items-center gap-4">
                  <NotificationBell />
                  <ThemeToggle />
                  <UserMenu />
                </div>
              </div>
            </div>

            <main className="flex-1 overflow-y-auto overflow-x-hidden relative px-4 py-6 lg:px-8">{children}</main>
          </div>
          <AppSidebar
            items={navigation}
            activeHref={pathname}
            isCollapsed={isSidebarCollapsed}
            onToggle={() => setIsSidebarCollapsed(!isSidebarCollapsed)}
            tenantSlug={tenantSlug}
          />
        </>
      ) : (
        // LTR: Sidebar first, main content second (normal order)
        <>
          <AppSidebar
            items={navigation}
            activeHref={pathname}
            isCollapsed={isSidebarCollapsed}
            onToggle={() => setIsSidebarCollapsed(!isSidebarCollapsed)}
            tenantSlug={tenantSlug}
          />
          <div className="flex flex-1 flex-col min-w-0">
            <div className={`flex items-center justify-between border-b border-border/60 px-4 py-2 lg:hidden flex-row flex-none`}>
              <MobileSidebar items={navigation} activeHref={pathname} tenantSlug={tenantSlug} />
              <div className="text-start">
                <p className="text-sm font-semibold">{branding.platform_name}</p>
                <p className="text-xs text-muted-foreground">{branding.tagline}</p>
              </div>
            </div>
            
            <div className="flex-none">
              {/* Manager-specific header bar */}
              <div className="flex items-center justify-between border-b border-border/60 px-4 py-3 lg:px-6">
                <div className="flex items-center gap-3">
                  <h1 className="text-xl font-semibold text-foreground">لوحة مدير الدعم</h1>
                  <Badge variant="outline">مدير</Badge>
                </div>
                <div className="flex items-center gap-4">
                  <NotificationBell />
                  <ThemeToggle />
                  <UserMenu />
                </div>
              </div>
            </div>

            <main className="flex-1 overflow-y-auto overflow-x-hidden relative px-4 py-6 lg:px-8">{children}</main>
          </div>
        </>
      )}
    </div>
  )
}
