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
import { useAdminPermissions } from "@/lib/hooks/use-admin-permissions"

interface UserManagementTabProps {
    tenant: Tenant
}

export function UserManagementTab({ tenant }: UserManagementTabProps) {
    const { toast } = useToast()
    const { hasPermission } = useAdminPermissions()
    const canDeleteUsers = hasPermission('tenant_settings.users_delete')
    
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
                title: "خطأ",
                description: error instanceof Error ? error.message : "فشل في تحميل المستخدمين",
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
        if (!confirm("هل أنت متأكد من إلغاء تفعيل هذا المستخدم؟")) return

        try {
            const response = await fetch(`/api/admin/tenants/${tenant.id}/users/${userId}`, {
                method: "DELETE",
            })

            if (!response.ok) throw new Error("Failed to deactivate user")

            toast({
                title: "تم بنجاح",
                description: "تم إلغاء تفعيل المستخدم بنجاح",
            })
            fetchUsers()
        } catch (error) {
            console.error("Error deactivating user:", error)
            toast({
                title: "خطأ",
                description: "فشل في إلغاء تفعيل المستخدم",
                variant: "destructive",
            })
        }
    }

    const columns: ColumnDef<TenantUser>[] = [
        {
            accessorKey: "full_name",
            header: "الاسم",
            cell: ({ row }) => (
                <div className="flex flex-col">
                    <span className="font-medium">{row.original.full_name || row.original.email}</span>
                    <span className="text-xs text-muted-foreground">{row.original.email}</span>
                </div>
            ),
        },
        {
            accessorKey: "phone",
            header: "الهاتف",
            cell: ({ row }) => row.original.phone || (
                <span className="text-muted-foreground">-</span>
            ),
        },
        {
            accessorKey: "role",
            header: "الدور",
            cell: ({ row }) => {
                const role = row.original.role
                const icon = {
                    system_admin: <ShieldAlert className="me-1 h-3 w-3 text-destructive" />,
                    support_manager: <ShieldCheck className="me-1 h-3 w-3 text-primary" />,
                    support_agent: <Shield className="me-1 h-3 w-3 text-success" />,
                    customer: <User className="me-1 h-3 w-3 text-muted-foreground" />,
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
            header: "الفريق",
            cell: ({ row }) => row.original.team_name || "-",
        },
        {
            accessorKey: "district_name",
            header: "المنطقة",
            cell: ({ row }) => row.original.district_name || (
                <span className="text-muted-foreground">-</span>
            ),
        },
        {
            accessorKey: "is_active",
            header: "الحالة",
            cell: ({ row }) => (
                <Badge variant={row.original.is_active ? "default" : "secondary"}>
                    {row.original.is_active ? "نشط" : "غير نشط"}
                </Badge>
            ),
        },
        {
            accessorKey: "last_login",
            header: "آخر دخول",
            cell: ({ row }) => {
                return row.original.last_login
                    ? format(new Date(row.original.last_login), "PP p")
                    : "لم يدخل بعد"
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
                            <DropdownMenuLabel>الإجراءات</DropdownMenuLabel>
                            <DropdownMenuItem onClick={() => navigator.clipboard.writeText(user.id)}>
                                نسخ المعرف
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem onClick={() => handleEdit(user)}>تعديل التفاصيل</DropdownMenuItem>
                            {canDeleteUsers && (
                                <DropdownMenuItem
                                    className="text-destructive"
                                    onClick={() => handleDeactivate(user.id)}
                                >
                                    إلغاء التفعيل
                                </DropdownMenuItem>
                            )}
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
                <h3 className="text-lg font-medium">المستخدمون ({total})</h3>
                <Button onClick={() => setCreateModalOpen(true)}>
                    <Plus className="ms-2 h-4 w-4" />
                    إضافة مستخدم
                </Button>
            </div>

            {/* Filters */}
            <div className="flex flex-wrap gap-2 items-center">
                <div className="flex-1 min-w-[200px]">
                    <Input
                        placeholder="البحث بالاسم أو البريد..."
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
                        <SelectValue placeholder="تصفية بالدور" />
                    </SelectTrigger>
                    <SelectContent>
                        <SelectItem value="all">جميع الأدوار</SelectItem>
                        <SelectItem value="customer">عميل</SelectItem>
                        <SelectItem value="support_agent">وكيل دعم</SelectItem>
                        <SelectItem value="support_manager">مدير دعم</SelectItem>
                    </SelectContent>
                </Select>
                <Select value={statusFilter || 'all'} onValueChange={(value) => {
                    setStatusFilter(value)
                    setPage(1)
                }}>
                    <SelectTrigger className="w-[180px]">
                        <SelectValue placeholder="تصفية بالحالة" />
                    </SelectTrigger>
                    <SelectContent>
                        <SelectItem value="all">جميع الحالات</SelectItem>
                        <SelectItem value="true">نشط</SelectItem>
                        <SelectItem value="false">غير نشط</SelectItem>
                    </SelectContent>
                </Select>
                {hasFilters && (
                    <Button variant="ghost" size="sm" onClick={clearFilters}>
                        <X className="ms-2 h-4 w-4" />
                        مسح الفلاتر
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
                        صفحة {page} من {totalPages} • عرض {users.length} من {total} مستخدم
                    </div>
                    <div className="flex gap-2">
                        <Button
                            variant="outline"
                            size="sm"
                            onClick={() => setPage(p => Math.max(1, p - 1))}
                            disabled={page === 1 || loading}
                        >
                            السابق
                        </Button>
                        <Button
                            variant="outline"
                            size="sm"
                            onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                            disabled={page >= totalPages || loading}
                        >
                            التالي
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
