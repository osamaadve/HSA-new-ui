"use client"

import { useState, useMemo, useEffect, type ReactNode } from "react"
import { usePathname } from "next/navigation"
import { AppHeader } from "@/components/layout/header"
import { AppSidebar, MobileSidebar } from "@/components/layout/sidebar"
import { systemAdminNavigation } from "@/lib/navigation"
import { useAdminPermissions } from "@/lib/hooks/use-admin-permissions"
import type { NavigationItem } from "@/components/layout/sidebar"
import { useBranding } from "@/lib/branding/branding-context"

interface AdminShellProps {
  children: ReactNode
  userRole?: string
}

// Page metadata for breadcrumbs and titles
const pageMetadata: Record<string, { title: string; description: string; breadcrumbs: { label: string; href?: string }[] }> = {
  '/dashboard': {
    title: 'لوحة التحكم',
    description: 'نظرة عامة على النظام',
    breadcrumbs: [{ label: 'لوحة التحكم' }]
  },
  '/users': {
    title: 'إدارة المستخدمين',
    description: 'إدارة حسابات المستخدمين والصلاحيات',
    breadcrumbs: [{ label: 'لوحة التحكم', href: '/dashboard' }, { label: 'المستخدمون' }]
  },
  '/teams': {
    title: 'إدارة الفرق',
    description: 'إدارة فرق الدعم وإعداداتها',
    breadcrumbs: [{ label: 'لوحة التحكم', href: '/dashboard' }, { label: 'الفرق' }]
  },
  '/tickets': {
    title: 'إدارة التذاكر',
    description: 'عرض وإدارة جميع التذاكر',
    breadcrumbs: [{ label: 'لوحة التحكم', href: '/dashboard' }, { label: 'التذاكر' }]
  },
  '/tenants': {
    title: 'المستأجرين',
    description: 'إدارة المستأجرين والاشتراكات',
    breadcrumbs: [{ label: 'لوحة التحكم', href: '/dashboard' }, { label: 'المستأجرين' }]
  },
  '/global-users': {
    title: 'إدارة المستخدمين',
    description: 'لوحة تحكم شاملة لإدارة المستخدمين عبر جميع المستأجرين',
    breadcrumbs: [{ label: 'لوحة التحكم', href: '/dashboard' }, { label: 'المستخدمين' }]
  },
  '/system-admins': {
    title: 'مسؤولي النظام',
    description: 'إدارة مسؤولي النظام وصلاحياتهم',
    breadcrumbs: [{ label: 'لوحة التحكم', href: '/dashboard' }, { label: 'مسؤولي النظام' }]
  },
  '/templates': {
    title: 'إدارة القوالب',
    description: 'إدارة قوالب خاصة بالصناعة لتوفير المستأجرين',
    breadcrumbs: [{ label: 'لوحة التحكم', href: '/dashboard' }, { label: 'القوالب' }]
  },
  '/analytics': {
    title: 'التحليلات',
    description: 'تحليلات وتقارير الأداء',
    breadcrumbs: [{ label: 'لوحة التحكم', href: '/dashboard' }, { label: 'التحليلات' }]
  },
  '/settings/ai-settings': {
    title: 'إعدادات الذكاء الاصطناعي',
    description: 'إدارة إعدادات الذكاء الاصطناعي وحدود الاستخدام',
    breadcrumbs: [{ label: 'لوحة التحكم', href: '/dashboard' }, { label: 'إعدادات الذكاء الاصطناعي' }]
  },
  '/settings/branding': {
    title: 'الهوية البصرية',
    description: 'تخصيص مظهر المنصة وهويتها عبر جميع الصفحات',
    breadcrumbs: [{ label: 'لوحة التحكم', href: '/dashboard' }, { label: 'الهوية البصرية' }]
  },
  '/audit-logs': {
    title: 'سجلات التدقيق',
    description: 'عرض وتتبع جميع العمليات والتغييرات في النظام',
    breadcrumbs: [{ label: 'لوحة التحكم', href: '/dashboard' }, { label: 'سجلات التدقيق' }]
  },
}

/**
 * AdminShell - Shared layout shell for system admin pages
 * 
 * PERFORMANCE: This shell is rendered once in the layout and persists
 * across page navigations, preventing full re-renders of sidebar/header.
 */
