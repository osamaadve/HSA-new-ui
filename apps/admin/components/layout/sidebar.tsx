"use client"

import { NavigationLink } from "@/components/ui/navigation-link"
import { Menu, ChevronRight, ChevronLeft } from "lucide-react"
import * as Dialog from "@radix-ui/react-dialog"
import Image from "next/image"

import { cn } from "@/lib/utils"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"

// Icon component type for tree-shakeable navigation
export type IconComponent = React.ComponentType<{ className?: string }>

// Permission key type for navigation items
export type PermissionKey = 
  | 'dashboard.view'
  | 'tenants.view'
  | 'tenants.create'
  | 'tenants.edit'
  | 'tenants.delete'
  | 'tenants.manage_settings'
  | 'system_admins.view'
  | 'system_admins.create'
  | 'system_admins.edit'
  | 'system_admins.delete'
  | 'system_admins.manage_permissions'
  | 'templates.view'
  | 'templates.create'
  | 'templates.edit'
  | 'templates.delete'
  | 'templates.set_default'
  | 'global_users.view'
  | 'global_users.manage'
  | 'analytics.view'
  | 'analytics.export'
  | 'billing.view'
  | 'billing.manage'
  | 'settings.view'
  | 'settings.edit'
  | 'ai_settings.view'
  | 'ai_settings.edit_tiers'
  | 'ai_settings.edit_channels'
  | 'ai_settings.edit_providers'
  | 'activity_logs.view'
  | 'activity_logs.export'
  | 'tenant_settings.ai_credentials'
  | 'tenant_settings.ai_credentials_edit'

export interface NavigationItem {
  label: string
  href: string
  icon: IconComponent // Store component reference, not JSX instance
  badge?: string
  status?: "beta" | "new"
  permission?: PermissionKey | PermissionKey[] // Optional permission requirement
  requireAll?: boolean // If true, all permissions in array must be granted (default: false - any permission)
  children?: Array<{
    label: string
    href: string
  }>
}

interface SidebarProps {
  items: NavigationItem[]
  activeHref?: string
  isCollapsed?: boolean
  onToggle?: () => void
}

