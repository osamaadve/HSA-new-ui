/**
 * Support Agent Layout
 * 
 * Main layout for support agent pages.
 * - Restricts access to support_agent, support_manager, and system_admin roles
 * - Provides agent-specific navigation
 * - Real-time notification support
 * - Knowledge Base search widget
 */

'use client'

import { useEffect, useState } from 'react'
import { useRouter, usePathname } from 'next/navigation'
import { useAuth } from '@/app/providers'
import { AppShell } from '@/components/layout/app-shell'
import { supportAgentNavigation } from '@/lib/navigation'
import { getDefaultPathForRole } from '@/lib/auth/route-config'
import { AgentKbSearch } from '@/components/chat/agent-kb-search'
import { BookOpen, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

export default function AgentLayout({
    children,
}: {
    children: React.ReactNode
}) {
    const { user, loading } = useAuth()
    const router = useRouter()
    const pathname = usePathname()
    const [showKbSearch, setShowKbSearch] = useState(false)

    useEffect(() => {
        if (!loading && user) {
            const allowedRoles = ['support_agent', 'support_manager', 'system_admin']

            if (!allowedRoles.includes(user.role)) {
                // Redirect non-agents to their role-appropriate page
                router.replace(getDefaultPathForRole(user.role))
            }
        }
    }, [user, loading, router])

    if (loading) {
        return (
            <div className="flex h-screen items-center justify-center">
                <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
            </div>
        )
    }

    if (!user || !['support_agent', 'support_manager', 'system_admin'].includes(user.role)) {
        return null
    }

    return (
        <AppShell
            navigation={supportAgentNavigation}
            activeHref={pathname}
            title="وحدة الدعم"
            description="إدارة ومتابعة التذاكر والطلبات"
            breadcrumbs={[]}
        >
            {children}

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
        </AppShell>
    )
}
