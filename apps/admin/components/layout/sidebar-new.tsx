"use client"

import Link from "next/link"
import { Menu, ChevronRight, ChevronLeft } from "lucide-react"
import * as Dialog from "@radix-ui/react-dialog"

import { cn } from "@/lib/utils"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"

export interface NavigationItem {
  label: string
  href: string
  icon: React.ReactNode
  badge?: string
  status?: "beta" | "new"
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
        "hidden shrink-0 border-s border-border bg-card/70 py-6 lg:flex lg:flex-col transition-all duration-300",
        isCollapsed ? "w-20 px-2" : "w-64 px-4"
      )}
    >
      <div className={cn(
        "mb-8 flex items-center",
        isCollapsed ? "justify-center" : "gap-3"
      )}>
        <span className="flex h-10 w-10 items-center justify-center rounded-full bg-primary-100 text-base font-semibold text-primary-600">
          AI
        </span>
        {!isCollapsed && (
          <div>
            <p className="text-sm font-semibold leading-tight text-foreground">
              نظام ES للتذاكر
            </p>
            <span className="text-xs text-muted-foreground">
              لوحة إدارة متعددة المستأجرين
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
        {items.map((item) => (
          <div key={item.href}>
            <Link
              href={item.href}
              className={cn(
                "flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition",
                activeHref === item.href
                  ? "bg-primary text-primary-foreground shadow"
                  : "text-muted-foreground hover:bg-muted hover:text-foreground",
                isCollapsed && "justify-center"
              )}
              title={isCollapsed ? item.label : undefined}
            >
              <span className="text-base">{item.icon}</span>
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
            </Link>
            {!isCollapsed && item.children ? (
              <div className="ms-10 mt-1 space-y-1 border-s border-border/60 ps-4">
                {item.children.map((child) => (
                  <Link
                    key={child.href}
                    href={child.href}
                    className={cn(
                      "block text-sm text-muted-foreground transition hover:text-foreground",
                      activeHref === child.href && "font-semibold text-primary-600",
                    )}
                  >
                    {child.label}
                  </Link>
                ))}
              </div>
            ) : null}
          </div>
        ))}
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
      <Dialog.Content className="fixed inset-y-0 end-0 z-50 flex w-72 flex-col border-s border-border bg-card px-4 py-6 shadow-elevated data-[state=open]:animate-fade-in">
        <div className="mb-6 flex items-center gap-2">
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-primary-100 text-primary-600">
            AI
          </span>
          <div>
            <p className="text-sm font-semibold">نظام ES</p>
            <p className="text-xs text-muted-foreground">لوحة الإدارة</p>
          </div>
        </div>
        <nav className="space-y-1">
          {items.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium",
                activeHref === item.href
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:bg-muted hover:text-foreground",
              )}
            >
              <span>{item.icon}</span>
              {item.label}
            </Link>
          ))}
        </nav>
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>
)

