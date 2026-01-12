/**
 * Customer Portal Layout
 * 
 * Main layout for customer-scoped pages.
 * - Restricts access to customer role only
 * - Provides customer-specific navigation
 * - Uses existing AppShell component
 */

'use client'

import { useEffect } from 'react'
import { useRouter, usePathname } from 'next/navigation'
import { useAuth } from '@/app/providers'
import { AppShell } from '@/components/layout/app-shell'
import { customerNavigation } from '@/lib/navigation'
import { getDefaultPathForRole } from '@/lib/auth/route-config'
import { ChatWidget } from '@/components/chat/chat-widget'

export default function CustomerLayout({
    children,
}: {
    children: React.ReactNode
}) {
    const { user, loading } = useAuth()
    const router = useRouter()
    const pathname = usePathname()

    useEffect(() => {
        if (!loading && user && user.role !== 'customer') {
            // Redirect non-customers to their role-appropriate dashboard
            router.replace(getDefaultPathForRole(user.role))
        }
    }, [user, loading, router])

    if (loading) {
        return (
            <div className="flex h-screen items-center justify-center">
                <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
            </div>
        )
    }

    if (!user || user.role !== 'customer') {
        return null
    }

    return (
        <>
            <AppShell
                navigation={customerNavigation}
                activeHref={pathname}
                title="مركز المساعدة"
                description="تتبع طلبات الدعم الخاصة بك"
                breadcrumbs={[]}
            >
                {children}
            </AppShell>
            <ChatWidget position="bottom-right" />
        </>
    )
}
