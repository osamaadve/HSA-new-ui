"use client"

import { useState } from "react"
import { NavigationLink } from "@/components/ui/navigation-link"
import { Menu, ChevronRight, ChevronLeft, LogOut } from "lucide-react"
import * as Dialog from "@radix-ui/react-dialog"
import Image from "next/image"

import { cn } from "@/lib/utils"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip"
import { useBranding } from "@/lib/branding/branding-context"
import { useAuth } from "@/app/providers"
import { tenantHref } from "@/lib/hooks/use-tenant-slug"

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
  | 'audit_logs.view'
  | 'audit_logs.export'
  | 'tenant_settings.ai_credentials'
  | 'tenant_settings.ai_credentials_edit'

export interface NavigationItem {
  label: string
  href: string
  icon: IconComponent // Store component reference, not JSX instance
  badge?: string
  status?: "beta" | "new" | "experimental"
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
  tenantSlug?: string | null
}

export const AppSidebar = ({ items, activeHref, isCollapsed = false, onToggle, tenantSlug }: SidebarProps) => {
  const { branding } = useBranding()
  const { signOut } = useAuth()
  const [isLoggingOut, setIsLoggingOut] = useState(false)
  const tooltipSide = branding.default_direction === 'rtl' ? 'right' as const : 'left' as const
  const slug = tenantSlug ?? null

  const handleLogout = async () => {
    setIsLoggingOut(true)
    try {
      await signOut()
      // Redirect to tenant landing page if tenant-scoped, otherwise root
      window.location.href = slug ? `/${slug}` : '/'
    } catch (error) {
      console.error('Logout error:', error)
      setIsLoggingOut(false)
    }
  }

  return (
    <TooltipProvider delayDuration={150}>
      <aside
        className={cn(
          "sticky top-0 h-screen overflow-y-auto hidden shrink-0 border-s border-border bg-card/70 py-6 lg:flex lg:flex-col transition-all duration-300",
          isCollapsed ? "w-[4.5rem] px-2" : "w-64 px-4"
        )}
      >
        <div className={cn(
          "mb-8 flex items-center px-2",
          isCollapsed ? "justify-center" : "gap-4"
        )}>
          {/* Logo Container - PERFORMANCE: Using next/image for optimization */}
          <div className="relative flex-shrink-0">
            <Image
              src={branding.logo_light_url || '/branding/logo-gradient-d.svg'}
              alt={branding.platform_name}
              width={isCollapsed ? 32 : 48}
              height={isCollapsed ? 32 : 48}
              className={cn("block dark:hidden transition-all", isCollapsed ? "h-8 w-8" : "h-12 w-12")}
              priority
            />
            <Image
              src={branding.logo_dark_url || '/branding/logo-gradient-w.svg'}
              alt={branding.platform_name}
              width={isCollapsed ? 32 : 48}
              height={isCollapsed ? 32 : 48}
              className={cn("hidden dark:block transition-all", isCollapsed ? "h-8 w-8" : "h-12 w-12")}
              priority
            />
          </div>

          {!isCollapsed && (
            <div className="flex flex-col justify-center">
              <h1 className="text-xl font-bold leading-tight tracking-wide text-foreground font-sans">
                {branding.platform_name}
              </h1>
              <span className="text-sm font-medium text-muted-foreground/90 tracking-wider mt-0.5">
                {branding.tagline}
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
            const prefixedHref = tenantHref(item.href, slug)
            // Check if current path starts with this item's href (for sub-pages)
            const isActive = activeHref === prefixedHref || activeHref === item.href ||
              (item.href !== '/' && (activeHref?.startsWith(prefixedHref + '/') || activeHref?.startsWith(item.href + '/')))

            const linkContent = (
              <NavigationLink
                href={prefixedHref}
                className={cn(
                  "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition",
                  isActive
                    ? "bg-primary text-primary-foreground shadow"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground",
                  isCollapsed && "justify-center px-2"
                )}
              >
                <item.icon className={cn("shrink-0", isCollapsed ? "h-5 w-5" : "h-4 w-4")} />
                {!isCollapsed && (
                  <>
                    <span className="flex-1">{item.label}</span>
                    {item.status === "experimental" ? (
                      <Badge size="sm" variant="warning">
                        تجريبي
                      </Badge>
                    ) : item.status === "new" ? (
                      <Badge size="sm" variant="success">
                        جديد
                      </Badge>
                    ) : item.badge ? (
                      <Badge size="sm" variant="info">
                        {item.badge}
                      </Badge>
                    ) : null}
                  </>
                )}
              </NavigationLink>
            )

            return (
              <div key={prefixedHref}>
                {isCollapsed ? (
                  <Tooltip>
                    <TooltipTrigger asChild>
                      {linkContent}
                    </TooltipTrigger>
                    <TooltipContent side={tooltipSide} sideOffset={8}>
                      {item.label}
                    </TooltipContent>
                  </Tooltip>
                ) : (
                  linkContent
                )}
                {!isCollapsed && item.children ? (
                  <div className="ms-10 mt-1 space-y-1 border-s border-border/60 ps-4">
                    {item.children.map((child) => {
                      const prefixedChildHref = tenantHref(child.href, slug)
                      return (
                        <NavigationLink
                          key={prefixedChildHref}
                          href={prefixedChildHref}
                          className={cn(
                            "block text-sm text-muted-foreground transition hover:text-foreground",
                            (activeHref === prefixedChildHref || activeHref === child.href) && "font-semibold text-primary",
                          )}
                        >
                          {child.label}
                        </NavigationLink>
                      )
                    })}
                  </div>
                ) : null}
              </div>
            )
          })}
        </nav>

        {/* Logout Button */}
        <div className="mt-6 pt-4 border-t border-border/60">
          {isCollapsed ? (
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  onClick={handleLogout}
                  disabled={isLoggingOut}
                  className={cn(
                    "flex w-full items-center justify-center rounded-xl px-2 py-2.5 text-sm font-medium transition",
                    "text-destructive hover:bg-destructive/10",
                    isLoggingOut && "opacity-50 cursor-not-allowed"
                  )}
                >
                  {isLoggingOut ? (
                    <div className="h-5 w-5 animate-spin rounded-full border-2 border-current border-t-transparent" />
                  ) : (
                    <LogOut className="h-5 w-5" />
                  )}
                </button>
              </TooltipTrigger>
              <TooltipContent side={tooltipSide} sideOffset={8}>
                تسجيل الخروج
              </TooltipContent>
            </Tooltip>
          ) : (
            <button
              onClick={handleLogout}
              disabled={isLoggingOut}
              className={cn(
                "flex w-full items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition",
                "text-destructive hover:bg-destructive/10",
                isLoggingOut && "opacity-50 cursor-not-allowed"
              )}
            >
              {isLoggingOut ? (
                <div className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
              ) : (
                <LogOut className="h-4 w-4" />
              )}
              <span>{isLoggingOut ? "جاري الخروج..." : "تسجيل الخروج"}</span>
            </button>
          )}
        </div>
      </aside>
    </TooltipProvider>
  )
}

