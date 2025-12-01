"use client"

import { useState, useEffect } from "react"
import { ColumnDef } from "@tanstack/react-table"
import { Plus, MoreHorizontal, Shield, ShieldAlert, ShieldCheck, User, Filter, X } from "lucide-react"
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
import { EditUserModal } from "../edit-user-modal"
import { Input } from "@/components/ui/input"
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select"

interface UserManagementTabProps {
    tenant: Tenant
}

export function UserManagementTab({ tenant }: UserManagementTabProps) {
    const { toast } = useToast()
    const [users, setUsers] = useState<TenantUser[]>([])
    const [loading, setLoading] = useState(true)
    const [createModalOpen, setCreateModalOpen] = useState(false)
    const [editModalOpen, setEditModalOpen] = useState(false)
    const [selectedUser, setSelectedUser] = useState<TenantUser | null>(null)
    
    // Filters and pagination
    const [search, setSearch] = useState("")
    const [roleFilter, setRoleFilter] = useState<string>("")
    const [statusFilter, setStatusFilter] = useState<string>("")
    const [total, setTotal] = useState(0)
    const [page, setPage] = useState(1)
    const [limit] = useState(50)

    const fetchUsers = async () => {
        try {
            setLoading(true)
            
            // Build query params
            const params = new URLSearchParams()
            params.set('limit', limit.toString())
            params.set('offset', ((page - 1) * limit).toString())
            if (search && search.trim()) params.set('search', search.trim())
            if (roleFilter && roleFilter !== 'all') params.set('role', roleFilter)
            if (statusFilter && statusFilter !== 'all') params.set('status', statusFilter)
            
            const response = await fetch(`/api/admin/tenants/${tenant.id}/users?${params}`)
            if (!response.ok) throw new Error("Failed to fetch users")
            const data = await response.json()
            
            // New API returns { success, users, total }
            if (data.success && data.users) {
                setUsers(data.users || [])
                setTotal(data.total || 0)
            } else {
                throw new Error(data.error || "Failed to fetch users")
            }
        } catch (error) {
            console.error("Error fetching users:", error)
            toast({
                title: "Error",
                description: error instanceof Error ? error.message : "Failed to load users",
                variant: "destructive",
            })
            setUsers([]) // Clear users on error
        } finally {
            setLoading(false)
        }
    }

    useEffect(() => {
        fetchUsers()
    }, [tenant.id, page, search, roleFilter, statusFilter])

    const handleEdit = (user: TenantUser) => {
        setSelectedUser(user)
        setEditModalOpen(true)
    }

    const clearFilters = () => {
        setSearch("")
        setRoleFilter("all")
        setStatusFilter("all")
        setPage(1)
    }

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
            accessorKey: "full_name",
            header: "Name",
            cell: ({ row }) => (
                <div className="flex flex-col">
                    <span className="font-medium">{row.original.full_name || row.original.email}</span>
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
            accessorKey: "is_active",
            header: "Status",
            cell: ({ row }) => (
                <Badge variant={row.original.is_active ? "default" : "secondary"}>
                    {row.original.is_active ? "Active" : "Inactive"}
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
                            <DropdownMenuItem onClick={() => handleEdit(user)}>Edit Details</DropdownMenuItem>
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

    const totalPages = Math.ceil(total / limit)
    const hasFilters = search || (roleFilter && roleFilter !== 'all') || (statusFilter && statusFilter !== 'all')

    return (
        <div className="space-y-4">
            <div className="flex justify-between items-center">
                <h3 className="text-lg font-medium">Users ({total})</h3>
                <Button onClick={() => setCreateModalOpen(true)}>
                    <Plus className="mr-2 h-4 w-4" />
                    Add User
                </Button>
            </div>

            {/* Filters */}
            <div className="flex flex-wrap gap-2 items-center">
                <div className="flex-1 min-w-[200px]">
                    <Input
                        placeholder="Search by name or email..."
                        value={search}
                        onChange={(e) => {
                            setSearch(e.target.value)
                            setPage(1)
                        }}
                    />
                </div>
                <Select value={roleFilter || 'all'} onValueChange={(value) => {
                    setRoleFilter(value)
                    setPage(1)
                }}>
                    <SelectTrigger className="w-[180px]">
                        <SelectValue placeholder="Filter by role" />
                    </SelectTrigger>
                    <SelectContent>
                        <SelectItem value="all">All Roles</SelectItem>
                        <SelectItem value="customer">Customer</SelectItem>
                        <SelectItem value="support_agent">Support Agent</SelectItem>
                        <SelectItem value="support_manager">Support Manager</SelectItem>
                    </SelectContent>
                </Select>
                <Select value={statusFilter || 'all'} onValueChange={(value) => {
                    setStatusFilter(value)
                    setPage(1)
                }}>
                    <SelectTrigger className="w-[180px]">
                        <SelectValue placeholder="Filter by status" />
                    </SelectTrigger>
                    <SelectContent>
                        <SelectItem value="all">All Status</SelectItem>
                        <SelectItem value="true">Active</SelectItem>
                        <SelectItem value="false">Inactive</SelectItem>
                    </SelectContent>
                </Select>
                {hasFilters && (
                    <Button variant="ghost" size="sm" onClick={clearFilters}>
                        <X className="mr-2 h-4 w-4" />
                        Clear Filters
                    </Button>
                )}
            </div>

            <DataTable
                columns={columns}
                data={users}
                searchKey="full_name"
                loading={loading}
            />

            {/* Pagination */}
            {totalPages > 1 && (
                <div className="flex items-center justify-between">
                    <div className="text-sm text-muted-foreground">
                        Page {page} of {totalPages} • Showing {users.length} of {total} users
                    </div>
                    <div className="flex gap-2">
                        <Button
                            variant="outline"
                            size="sm"
                            onClick={() => setPage(p => Math.max(1, p - 1))}
                            disabled={page === 1 || loading}
                        >
                            Previous
                        </Button>
                        <Button
                            variant="outline"
                            size="sm"
                            onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                            disabled={page >= totalPages || loading}
                        >
                            Next
                        </Button>
                    </div>
                </div>
            )}

            <CreateUserModal
                tenant={tenant}
                open={createModalOpen}
                onOpenChange={setCreateModalOpen}
                onSuccess={fetchUsers}
            />

            <EditUserModal
                tenant={tenant}
                user={selectedUser}
                open={editModalOpen}
                onOpenChange={setEditModalOpen}
                onSuccess={fetchUsers}
            />
        </div>
    )
}
