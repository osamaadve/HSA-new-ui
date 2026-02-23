'use client'

import { useState } from 'react'
import { usePathname } from 'next/navigation'
import { AppSidebar, MobileSidebar } from '@/components/layout/sidebar'
import { customerNavigation } from '@/lib/navigation'
import { ChatWidget } from '@/components/chat/chat-widget'

interface CustomerShellProps {
  children: React.ReactNode
  userRole: string
}

export function CustomerShell({ children, userRole }: CustomerShellProps) {
  const pathname = usePathname()
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false)

  const navigation = customerNavigation

  return (
    <>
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
              <p className="text-sm font-semibold">نظام إدارة التذاكر HSA</p>
              <p className="text-xs text-muted-foreground">منصة عربية متعددة المستأجرين</p>
            </div>
          </div>
          
          {/* Customer header bar */}
          <div className="flex items-center justify-between border-b border-border/60 px-4 py-3 lg:px-6">
            <div>
              <h1 className="text-lg font-semibold">مركز المساعدة</h1>
              <p className="text-sm text-muted-foreground">تتبع طلبات الدعم الخاصة بك</p>
            </div>
          </div>

          <main className="flex-1 px-4 py-6 lg:px-8">
            {children}
          </main>
        </div>
      </div>
      <ChatWidget position="bottom-right" />
    </>
  )
}