export const AppSidebar = ({ items, activeHref, isCollapsed = false, onToggle }: SidebarProps) => {
  return (
    <aside
      className={cn(
        "sticky top-0 h-screen overflow-y-auto hidden shrink-0 border-l border-border bg-card/70 py-6 lg:flex lg:flex-col transition-all duration-300",
        isCollapsed ? "w-20 px-2" : "w-64 px-4"
      )}
    >
      <div className={cn(
        "mb-8 flex items-center px-2",
        isCollapsed ? "justify-center" : "gap-4"
      )}>
        {/* Logo Container - PERFORMANCE: Using next/image for optimization */}
        <div className="relative flex-shrink-0">
          <Image
            src="/branding/logo-gradient-d.svg"
            alt="Maded Logo"
            width={isCollapsed ? 32 : 48}
            height={isCollapsed ? 32 : 48}
            className={cn("block dark:hidden transition-all", isCollapsed ? "h-8 w-8" : "h-12 w-12")}
            priority
          />
          <Image
            src="/branding/logo-gradient-w.svg"
            alt="Maded Logo"
            width={isCollapsed ? 32 : 48}
            height={isCollapsed ? 32 : 48}
            className={cn("hidden dark:block transition-all", isCollapsed ? "h-8 w-8" : "h-12 w-12")}
            priority
          />
        </div>

        {!isCollapsed && (
          <div className="flex flex-col justify-center">
            <h1 className="text-xl font-bold leading-tight tracking-wide text-foreground font-sans">
              منصـــــــة مدد
            </h1>
            <span className="text-sm font-medium text-muted-foreground/90 tracking-wider mt-0.5">
              الادارة الذكيــة
            </span>
          </div>
        )}
      </div>

      {onToggle && (
        <button
          onClick={onToggle}
          className="mb-4 flex items-center justify-center rounded-xl p-2 text-muted-foreground transition hover:bg-muted hover:text-foreground"
          aria-label={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
        >
          {isCollapsed ? (
            <ChevronLeft className="h-5 w-5" />
          ) : (
            <ChevronRight className="h-5 w-5" />
          )}
        </button>
      )}

      <nav className="flex-1 space-y-1">
        {items.map((item) => {
          // Check if current path starts with this item's href (for sub-pages)
          const isActive = activeHref === item.href || 
            (item.href !== '/' && activeHref?.startsWith(item.href + '/'))
          
          return (
          <div key={item.href}>
            <NavigationLink
              href={item.href}
              className={cn(
                "flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition",
                isActive
                  ? "bg-primary text-primary-foreground shadow"
                  : "text-muted-foreground hover:bg-muted hover:text-foreground",
                isCollapsed && "justify-center"
              )}
              title={isCollapsed ? item.label : undefined}
            >
              <item.icon className="h-4 w-4" />
              {!isCollapsed && (
                <>
                  <span className="flex-1">{item.label}</span>
                  {item.badge ? (
                    <Badge size="sm" variant="info">
                      {item.badge}
                    </Badge>
                  ) : null}
                </>
              )}
            </NavigationLink>
            {!isCollapsed && item.children ? (
              <div className="ml-10 mt-1 space-y-1 border-l border-border/60 pl-4">
                {item.children.map((child) => (
                  <NavigationLink
                    key={child.href}
                    href={child.href}
                    className={cn(
                      "block text-sm text-muted-foreground transition hover:text-foreground",
                      activeHref === child.href && "font-semibold text-primary-600",
                    )}
                  >
                    {child.label}
                  </NavigationLink>
                ))}
              </div>
            ) : null}
          </div>
        )
        })}
      </nav>

      {!isCollapsed && (
        <div className="mt-6 rounded-2xl border border-dashed border-primary/40 bg-primary-50 p-4 text-sm">
          <p className="font-semibold text-primary-700">تحتاج مساعدة؟</p>
          <p className="text-primary-600">مساعد الذكاء الاصطناعي جاهز لإرشادك خلال الإعداد.</p>
          <Button variant="link" className="px-0 text-primary-600">
            تشغيل المساعد
          </Button>
        </div>
      )}
    </aside>
  )
}

export const MobileSidebar = ({ items, activeHref }: SidebarProps) => (
  <Dialog.Root>
    <Dialog.Trigger asChild>
      <Button variant="ghost" size="icon" className="lg:hidden" aria-label="Open navigation menu">
        <Menu className="h-5 w-5" />
      </Button>
    </Dialog.Trigger>
    <Dialog.Portal>
      <Dialog.Overlay className="fixed inset-0 z-40 bg-black/40 backdrop-blur-sm" />
      <Dialog.Content className="fixed inset-y-0 right-0 z-50 flex w-72 flex-col border-l border-border bg-card px-4 py-6 shadow-xl data-[state=open]:animate-fade-in">
        <div className={cn(
          "mb-8 flex items-center px-2",
          "gap-4" // isCollapsed is always false for mobile sidebar
        )}>
          {/* Logo Container - PERFORMANCE: Using next/image for optimization */}
          <div className="relative flex-shrink-0">
            <Image
              src="/branding/logo-gradient-d.svg"
              alt="Maded Logo"
              width={48}
              height={48}
              className="block dark:hidden h-12 w-12 transition-all"
              priority
            />
            <Image
              src="/branding/logo-gradient-w.svg"
              alt="Maded Logo"
              width={48}
              height={48}
              className="hidden dark:block h-12 w-12 transition-all"
              priority
            />
          </div>

          {/* Always render for mobile sidebar as it's not "collapsed" */}
          <div className="flex flex-col justify-center">
            <h1 className="text-xl font-bold leading-tight tracking-wide text-foreground font-sans">
              منصـة مدد
            </h1>
            <span className="text-sm font-medium text-muted-foreground/90 tracking-wider mt-0.5">
              الادارة الذكيــــــــــــــــة
            </span>
          </div>
        </div>
        <nav className="space-y-1">
          {items.map((item) => {
            // Check if current path starts with this item's href (for sub-pages)
            const isActive = activeHref === item.href || 
              (item.href !== '/' && activeHref?.startsWith(item.href + '/'))
            
            return (
              <NavigationLink
                key={item.href}
                href={item.href}
                className={cn(
                  "flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium",
                  isActive
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground",
                )}
              >
                <item.icon className="h-4 w-4" />
                {item.label}
              </NavigationLink>
            )
          })}
        </nav>
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>
)

