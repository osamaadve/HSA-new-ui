"use client"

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
            render: (_, row) => (
                <div>
                    <p className="font-semibold">{row.name}</p>
                    <p className="text-xs text-muted-foreground">{row.subdomain}.yourdomain.com</p>
                </div>
            ),
        },
        {
            key: "subscription_tier",
            label: "Plan",
            render: (value) => (
                <Badge variant={value === "enterprise" ? "default" : "secondary"} size="sm" className="capitalize">
                    {value as string}
                </Badge>
            ),
        },
        {
            key: "status",
            label: "Status",
            render: (value) => <TenantStatusBadge status={value as string} />,
        },
        {
            key: "user_count",
            label: "Users",
            sortable: true,
            render: (value) => <span>{value || 0}</span>,
        },
        {
            key: "created_at",
            label: "Created",
            sortable: true,
            render: (value) => <span>{format(new Date(value as string), "PP")}</span>,
        },
        {
            key: "actions",
            label: "Actions",
            align: "right",
            render: (_, row) => <TenantActions tenant={row} onUpdate={onUpdate} />,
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
