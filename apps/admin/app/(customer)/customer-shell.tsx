'use client'

import { useState, useEffect } from 'react'
import { usePathname } from 'next/navigation'
import { AppSidebar, MobileSidebar } from '@/components/layout/sidebar'
import { customerNavigation } from '@/lib/navigation'
import { ChatWidget } from '@/components/chat/chat-widget'
import { useBranding } from '@/lib/branding/branding-context'
import { useTenantSlug } from '@/lib/hooks/use-tenant-slug'
import { useTenant } from '@/lib/tenant-context'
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
  const { tenant } = useTenant()
  const tenantId = tenant?.id
  const [webChatEnabled, setWebChatEnabled] = useState(true) // default true for backward compat

  // Fetch web channel config to check if chat is enabled for customer portal
  useEffect(() => {
    if (!tenantId) return
    async function checkWebChat() {
      try {
        // Use public chat config endpoint (no auth role required)
        const res = await fetch(`/api/public/chat/config?tenant_id=${tenantId}`)
        if (!res.ok) return
        const data = await res.json()
        // get_web_chat_config returns { enabled, channel_enabled, ai_enabled, chat_settings, auth_settings, rate_limits }
        // 'enabled' = channel_enabled AND ai_enabled; 'channel_enabled' = just the channel toggle
        if (data) {
          setWebChatEnabled(data.channel_enabled === true)
        }
      } catch {
        // Keep default (enabled) on error
      }
    }
    checkWebChat()
  }, [tenantId])

  const navigation = customerNavigation

  return (
    <>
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
                {/* Customer header bar */}
                <div className="flex items-center justify-between border-b border-border/60 px-4 py-3 lg:px-6">
                  <div className="flex items-center gap-3">
                    <h1 className="text-xl font-semibold text-foreground">بوابة العملاء</h1>
                  </div>
                  <div className="flex items-center gap-4">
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
                {/* Customer header bar */}
                <div className="flex items-center justify-between border-b border-border/60 px-4 py-3 lg:px-6">
                  <div className="flex items-center gap-3">
                    <h1 className="text-xl font-semibold text-foreground">بوابة العملاء</h1>
                  </div>
                  <div className="flex items-center gap-4">
                    <UserMenu />
                  </div>
                </div>
              </div>

              <main className="flex-1 overflow-y-auto overflow-x-hidden relative px-4 py-6 lg:px-8">{children}</main>
            </div>
          </>
        )}
      </div>
      
      {/* Chat Widget - conditionally shown based on web channel config */}
      {webChatEnabled && (
        <div className={branding.default_direction === 'rtl' ? 'fixed bottom-6 start-6' : 'fixed bottom-6 end-6'}>
          <ChatWidget />
        </div>
      )}
    </>
  )
}
