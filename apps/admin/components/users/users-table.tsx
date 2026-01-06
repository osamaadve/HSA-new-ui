"use client"

import { useRouter } from "next/navigation"
import { format } from "date-fns"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { DataTable } from "@/components/ui/data-table"
import { GlobalUser } from "@/lib/types/user"
import { UserRoleBadge } from "./user-role-badge"
import { UserStatusBadge } from "./user-status-badge"
import { UserActions } from "./user-actions"
import { ColumnDef } from "@tanstack/react-table"

interface UsersTableProps {
    users: GlobalUser[]
    onUpdate: () => void
    onEdit: (user: GlobalUser) => void
}

export function UsersTable({ users, onUpdate, onEdit }: UsersTableProps) {
    const router = useRouter()

    const columns: ColumnDef<GlobalUser>[] = [
        {
            accessorKey: "name",
            header: "المستخدم",
            cell: ({ row }) => {
                const user = row.original
                const initials = user.name
                    .split(" ")
                    .map((n) => n[0])
                    .join("")
                    .toUpperCase()
                    .slice(0, 2)

                return (
                    <div className="flex items-center gap-3">
                        <Avatar className="h-8 w-8">
                            <AvatarImage src={user.avatar_url || undefined} alt={user.name} />
                            <AvatarFallback>{initials}</AvatarFallback>
                        </Avatar>
                        <div>
                            <div className="font-medium">{user.name}</div>
                            <div className="text-sm text-muted-foreground">{user.email}</div>
                        </div>
                    </div>
                )
            },
        },
        {
            accessorKey: "role",
            header: "الدور",
            cell: ({ row }) => <UserRoleBadge role={row.original.role} />,
        },
        {
            accessorKey: "tenant_name",
            header: "المستأجر",
            cell: ({ row }) => {
                const tenantName = row.original.tenant_name
                return tenantName ? (
                    <span className="text-sm">{tenantName}</span>
                ) : (
                    <span className="text-sm text-muted-foreground">لا يوجد</span>
                )
            },
        },
        {
            accessorKey: "status",
            header: "الحالة",
            cell: ({ row }) => <UserStatusBadge status={row.original.status} />,
        },
        {
            accessorKey: "last_login",
            header: "آخر تسجيل دخول",
            cell: ({ row }) => {
                const lastLogin = row.original.last_login
                return lastLogin ? (
                    <span className="text-sm">{new Date(lastLogin).toLocaleDateString('ar-EG', { year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</span>
                ) : (
                    <span className="text-sm text-muted-foreground">أبداً</span>
                )
            },
        },
        {
            id: "actions",
            cell: ({ row }) => (
                <UserActions
                    user={row.original}
                    onUpdate={onUpdate}
                    onEdit={onEdit}
                />
            ),
        },
    ]

    return (
        <DataTable
            columns={columns}
            data={users}
            searchKey="name"
        />
    )
}
