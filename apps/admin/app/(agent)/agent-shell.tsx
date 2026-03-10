'use client'

import { useState } from 'react'
import { usePathname } from 'next/navigation'
import { AppSidebar, MobileSidebar } from '@/components/layout/sidebar'
import { supportAgentNavigation } from '@/lib/navigation'
import { AgentKbSearch } from '@/components/chat/agent-kb-search'
import { BookOpen, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { useBranding } from '@/lib/branding/branding-context'
import { UserMenu } from '@/components/auth/user-menu'
import { ThemeToggle } from '@/components/ui/theme-toggle'
import { NotificationBell } from '@/components/realtime/notification-bell'

interface AgentShellProps {
  children: React.ReactNode
  userRole: string
}

export function AgentShell({ children }: AgentShellProps) {
  const pathname = usePathname()
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false)
  const [showKbSearch, setShowKbSearch] = useState(false)
  const { branding } = useBranding()

  const navigation = supportAgentNavigation

  return (
    <div className="flex min-h-screen flex-row-reverse bg-background text-foreground">
      <AppSidebar
        items={navigation}
        activeHref={pathname}
        isCollapsed={isSidebarCollapsed}
        onToggle={() => setIsSidebarCollapsed(!isSidebarCollapsed)}
      />
      <div className="flex flex-1 flex-col">
        <div className="flex items-center justify-between border-b border-border/60 px-4 py-2 lg:hidden">
          <MobileSidebar items={navigation} activeHref={pathname} />
          <div className="text-right">
            <p className="text-sm font-semibold">{branding.platform_name}</p>
            <p className="text-xs text-muted-foreground">{branding.tagline}</p>
          </div>
        </div>
        
        {/* Agent header bar */}
        <div className="flex items-center justify-between border-b border-border/60 px-4 py-3 lg:px-6">
          <div>
            <h1 className="text-lg font-semibold">وحدة الدعم</h1>
            <p className="text-sm text-muted-foreground">إدارة ومتابعة التذاكر والطلبات</p>
          </div>
          <div className="flex items-center gap-3">
            {/* Theme Toggle */}
            <ThemeToggle />

            {/* Notifications */}
            <NotificationBell />

            {/* User Menu with Logout */}
            <UserMenu />
          </div>
        </div>

        <main className="flex-1 px-4 py-6 lg:px-8">
          {children}
        </main>

        {/* Knowledge Base Search Floating Panel */}
        <div className={cn(
          "fixed bottom-20 right-6 z-40 transition-all duration-200",
          showKbSearch
            ? "w-80 h-auto bg-background border rounded-lg shadow-lg p-4"
            : "w-auto h-auto"
        )}>
          {showKbSearch ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium">بحث قاعدة المعرفة</span>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-6 w-6"
                  onClick={() => setShowKbSearch(false)}
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>
              <AgentKbSearch />
            </div>
          ) : (
            <Button
              onClick={() => setShowKbSearch(true)}
              className="rounded-full h-12 w-12 shadow-lg"
              title="بحث قاعدة المعرفة"
            >
              <BookOpen className="h-5 w-5" />
            </Button>
          )}
        </div>
      </div>
    </div>
  )
}
