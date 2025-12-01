"use client"

import { useState, useEffect } from "react"
import { Plus } from "lucide-react"
import { AppShell } from "@/components/layout/app-shell"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { SelectField } from "@/components/ui/select"
import { SelectItem } from "@/components/ui/select"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { systemAdminNavigation } from "@/lib/navigation"
import { GlobalUser } from "@/lib/types/user"
import { UsersTable } from "@/components/users/users-table"
import { UserFormModal } from "@/components/users/user-form-modal"
import { useToast } from "@/components/ui/use-toast"

interface Tenant {
    id: string
    name: string
}

export default function GlobalUsersPage() {
    const [users, setUsers] = useState<GlobalUser[]>([])
    const [tenants, setTenants] = useState<Tenant[]>([])
    const [loading, setLoading] = useState(true)
    const [query, setQuery] = useState("")
    const [roleFilter, setRoleFilter] = useState("all")
    const [statusFilter, setStatusFilter] = useState("all")
    const [tenantFilter, setTenantFilter] = useState("all")
    const [formModalOpen, setFormModalOpen] = useState(false)
    const [editingUser, setEditingUser] = useState<GlobalUser | null>(null)
    const { toast } = useToast()

    // Fetch users with filters
    const fetchUsers = async () => {
        try {
            setLoading(true)
            const params = new URLSearchParams()
            params.append("_t", Date.now().toString())
            if (query) params.append("search", query)
            if (roleFilter && roleFilter !== "all") params.append("role", roleFilter)
            if (statusFilter && statusFilter !== "all") params.append("status", statusFilter)
            if (tenantFilter && tenantFilter !== "all") params.append("tenant_id", tenantFilter)

            const response = await fetch(`/api/admin/users?${params.toString()}`)
            if (!response.ok) throw new Error("Failed to fetch users")

            const data = await response.json()
            setUsers(data.users || [])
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

    // Fetch tenants for the filter dropdown
    const fetchTenants = async () => {
        try {
            const response = await fetch("/api/admin/tenants")
            if (!response.ok) throw new Error("Failed to fetch tenants")

            const data = await response.json()
            setTenants(data.tenants || [])
        } catch (error) {
            console.error("Error fetching tenants:", error)
        }
    }

    useEffect(() => {
        fetchTenants()
    }, [])

    useEffect(() => {
        const timer = setTimeout(() => {
            fetchUsers()
        }, 300) // Debounce search
        return () => clearTimeout(timer)
    }, [query, roleFilter, statusFilter, tenantFilter])

    const handleEdit = (user: GlobalUser) => {
        setEditingUser(user)
        setFormModalOpen(true)
    }

    const handleCloseModal = () => {
        setFormModalOpen(false)
        setEditingUser(null)
    }

    return (
        <>
            <AppShell
                navigation={systemAdminNavigation}
                title="Global User Management"
                description="Manage users across all tenants"
                breadcrumbs={[
                    { label: "Dashboard", href: "/dashboard" },
                    { label: "Global Users" },
                ]}
                activeHref="/global-users"
                actions={
                    <Button onClick={() => setFormModalOpen(true)}>
                        <Plus className="mr-2 h-4 w-4" />
                        Create User
                    </Button>
                }
            >
                <div className="space-y-6">
                    {/* Filters */}
                    <Card>
                        <CardHeader>
                            <CardTitle>Filters</CardTitle>
                            <CardDescription>Search and filter users across all tenants</CardDescription>
                        </CardHeader>
                        <CardContent>
                            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
                                <Input
                                    placeholder="Search by name or email..."
                                    value={query}
                                    onChange={(e) => setQuery(e.target.value)}
                                />

                                <SelectField
                                    value={roleFilter}
                                    onValueChange={setRoleFilter}
                                    placeholder="All Roles"
                                >
                                    <SelectItem value="all">All Roles</SelectItem>
                                    <SelectItem value="customer">Customer</SelectItem>
                                    <SelectItem value="support_agent">Support Agent</SelectItem>
                                    <SelectItem value="support_manager">Support Manager</SelectItem>
                                    <SelectItem value="system_admin">System Admin</SelectItem>
                                </SelectField>

                                <SelectField
                                    value={statusFilter}
                                    onValueChange={setStatusFilter}
                                    placeholder="All Statuses"
                                >
                                    <SelectItem value="all">All Statuses</SelectItem>
                                    <SelectItem value="active">Active</SelectItem>
                                    <SelectItem value="inactive">Inactive</SelectItem>
                                    <SelectItem value="suspended">Suspended</SelectItem>
                                </SelectField>

                                <SelectField
                                    value={tenantFilter}
                                    onValueChange={setTenantFilter}
                                    placeholder="All Tenants"
                                >
                                    <SelectItem value="all">All Tenants</SelectItem>
                                    {tenants.map((tenant) => (
                                        <SelectItem key={tenant.id} value={tenant.id}>
                                            {tenant.name}
                                        </SelectItem>
                                    ))}
                                </SelectField>
                            </div>
                        </CardContent>
                    </Card>

                    {/* Users Table */}
                    <Card>
                        <CardHeader>
                            <CardTitle>All Users ({users.length})</CardTitle>
                            <CardDescription>
                                A list of all users in the system across all tenants
                            </CardDescription>
                        </CardHeader>
                        <CardContent>
                            {loading ? (
                                <div className="flex h-[400px] items-center justify-center">
                                    <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
                                </div>
                            ) : (
                                <UsersTable
                                    users={users}
                                    onUpdate={fetchUsers}
                                    onEdit={handleEdit}
                                />
                            )}
                        </CardContent>
                    </Card>
                </div>
            </AppShell>

            <UserFormModal
                open={formModalOpen}
                onOpenChange={handleCloseModal}
                user={editingUser}
                tenants={tenants}
                onSuccess={fetchUsers}
            />
        </>
    )
}
