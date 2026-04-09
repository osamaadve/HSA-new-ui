'use client'

import { useState } from 'react'
import { usePathname } from 'next/navigation'
import { AppSidebar, MobileSidebar } from '@/components/layout/sidebar'
import { customerNavigation } from '@/lib/navigation'
import { ChatWidget } from '@/components/chat/chat-widget'
import { useBranding } from '@/lib/branding/branding-context'
import { useTenantSlug } from '@/lib/hooks/use-tenant-slug'
import { TenantBrandingOverride } from '@/lib/branding/tenant-branding-override'
import { UserMenu } from '@/components/auth/user-menu'

interface CustomerShellProps {
  children: React.ReactNode
  userRole: string
}

export function CustomerShell({ children }: CustomerShellProps) {
  const pathname = usePathname()
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false)
  const { branding } = useBranding()
  const { tenantSlug } = useTenantSlug()

  const navigation = customerNavigation

  return (
    <>
      <div className={`flex min-h-screen bg-background text-foreground ${
        branding.default_direction === 'rtl' ? 'flex-row-reverse' : 'flex-row'
      }`}>
        <TenantBrandingOverride />
        {branding.default_direction === 'rtl' ? (
          // RTL: Main content first, sidebar second (reversed by flex-row-reverse)
          <>
            <div className="flex flex-1 flex-col">
              <div className={`flex items-center justify-between border-b border-border/60 px-4 py-2 lg:hidden ${
                branding.default_direction === 'rtl' ? 'flex-row-reverse' : 'flex-row'
              }`}>
                <MobileSidebar items={navigation} activeHref={pathname} tenantSlug={tenantSlug} />
                <div className={branding.default_direction === 'rtl' ? 'text-end' : 'text-start'}>
                  <p className="text-sm font-semibold">{branding.platform_name}</p>
                  <p className="text-xs text-muted-foreground">{branding.tagline}</p>
                </div>
              </div>
              
              {/* Customer header bar */}
              <div className="flex items-center justify-between border-b border-border/60 px-4 py-3 lg:px-6">
                <div className="flex items-center gap-3">
                  <h1 className="text-xl font-semibold text-foreground">بوابة العملاء</h1>
                </div>
                <div className="flex items-center gap-4">
                  <UserMenu />
                </div>
              </div>

              <main className="flex-1 px-4 py-6 lg:px-8">{children}</main>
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
            <div className="flex flex-1 flex-col">
              <div className={`flex items-center justify-between border-b border-border/60 px-4 py-2 lg:hidden flex-row`}>
                <MobileSidebar items={navigation} activeHref={pathname} tenantSlug={tenantSlug} />
                <div className="text-start">
                  <p className="text-sm font-semibold">{branding.platform_name}</p>
                  <p className="text-xs text-muted-foreground">{branding.tagline}</p>
                </div>
              </div>
              
              {/* Customer header bar */}
              <div className="flex items-center justify-between border-b border-border/60 px-4 py-3 lg:px-6">
                <div className="flex items-center gap-3">
                  <h1 className="text-xl font-semibold text-foreground">بوابة العملاء</h1>
                </div>
                <div className="flex items-center gap-4">
                  <UserMenu />
                </div>
              </div>

              <main className="flex-1 px-4 py-6 lg:px-8">{children}</main>
            </div>
          </>
        )}
      </div>
      
      {/* Chat Widget */}
      <div className={branding.default_direction === 'rtl' ? 'fixed bottom-6 start-6' : 'fixed bottom-6 end-6'}>
        <ChatWidget />
      </div>
    </>
  )
}
