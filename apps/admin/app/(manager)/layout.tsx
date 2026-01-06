/**
 * Support Manager Layout
 * 
 * Main layout for support manager pages.
 * - Restricts access to support_manager and system_admin roles
 * - Provides manager-specific navigation
 * - Displays tenant/company name in header
 * - Shows pending extension requests badge
 */

'use client'

import { useEffect, useState, useRef } from 'react'
import { useRouter } from 'next/navigation'
import { useAuth } from '@/app/providers'
import { AppShell } from '@/components/layout/app-shell'
import { supportManagerNavigation } from '@/lib/navigation'
import { getDefaultPathForRole } from '@/lib/auth/route-config'
import { getTenantClaims } from '@/lib/auth/jwt-claims'
import { Building2 } from 'lucide-react'
import { PendingExtensionsBadge } from '@/components/sla/pending-extensions-badge'

export default function ManagerLayout({
    children,
}: {
    children: React.ReactNode
}) {
    const { user, loading } = useAuth()
    const router = useRouter()
    const [tenantName, setTenantName] = useState<string>('')
    const hasFetchedTenant = useRef(false)

    useEffect(() => {
        if (!loading && user) {
            const allowedRoles = ['support_manager', 'system_admin']

            if (!allowedRoles.includes(user.role)) {
                router.replace(getDefaultPathForRole(user.role))
            }

            // Fetch tenant name only once
            if (!hasFetchedTenant.current && !tenantName) {
                hasFetchedTenant.current = true
                fetchTenantName()
            }
        }
    }, [user, loading, router, tenantName])

    const fetchTenantName = async () => {
        try {
            // Try to get from JWT claims first
            const claims = await getTenantClaims()
            if (claims?.tenant_name) {
                setTenantName(claims.tenant_name)
                return
            }

            // Fallback: Fetch from API
            const response = await fetch('/api/tenant/info')
            if (response.ok) {
                const data = await response.json()
                if (data.name) {
                    setTenantName(data.name)
                    return
                }
            }

            // Last resort: Try user context
            const userWithTenant = user as typeof user & { tenant_name?: string }
            if (userWithTenant?.tenant_name) {
                setTenantName(userWithTenant.tenant_name)
            }
        } catch (error) {
            console.error('Error fetching tenant name:', error)
        }
    }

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
            actions={
                <div className="flex items-center gap-3">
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
                </div>
            }
        >
            {children}
        </AppShell>
    )
}