export const MobileSidebar = ({ items, activeHref, tenantSlug }: SidebarProps) => {
  const { branding } = useBranding()
  const { signOut } = useAuth()
  const [isLoggingOut, setIsLoggingOut] = useState(false)
  const slug = tenantSlug ?? null

  const handleLogout = async () => {
    setIsLoggingOut(true)
    try {
      await signOut()
      // Redirect to tenant landing page if tenant-scoped, otherwise root
      window.location.href = slug ? `/${slug}` : '/'
    } catch (error) {
      console.error('Logout error:', error)
      setIsLoggingOut(false)
    }
  }

  return (
    <Dialog.Root>
      <Dialog.Trigger asChild>
        <Button variant="ghost" size="icon" className="lg:hidden" aria-label="Open navigation menu">
          <Menu className="h-5 w-5" />
        </Button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/40 backdrop-blur-sm" />
        <Dialog.Content className="fixed inset-y-0 end-0 z-50 flex w-72 flex-col border-s border-border bg-card px-4 py-6 shadow-elevated data-[state=open]:animate-fade-in">
          <div className={cn(
            "mb-8 flex items-center px-2",
            "gap-4"
          )}>
            {/* Logo Container - PERFORMANCE: Using next/image for optimization */}
            <div className="relative flex-shrink-0">
              <Image
                src={branding.logo_light_url || '/branding/logo-gradient-d.svg'}
                alt={branding.platform_name}
                width={48}
                height={48}
                className="block dark:hidden h-12 w-12 transition-all"
                priority
              />
              <Image
                src={branding.logo_dark_url || '/branding/logo-gradient-w.svg'}
                alt={branding.platform_name}
                width={48}
                height={48}
                className="hidden dark:block h-12 w-12 transition-all"
                priority
              />
            </div>

            <div className="flex flex-col justify-center">
              <h1 className="text-xl font-bold leading-tight tracking-wide text-foreground font-sans">
                {branding.platform_name}
              </h1>
              <span className="text-sm font-medium text-muted-foreground/90 tracking-wider mt-0.5">
                {branding.tagline}
              </span>
            </div>
          </div>
          <nav className="space-y-1">
            {items.map((item) => {
              const prefixedHref = tenantHref(item.href, slug)
              // Check if current path starts with this item's href (for sub-pages)
              const isActive = activeHref === prefixedHref || activeHref === item.href ||
                (item.href !== '/' && (activeHref?.startsWith(prefixedHref + '/') || activeHref?.startsWith(item.href + '/')))

              return (
                <NavigationLink
                  key={prefixedHref}
                  href={prefixedHref}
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

          {/* Logout Button */}
          <div className="mt-auto pt-4 border-t border-border/60">
            <button
              onClick={handleLogout}
              disabled={isLoggingOut}
              className={cn(
                "flex w-full items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition",
                "text-destructive hover:bg-destructive/10",
                isLoggingOut && "opacity-50 cursor-not-allowed"
              )}
            >
              {isLoggingOut ? (
                <div className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
              ) : (
                <LogOut className="h-4 w-4" />
              )}
              <span>{isLoggingOut ? "جاري الخروج..." : "تسجيل الخروج"}</span>
            </button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
