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
    gray: "bg-muted text-muted-foreground",
    blue: "bg-primary/10 text-primary",
    purple: "bg-accent/10 text-accent",
    amber: "bg-warning/10 text-warning",
    green: "bg-success/10 text-success",
    red: "bg-destructive/10 text-destructive",
    indigo: "bg-primary/10 text-primary",
    pink: "bg-accent/10 text-accent",
    teal: "bg-secondary/10 text-secondary",
    orange: "bg-warning/10 text-warning",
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
