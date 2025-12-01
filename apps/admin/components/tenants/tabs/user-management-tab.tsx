"use client"

import { useState, useEffect } from "react"
import { ColumnDef } from "@tanstack/react-table"
import { Plus, MoreHorizontal, Shield, ShieldAlert, ShieldCheck, User } from "lucide-react"
import { format } from "date-fns"

import { Button } from "@/components/ui/button"
import { DataTable } from "@/components/ui/data-table"
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Badge } from "@/components/ui/badge"
import { useToast } from "@/components/ui/use-toast"
import { Tenant, TenantUser } from "@/lib/types/tenant"
import { CreateUserModal } from "../create-user-modal"

interface UserManagementTabProps {
    tenant: Tenant
}

export function UserManagementTab({ tenant }: UserManagementTabProps) {
    const { toast } = useToast()
    const [users, setUsers] = useState<TenantUser[]>([])
    const [loading, setLoading] = useState(true)
    const [createModalOpen, setCreateModalOpen] = useState(false)

    const fetchUsers = async () => {
        try {
            setLoading(true)
            const response = await fetch(`/api/admin/tenants/${tenant.id}/users`)
            if (!response.ok) throw new Error("Failed to fetch users")
            const data = await response.json()
            setUsers(data.users)
        } catch (error) {
            console.error("Error fetching users:", error)
            toast({
                title: "Error",
                description: "Failed to load users",
                variant: "destructive",
            })
        } finally {
            setLoading(false)
        }
    }

    useEffect(() => {
        fetchUsers()
    }, [tenant.id])

    const handleDeactivate = async (userId: string) => {
        if (!confirm("Are you sure you want to deactivate this user?")) return

        try {
            const response = await fetch(`/api/admin/tenants/${tenant.id}/users/${userId}`, {
                method: "DELETE",
            })

            if (!response.ok) throw new Error("Failed to deactivate user")

            toast({
                title: "Success",
                description: "User deactivated successfully",
            })
            fetchUsers()
        } catch (error) {
            console.error("Error deactivating user:", error)
            toast({
                title: "Error",
                description: "Failed to deactivate user",
                variant: "destructive",
            })
        }
    }

    const columns: ColumnDef<TenantUser>[] = [
        {
            accessorKey: "name",
            header: "Name",
            cell: ({ row }) => (
                <div className="flex flex-col">
                    <span className="font-medium">{row.original.name}</span>
                    <span className="text-xs text-muted-foreground">{row.original.email}</span>
                </div>
            ),
        },
        {
            accessorKey: "role",
            header: "Role",
            cell: ({ row }) => {
                const role = row.original.role
                const icon = {
                    system_admin: <ShieldAlert className="mr-1 h-3 w-3 text-red-500" />,
                    support_manager: <ShieldCheck className="mr-1 h-3 w-3 text-blue-500" />,
                    support_agent: <Shield className="mr-1 h-3 w-3 text-green-500" />,
                    customer: <User className="mr-1 h-3 w-3 text-gray-500" />,
                }[role]

                return (
                    <div className="flex items-center capitalize">
                        {icon}
                        {role.replace("_", " ")}
                    </div>
                )
            },
        },
        {
            accessorKey: "team_name",
            header: "Team",
            cell: ({ row }) => row.original.team_name || "-",
        },
        {
            accessorKey: "status",
            header: "Status",
            cell: ({ row }) => (
                <Badge variant={row.original.status === "active" ? "default" : "secondary"}>
                    {row.original.status}
                </Badge>
            ),
        },
        {
            accessorKey: "last_login",
            header: "Last Login",
            cell: ({ row }) => {
                return row.original.last_login
                    ? format(new Date(row.original.last_login), "PP p")
                    : "Never"
            },
        },
        {
            id: "actions",
            cell: ({ row }) => {
                const user = row.original

                return (
                    <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                            <Button variant="ghost" className="h-8 w-8 p-0">
                                <span className="sr-only">Open menu</span>
                                <MoreHorizontal className="h-4 w-4" />
                            </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                            <DropdownMenuLabel>Actions</DropdownMenuLabel>
                            <DropdownMenuItem onClick={() => navigator.clipboard.writeText(user.id)}>
                                Copy ID
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem>Edit Details</DropdownMenuItem>
                            <DropdownMenuItem
                                className="text-red-600"
                                onClick={() => handleDeactivate(user.id)}
                            >
                                Deactivate User
                            </DropdownMenuItem>
                        </DropdownMenuContent>
                    </DropdownMenu>
                )
            },
        },
    ]

    return (
        <div className="space-y-4">
            <div className="flex justify-between">
                <h3 className="text-lg font-medium">Users</h3>
                <Button onClick={() => setCreateModalOpen(true)}>
                    <Plus className="mr-2 h-4 w-4" />
                    Add User
                </Button>
            </div>

            <DataTable
                columns={columns}
                data={users}
                searchKey="name"
                loading={loading}
            />

            <CreateUserModal
                tenant={tenant}
                open={createModalOpen}
                onOpenChange={setCreateModalOpen}
                onSuccess={fetchUsers}
            />
        </div>
    )
}
