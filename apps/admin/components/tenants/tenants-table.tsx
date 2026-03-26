"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { format } from "date-fns"
import { Badge } from "@/components/ui/badge"
import { DataTable, TableColumn } from "@/components/ui/table"
import { Tenant } from "@/lib/types/tenant"
import { TenantStatusBadge } from "./tenant-status-badge"
import { TenantActions } from "./tenant-actions"

interface TierMeta {
    tier: string
    displayName: string
    displayNameAr: string
    icon: string
    color: string
}

const COLOR_MAP: Record<string, string> = {
    gray: "bg-gray-100 text-gray-800 dark:bg-gray-800 dark:text-gray-200",
    blue: "bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200",
    purple: "bg-purple-100 text-purple-800 dark:bg-purple-900 dark:text-purple-200",
    amber: "bg-amber-100 text-amber-800 dark:bg-amber-900 dark:text-amber-200",
    green: "bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200",
    red: "bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-200",
    indigo: "bg-indigo-100 text-indigo-800 dark:bg-indigo-900 dark:text-indigo-200",
    pink: "bg-pink-100 text-pink-800 dark:bg-pink-900 dark:text-pink-200",
    teal: "bg-teal-100 text-teal-800 dark:bg-teal-900 dark:text-teal-200",
    orange: "bg-orange-100 text-orange-800 dark:bg-orange-900 dark:text-orange-200",
}

interface TenantsTableProps {
    data: Tenant[]
    onUpdate: () => void
    tierList?: TierMeta[]
}

export function TenantsTable({ data, onUpdate, tierList = [] }: TenantsTableProps) {
    const router = useRouter()
    
    const handleRowClick = (tenant: Tenant) => {
        router.push(`/tenants/${tenant.id}`)
    }
    
    const columns: TableColumn<Tenant>[] = [
        {
            key: "name",
            label: "المستأجر",
            sortable: true,
            render: (_, row): React.ReactNode => (
                <div>
                    <p className="font-semibold">{row.name}</p>
                    <p className="text-xs text-muted-foreground">{row.subdomain}.{process.env.NEXT_PUBLIC_DOMAIN || 'yourdomain.com'}</p>
                </div>
            ),
        },
        {
            key: "subscription_tier",
            label: "الخطة",
            render: (value): React.ReactNode => {
                const tierKey = String(value || '')
                const meta = tierList.find(t => t.tier === tierKey)
                const colorClass = meta ? COLOR_MAP[meta.color] || COLOR_MAP.blue : ''
                return (
                    <Badge variant="secondary" size="sm" className={colorClass || 'capitalize'}>
                        {meta?.displayNameAr || tierKey}
                    </Badge>
                )
            },
        },
        {
            key: "status",
            label: "الحالة",
            render: (value): React.ReactNode => <TenantStatusBadge status={String(value || '')} />,
        },
        {
            key: "user_count",
            label: "المستخدمين",
            sortable: true,
            render: (value): React.ReactNode => <span>{Number(value) || 0}</span>,
        },
        {
            key: "created_at",
            label: "تاريخ الإنشاء",
            sortable: true,
            render: (value): React.ReactNode => <span>{format(new Date(String(value)), "PP")}</span>,
        },
        {
            key: "actions",
            label: "إجراءات",
            align: "right",
            render: (_, row): React.ReactNode => <TenantActions tenant={row} onUpdate={onUpdate} />,
        },
    ]

    return (
        <DataTable
            columns={columns}
            data={data}
            onRowClick={handleRowClick}
            pagination={{
                page: 1,
                limit: data.length,
                total: data.length,
                onPageChange: () => { },
            }}
        />
    )
}
