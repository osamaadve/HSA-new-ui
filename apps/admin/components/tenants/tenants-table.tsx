"use client"

import * as React from "react"
import { format } from "date-fns"
import { Badge } from "@/components/ui/badge"
import { DataTable, TableColumn } from "@/components/ui/table"
import { Tenant } from "@/lib/types/tenant"
import { TenantStatusBadge } from "./tenant-status-badge"
import { TenantActions } from "./tenant-actions"

interface TenantsTableProps {
    data: Tenant[]
    onUpdate: () => void
}

export function TenantsTable({ data, onUpdate }: TenantsTableProps) {
    const columns: TableColumn<Tenant>[] = [
        {
            key: "name",
            label: "Tenant",
            sortable: true,
            render: (_, row): React.ReactNode => (
                <div>
                    <p className="font-semibold">{row.name}</p>
                    <p className="text-xs text-muted-foreground">{row.subdomain}.yourdomain.com</p>
                </div>
            ),
        },
        {
            key: "subscription_tier",
            label: "Plan",
            render: (value): React.ReactNode => (
                <Badge variant={value === "enterprise" ? "default" : "secondary"} size="sm" className="capitalize">
                    {String(value || '')}
                </Badge>
            ),
        },
        {
            key: "status",
            label: "Status",
            render: (value): React.ReactNode => <TenantStatusBadge status={String(value || '')} />,
        },
        {
            key: "user_count",
            label: "Users",
            sortable: true,
            render: (value): React.ReactNode => <span>{Number(value) || 0}</span>,
        },
        {
            key: "created_at",
            label: "Created",
            sortable: true,
            render: (value): React.ReactNode => <span>{format(new Date(String(value)), "PP")}</span>,
        },
        {
            key: "actions",
            label: "Actions",
            align: "right",
            render: (_, row): React.ReactNode => <TenantActions tenant={row} onUpdate={onUpdate} />,
        },
    ]

    return (
        <DataTable
            columns={columns}
            data={data}
            pagination={{
                page: 1,
                limit: data.length,
                total: data.length,
                onPageChange: () => { },
            }}
        />
    )
}
