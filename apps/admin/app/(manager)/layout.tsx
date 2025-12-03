/**
 * Support Manager Layout
 * 
 * Main layout for support manager pages.
 * - Restricts access to support_manager and system_admin roles
 * - Provides manager-specific navigation
 * - Tenant context display
 */

'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { useAuth } from '@/app/providers'
import { AppShell } from '@/components/layout/app-shell'
import { supportManagerNavigation } from '@/lib/navigation'
import { getDefaultPathForRole } from '@/lib/auth/route-config'

export default function ManagerLayout({
    children,
}: {
    children: React.ReactNode
}) {
    const { user, loading } = useAuth()
    const router = useRouter()

    useEffect(() => {
        if (!loading && user) {
            const allowedRoles = ['support_manager', 'system_admin']

            if (!allowedRoles.includes(user.role)) {
                // Redirect non-managers to their role-appropriate dashboard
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

    if (!user || !['support_manager', 'system_admin'].includes(user.role)) {
        return null
    }

    return (
        <AppShell
            navigation={supportManagerNavigation}
            title="لوحة الإدارة"
            description="إدارة الفريق والأداء والإعدادات"
            breadcrumbs={[]}
        >
            {children}
        </AppShell>
    )
}
