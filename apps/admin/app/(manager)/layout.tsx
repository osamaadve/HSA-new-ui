/**
 * Support Manager Layout
 * 
 * Main layout for support manager pages.
 * - Restricts access to support_manager and system_admin roles
 * - Provides manager-specific navigation
 * - Displays tenant/company name in header
 * - Shows pending extension requests badge
 * - Shows managed team names as tags
 */

'use client'

import { useEffect, useState, useRef } from 'react'
import { useRouter, usePathname } from 'next/navigation'
import { useAuth } from '@/app/providers'
import { AppShell } from '@/components/layout/app-shell'
import { supportManagerNavigation } from '@/lib/navigation'
import { getDefaultPathForRole } from '@/lib/auth/route-config'
import { getTenantClaims } from '@/lib/auth/jwt-claims'
import { Building2, Users } from 'lucide-react'
import { PendingExtensionsBadge } from '@/components/sla/pending-extensions-badge'

interface ManagedTeam {
    id: string
    name: string
}

export default function ManagerLayout({
    children,
}: {
    children: React.ReactNode
}) {
    const { user, loading } = useAuth()
    const router = useRouter()
    const pathname = usePathname()
    const [tenantName, setTenantName] = useState<string>('')
    const [managedTeams, setManagedTeams] = useState<ManagedTeam[]>([])
    const hasFetchedTenant = useRef(false)
    const hasFetchedTeams = useRef(false)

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

            // Fetch managed teams only once
            if (!hasFetchedTeams.current) {
                hasFetchedTeams.current = true
                fetchManagedTeams()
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

    const fetchManagedTeams = async () => {
        try {
            const response = await fetch('/api/manager/my-teams')
            if (response.ok) {
                const data = await response.json()
                if (data.success && data.teams) {
                    setManagedTeams(data.teams)
                }
            }
        } catch (error) {
            console.error('Error fetching managed teams:', error)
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
            activeHref={pathname}
            title="لوحة الإدارة"
            description="إدارة الفريق والأداء والإعدادات"
            breadcrumbs={[]}
            actions={
                <div className="flex items-center gap-3">
                    {/* Managed Teams Tags */}
                    {managedTeams.length > 0 && (
                        <div className="flex items-center gap-1.5 flex-wrap">
                            <Users className="h-4 w-4 text-muted-foreground" />
                            {managedTeams.map((team) => (
                                <span
                                    key={team.id}
                                    className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-300"
                                >
                                    {team.name}
                                </span>
                            ))}
                        </div>
                    )}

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

