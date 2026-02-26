"use client"

import { useEffect, useState, useCallback } from "react"
import { Users, UserCheck, UserX, Shield, Activity } from "lucide-react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"

interface AdminStats {
    total: number
    active: number
    suspended: number
    superAdmins: number
    admins: number
    support: number
    recentlyActive: number
}

interface AdminStatsCardsProps {
    refreshTrigger?: number
}

export function AdminStatsCards({ refreshTrigger }: AdminStatsCardsProps) {
    const [stats, setStats] = useState<AdminStats | null>(null)
    const [loading, setLoading] = useState(true)

    const fetchStats = useCallback(async () => {
        try {
            setLoading(true)
            const response = await fetch("/api/admin/system-admins?include_inactive=true")
            const data = await response.json()

            if (data.success && data.data) {
                const admins = data.data
                const now = new Date()
                const oneDayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000)

                const calculatedStats: AdminStats = {
                    total: admins.length,
                    active: admins.filter((a: { is_active: boolean }) => a.is_active).length,
                    suspended: admins.filter((a: { status: string }) => a.status === 'suspended').length,
                    superAdmins: admins.filter((a: { admin_level: string }) => a.admin_level === 'super_admin').length,
                    admins: admins.filter((a: { admin_level: string }) => a.admin_level === 'admin').length,
                    support: admins.filter((a: { admin_level: string }) => a.admin_level === 'support').length,
                    recentlyActive: admins.filter((a: { last_active: string }) => 
                        a.last_active && new Date(a.last_active) > oneDayAgo
                    ).length,
                }
                setStats(calculatedStats)
            }
        } catch (error) {
            console.error("Error fetching admin stats:", error)
        } finally {
            setLoading(false)
        }
    }, [])

    useEffect(() => {
        fetchStats()
    }, [fetchStats, refreshTrigger])

    if (loading) {
        return (
            <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-4">
                {Array.from({ length: 7 }).map((_, i) => (
                    <Card key={i}>
                        <CardHeader className="pb-2">
                            <Skeleton className="h-4 w-20" />
                        </CardHeader>
                        <CardContent>
                            <Skeleton className="h-8 w-12" />
                        </CardContent>
                    </Card>
                ))}
            </div>
        )
    }

    if (!stats) return null

    const statItems = [
        {
            title: "إجمالي المسؤولين",
            value: stats.total,
            icon: Users,
            color: "text-blue-600",
            bgColor: "bg-blue-100 dark:bg-blue-900/30",
        },
        {
            title: "نشط",
            value: stats.active,
            icon: UserCheck,
            color: "text-green-600",
            bgColor: "bg-green-100 dark:bg-green-900/30",
        },
        {
            title: "معلق",
            value: stats.suspended,
            icon: UserX,
            color: "text-red-600",
            bgColor: "bg-red-100 dark:bg-red-900/30",
        },
        {
            title: "مسؤول أعلى",
            value: stats.superAdmins,
            icon: Shield,
            color: "text-purple-600",
            bgColor: "bg-purple-100 dark:bg-purple-900/30",
        },
        {
            title: "مسؤول",
            value: stats.admins,
            icon: Shield,
            color: "text-indigo-600",
            bgColor: "bg-indigo-100 dark:bg-indigo-900/30",
        },
        {
            title: "دعم",
            value: stats.support,
            icon: Shield,
            color: "text-cyan-600",
            bgColor: "bg-cyan-100 dark:bg-cyan-900/30",
        },
        {
            title: "نشط اليوم",
            value: stats.recentlyActive,
            icon: Activity,
            color: "text-amber-600",
            bgColor: "bg-amber-100 dark:bg-amber-900/30",
        },
    ]

    return (
        <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-4">
            {statItems.map((item) => {
                const Icon = item.icon
                return (
                    <Card key={item.title}>
                        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                            <CardTitle className="text-xs font-medium text-muted-foreground">
                                {item.title}
                            </CardTitle>
                            <div className={`p-1.5 rounded-md ${item.bgColor}`}>
                                <Icon className={`h-3.5 w-3.5 ${item.color}`} />
                            </div>
                        </CardHeader>
                        <CardContent>
                            <div className="text-2xl font-bold">{item.value}</div>
                        </CardContent>
                    </Card>
                )
            })}
        </div>
    )
}