export function AdminShell({ children }: AdminShellProps) {
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('sidebar-collapsed') === 'true'
    }
    return false
  })

  useEffect(() => {
    localStorage.setItem('sidebar-collapsed', String(isSidebarCollapsed))
  }, [isSidebarCollapsed])
  const pathname = usePathname()
  const { hasPermission, isLoading } = useAdminPermissions()
  const { branding } = useBranding()

  // Get metadata for current page, fallback to defaults
  const metadata = pageMetadata[pathname] || {
    title: 'لوحة التحكم',
    description: '',
    breadcrumbs: [{ label: 'لوحة التحكم', href: '/dashboard' }]
  }

  // Filter navigation items based on permissions (Requirements 1.1-1.7)
  const visibleNavigationItems = useMemo(() => {
    // Return empty array while loading to prevent flash of unauthorized content
    if (isLoading) return []

    return systemAdminNavigation.filter((item: NavigationItem) => {
      // Always show items without permission requirement (e.g., Dashboard - Requirement 1.5)
      if (!item.permission) return true

      // Handle array of permissions
      const permissions = Array.isArray(item.permission)
        ? item.permission
        : [item.permission]

      // If requireAll is true, admin must have ALL permissions
      // Otherwise, admin needs ANY of the permissions (default behavior)
      if (item.requireAll) {
        return permissions.every(p => hasPermission(p as never))
      } else {
        return permissions.some(p => hasPermission(p as never))
      }
    })
  }, [hasPermission, isLoading])

  const flexClass = branding.default_direction === 'rtl' ? 'flex-row-reverse' : 'flex-row'
  const finalClassName = `flex h-[100dvh] overflow-hidden bg-background text-foreground ${flexClass}`

  return (
    <div className={finalClassName}>
      {branding.default_direction === 'rtl' ? (
        // RTL: Main content first, sidebar second (reversed by flex-row-reverse)
        <>
          <div className="flex flex-1 flex-col min-w-0">
            <div className={`flex items-center justify-between border-b border-border/60 px-4 py-2 lg:hidden ${branding.default_direction === 'rtl' ? 'flex-row-reverse' : 'flex-row'
              }`}>
              <MobileSidebar items={visibleNavigationItems} activeHref={pathname} />
              <div className={branding.default_direction === 'rtl' ? 'text-end' : 'text-start'}>
                <p className="text-sm font-semibold">{branding.platform_name}</p>
                <p className="text-xs text-muted-foreground">{branding.tagline}</p>
              </div>
            </div>
            <div className="flex-none">
              <AppHeader
                title={metadata.title}
                description={metadata.description}
                breadcrumbs={metadata.breadcrumbs}
              />
            </div>
            <main className="flex-1 overflow-y-auto overflow-x-hidden relative px-4 py-6 lg:px-8">{children}</main>
          </div>
          <AppSidebar
            items={visibleNavigationItems}
            activeHref={pathname}
            isCollapsed={isSidebarCollapsed}
            onToggle={() => setIsSidebarCollapsed(!isSidebarCollapsed)}
          />
        </>
      ) : (
        // LTR: Sidebar first, main content second (normal order)
        <>
          <AppSidebar
            items={visibleNavigationItems}
            activeHref={pathname}
            isCollapsed={isSidebarCollapsed}
            onToggle={() => setIsSidebarCollapsed(!isSidebarCollapsed)}
          />
          <div className="flex flex-1 flex-col min-w-0">
            <div className={`flex items-center justify-between border-b border-border/60 px-4 py-2 lg:hidden flex-row`}>
              <MobileSidebar items={visibleNavigationItems} activeHref={pathname} />
              <div className="text-start">
                <p className="text-sm font-semibold">{branding.platform_name}</p>
                <p className="text-xs text-muted-foreground">{branding.tagline}</p>
              </div>
            </div>
            <div className="flex-none">
              <AppHeader
                title={metadata.title}
                description={metadata.description}
                breadcrumbs={metadata.breadcrumbs}
              />
            </div>
            <main className="flex-1 overflow-y-auto overflow-x-hidden relative px-4 py-6 lg:px-8">{children}</main>
          </div>
        </>
      )}
    </div>
  )
}
