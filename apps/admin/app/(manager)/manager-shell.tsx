'use client'

import { useState, useEffect, useRef } from 'react'
import { useRouter, usePathname } from 'next/navigation'
import { AppSidebar, MobileSidebar } from '@/components/layout/sidebar'
import { supportManagerNavigation } from '@/lib/navigation'
import { Building2, Users } from 'lucide-react'
import { PendingExtensionsBadge } from '@/components/sla/pending-extensions-badge'
import AIAlertsBadge from './manager-ai-conversations/components/AIAlertsBadge'
import { useBranding } from '@/lib/branding/branding-context'
import { UserMenu } from '@/components/auth/user-menu'
import { ThemeToggle } from '@/components/ui/theme-toggle'
import { NotificationBell } from '@/components/realtime/notification-bell'

interface ManagedTeam {
  id: string
  name: string
}

interface ManagerShellProps {
  children: React.ReactNode
  tenantName: string
  userRole: string
}

export function ManagerShell({ children, tenantName }: ManagerShellProps) {
  const router = useRouter()
  const pathname = usePathname()
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false)
  const [managedTeams, setManagedTeams] = useState<ManagedTeam[]>([])
  const hasFetchedTeams = useRef(false)
  const { branding } = useBranding()

  // Fetch managed teams once on mount (this is dynamic data that changes)
  useEffect(() => {
    if (!hasFetchedTeams.current) {
      hasFetchedTeams.current = true
      fetch('/api/manager/my-teams')
        .then((res) => res.ok ? res.json() : null)
        .then((data) => {
          if (data?.success && data.teams) {
            setManagedTeams(data.teams)
          }
        })
        .catch(() => {})
    }
  }, [])

  const navigation = supportManagerNavigation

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
        
        {/* Manager-specific header bar */}
        <div className="flex items-center justify-between border-b border-border/60 px-4 py-3 lg:px-6">
          <div>
            <h1 className="text-lg font-semibold">لوحة الإدارة</h1>
            <p className="text-sm text-muted-foreground">إدارة الفريق والأداء والإعدادات</p>
          </div>
          <div className="flex items-center gap-3">
            {/* Managed Teams Tags */}
            {managedTeams.length > 0 && (
              <div className="flex items-center gap-1.5 flex-wrap">
                <Users className="h-4 w-4 text-muted-foreground" />
                {managedTeams.map((team) => (
                  <span
                    key={team.id}
                    className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-300"
                  >
                    {team.name}
                  </span>
                ))}
              </div>
            )}

            {/* AI Conversation Alerts Badge */}
            <AIAlertsBadge
              onClick={() => router.push('/manager-ai-conversations')}
            />

            {/* Pending SLA Extension Requests Badge */}
            <PendingExtensionsBadge
              showLabel
              onClick={() => router.push('/manager-sla-settings?tab=extensions')}
            />

            {/* Tenant Name */}
            {tenantName && (
              <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-primary/10 text-primary">
                <Building2 className="h-4 w-4" />
                <span className="text-sm font-medium">{tenantName}</span>
              </div>
            )}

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
      </div>
    </div>
  )
}
