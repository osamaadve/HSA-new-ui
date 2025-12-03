/**
 * Support Agent Layout
 * 
 * Main layout for support agent pages.
 * - Restricts access to support_agent, support_manager, and system_admin roles
 * - Provides agent-specific navigation
 * - Real-time notification support
 */

'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { useAuth } from '@/app/providers'
import { AppShell } from '@/components/layout/app-shell'
import { supportAgentNavigation } from '@/lib/navigation'
import { getDefaultPathForRole } from '@/lib/auth/route-config'

export default function AgentLayout({
    children,
}: {
    children: React.ReactNode
}) {
    const { user, loading } = useAuth()
    const router = useRouter()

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
            title="وحدة الدعم"
            description="إدارة ومتابعة التذاكر والطلبات"
            breadcrumbs={[]}
        >
            {children}
        </AppShell>
    )
}
