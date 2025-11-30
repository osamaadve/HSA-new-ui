"use client"

import { useMemo, useState, useEffect } from "react"
import {
  Building2,
  Eye,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Settings,
  Trash2,
  Users2,
  Users,
  Server,
  Activity,
  Save,
  X,
  Database
} from "lucide-react"

import { AppShell } from "@/components/layout/app-shell"
import { StatCard } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { DataTable, type TableColumn } from "@/components/ui/table"
import {
  Modal,
  ModalContent,
  ModalDescription,
  ModalFooter,
  ModalHeader,
  ModalTitle,
} from "@/components/ui/modal"
import { SelectField, SelectItem } from "@/components/ui/select"
import { toast } from "@/components/ui/use-toast"
import { systemAdminNavigation } from "@/lib/navigation"

// Types
type Tenant = {
  id: string
  name: string
  subdomain: string
  schema_name: string
  subscription_tier: string
  status: string
  created_at: string
  settings?: {
    company_size?: string
    industry?: string
  }
  features?: Record<string, boolean>
  user_count?: number
}

export default function TenantsPage() {
  const [query, setQuery] = useState("")
  const [viewModalOpen, setViewModalOpen] = useState(false)
  const [editModalOpen, setEditModalOpen] = useState(false)
  const [createModalOpen, setCreateModalOpen] = useState(false)
  const [selectedTenant, setSelectedTenant] = useState<Tenant | null>(null)
  const [tenants, setTenants] = useState<Tenant[]>([])
  const [loading, setLoading] = useState(true)

  const [createFormData, setCreateFormData] = useState({
    name: "",
    subdomain: "",
    owner_email: "",
    owner_name: "",
    subscription_tier: "professional",
    company_size: "",
    industry: "",
  })

  const [editFormData, setEditFormData] = useState({
    name: "",
    subdomain: "",
    status: "active",
    subscription_tier: "professional",
  })

  // Fetch tenants on mount
  useEffect(() => {
    fetchTenants()
  }, [])

  const fetchTenants = async () => {
    try {
      setLoading(true)
      // Add timestamp to prevent caching issues
      const response = await fetch(`/api/admin/tenants?_t=${Date.now()}`)
      if (!response.ok) throw new Error("Failed to fetch tenants")
      const data = await response.json()
      console.log('📊 Fetched tenants data:', data)
      setTenants(data.tenants || [])
    } catch (error) {
      console.error("Error fetching tenants:", error)
      toast({
        title: "Error",
        description: "Failed to load tenants",
        variant: "destructive",
      })
    } finally {
      setLoading(false)
    }
  }

  const filteredTenants = useMemo(() => {
    if (!query) return tenants
    return tenants.filter((tenant) =>
      tenant.name.toLowerCase().includes(query.toLowerCase()) ||
      tenant.subdomain.toLowerCase().includes(query.toLowerCase())
    )
  }, [query, tenants])

  const handleView = (tenant: Tenant) => {
    setSelectedTenant(tenant)
    setViewModalOpen(true)
  }

  const handleEdit = (tenant: Tenant) => {
    setSelectedTenant(tenant)
    setEditFormData({
      name: tenant.name,
      subdomain: tenant.subdomain,
      status: tenant.status,
      subscription_tier: tenant.subscription_tier,
    })
    setEditModalOpen(true)
  }

  const handleCreate = async () => {
    try {
      // Map subscription_tier to plan for the API
      const payload = {
        ...createFormData,
        plan: createFormData.subscription_tier
      }
      delete payload.subscription_tier
      
      const response = await fetch("/api/admin/tenants", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })

      if (!response.ok) {
        const error = await response.json()
        throw new Error(error.error || "Failed to create tenant")
      }

      const data = await response.json()
      
      toast({
        title: "Success",
        description: `Tenant "${createFormData.name}" created successfully`,
        variant: "success",
      })
      
      setCreateModalOpen(false)
      setCreateFormData({
        name: "",
        subdomain: "",
        owner_email: "",
        owner_name: "",
        subscription_tier: "professional",
        company_size: "",
        industry: "",
      })
      
      // Refresh tenants list immediately
      await fetchTenants()
      console.log('🔄 Refreshed tenants list after creation')
    } catch (error: any) {
      toast({
        title: "Error",
        description: error.message || "Failed to create tenant",
        variant: "destructive",
      })
    }
  }

  const handleSaveEdit = async () => {
    if (!selectedTenant) return

    try {
      const response = await fetch(`/api/admin/tenants/${selectedTenant.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(editFormData),
      })

      if (!response.ok) throw new Error("Failed to update tenant")

      toast({
        title: "Saved",
        description: `${editFormData.name} updated successfully`,
        variant: "success",
      })
      
      setEditModalOpen(false)
      fetchTenants()
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to update tenant",
        variant: "destructive",
      })
    }
  }

  const handleDelete = async (tenant: Tenant) => {
    if (!confirm(`Are you sure you want to delete "${tenant.name}"?`)) return

    try {
      const response = await fetch(`/api/admin/tenants/${tenant.id}`, {
        method: "DELETE",
      })

      if (!response.ok) throw new Error("Failed to delete tenant")

      toast({
        title: "Deleted",
        description: `${tenant.name} deleted successfully`,
        variant: "success",
      })
      
      fetchTenants()
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to delete tenant",
        variant: "destructive",
      })
    }
  }

  const columns: TableColumn<Tenant>[] = [
    {
      key: "name",
      label: "Tenant Name",
      render: (_, row) => (
        <div>
          <p className="font-semibold">{row.name}</p>
          <p className="text-xs text-muted-foreground">{row.subdomain}.yourdomain.com</p>
        </div>
      ),
    },
    {
      key: "subscription_tier",
      label: "Subscription",
      render: (value) => (
        <Badge
          variant={value === "enterprise" ? "default" : "secondary"}
          size="sm"
        >
          {String(value).charAt(0).toUpperCase() + String(value).slice(1)}
        </Badge>
      ),
    },
    {
      key: "status",
      label: "Status",
      render: (value) => (
        <Badge
          variant={value === "active" ? "success" : "warning"}
          size="sm"
        >
          {String(value).charAt(0).toUpperCase() + String(value).slice(1)}
        </Badge>
      ),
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
      render: (value) => <span>{new Date(String(value)).toLocaleDateString()}</span>,
    },
    {
      key: "actions",
      label: "Actions",
      render: (_, row) => (
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="secondary" onClick={() => handleView(row)}>
            <Eye className="h-4 w-4" />
            View
          </Button>
          <Button size="sm" variant="outline" onClick={() => handleEdit(row)}>
            <Pencil className="h-4 w-4" />
            Edit
          </Button>
          <Button size="sm" variant="ghost" onClick={() => handleDelete(row)}>
            <Trash2 className="h-4 w-4" />
            Delete
          </Button>
        </div>
      ),
    },
  ]

  const stats = [
    {
      title: "Total Tenants",
      value: tenants.length.toString(),
      delta: `${tenants.filter(t => t.status === "active").length} active`,
    },
    {
      title: "Total Users",
      value: tenants.reduce((sum, t) => sum + (t.user_count || 0), 0).toString(),
      delta: "Across all tenants",
    },
    {
      title: "Professional",
      value: tenants.filter(t => t.subscription_tier === "professional").length.toString(),
      delta: "Active subscriptions",
    },
    {
      title: "Enterprise",
      value: tenants.filter(t => t.subscription_tier === "enterprise").length.toString(),
      delta: "Premium tier",
    },
  ]

  return (
    <>
      <AppShell
        navigation={systemAdminNavigation}
        title="Tenant Management"
        description="Monitor and control multi-tenant settings and provisioning."
        breadcrumbs={[
          { label: "Dashboard", href: "/dashboard" },
          { label: "Tenant Management" },
        ]}
        activeHref="/tenants"
        actions={
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="outline" size="sm" onClick={fetchTenants}>
              <RefreshCw className="h-4 w-4" />
              Refresh
            </Button>
            <Button size="sm" onClick={() => setCreateModalOpen(true)}>
              <Plus className="h-4 w-4" />
              Create Tenant
            </Button>
          </div>
        }
      >
        {/* Statistics Cards */}
        <section className="grid gap-4 lg:grid-cols-4">
          {stats.map((stat) => (
            <StatCard
              key={stat.title}
              title={stat.title}
              value={stat.value}
              description={stat.delta}
              icon={<Building2 className="h-5 w-5" />}
              color="blue"
            />
          ))}
        </section>

        {/* Tenants Table */}
        <section className="mt-6 space-y-4 rounded-2xl border border-border bg-card p-6 shadow-card-soft">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <p className="text-lg font-semibold">Tenants Table</p>
              <p className="text-sm text-muted-foreground">
                Complete control over access, users, and settings.
              </p>
            </div>
            <div className="flex w-full flex-col gap-2 sm:flex-row lg:w-auto">
              <Input
                label=""
                placeholder="Search by name or subdomain"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                leftIcon={<Search className="h-4 w-4" />}
              />
              <Button onClick={() => setCreateModalOpen(true)}>
                <Plus className="h-4 w-4" />
                Create Tenant
              </Button>
            </div>
          </div>
          <DataTable
            columns={columns}
            data={filteredTenants}
            pagination={{
              page: 1,
              limit: filteredTenants.length,
              total: filteredTenants.length,
              onPageChange: () => {},
            }}
          />
        </section>
      </AppShell>

      {/* View Tenant Modal */}
      <Modal open={viewModalOpen} onOpenChange={setViewModalOpen}>
        <ModalContent className="max-w-3xl">
          <ModalHeader>
            <ModalTitle>{selectedTenant?.name}</ModalTitle>
            <ModalDescription>Detailed tenant information</ModalDescription>
          </ModalHeader>

          {selectedTenant && (
            <div className="space-y-6">
              {/* Tenant Info */}
              <div className="flex items-start gap-4">
                <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-primary-100">
                  <Building2 className="h-8 w-8 text-primary-600" />
                </div>
                <div className="flex-1">
                  <h3 className="text-xl font-semibold">{selectedTenant.name}</h3>
                  <p className="text-sm text-muted-foreground">
                    {selectedTenant.subdomain}.yourdomain.com
                  </p>
                  <div className="mt-2 flex items-center gap-2">
                    <Badge
                      variant={selectedTenant.status === "active" ? "success" : "warning"}
                    >
                      {selectedTenant.status}
                    </Badge>
                    <Badge variant="outline">
                      {selectedTenant.subscription_tier}
                    </Badge>
                  </div>
                </div>
              </div>

              {/* Statistics */}
              <div className="grid gap-4 md:grid-cols-4">
                <div className="rounded-xl border border-border p-4">
                  <div className="flex items-center gap-2">
                    <Users className="h-4 w-4 text-muted-foreground" />
                    <p className="text-sm text-muted-foreground">Users</p>
                  </div>
                  <p className="mt-1 text-2xl font-semibold">
                    {selectedTenant.user_count || 0}
                  </p>
                </div>
                <div className="rounded-xl border border-border p-4">
                  <div className="flex items-center gap-2">
                    <Server className="h-4 w-4 text-muted-foreground" />
                    <p className="text-sm text-muted-foreground">Schema</p>
                  </div>
                  <p className="mt-1 text-xs font-mono">
                    {selectedTenant.schema_name}
                  </p>
                </div>
                <div className="rounded-xl border border-border p-4">
                  <div className="flex items-center gap-2">
                    <Database className="h-4 w-4 text-muted-foreground" />
                    <p className="text-sm text-muted-foreground">Tier</p>
                  </div>
                  <p className="mt-1 text-sm font-semibold">
                    {selectedTenant.subscription_tier}
                  </p>
                </div>
                <div className="rounded-xl border border-border p-4">
                  <div className="flex items-center gap-2">
                    <Activity className="h-4 w-4 text-muted-foreground" />
                    <p className="text-sm text-muted-foreground">Status</p>
                  </div>
                  <p className="mt-1 text-sm font-semibold">
                    {selectedTenant.status}
                  </p>
                </div>
              </div>

              {/* Details */}
              <div className="grid gap-4 border-t border-border pt-4 md:grid-cols-2">
                <div>
                  <p className="text-sm text-muted-foreground">Created Date</p>
                  <p className="font-semibold">
                    {new Date(selectedTenant.created_at).toLocaleString()}
                  </p>
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Schema Name</p>
                  <p className="font-mono text-sm">{selectedTenant.schema_name}</p>
                </div>
                {selectedTenant.settings?.company_size && (
                  <div>
                    <p className="text-sm text-muted-foreground">Company Size</p>
                    <p className="font-semibold">{selectedTenant.settings.company_size}</p>
                  </div>
                )}
                {selectedTenant.settings?.industry && (
                  <div>
                    <p className="text-sm text-muted-foreground">Industry</p>
                    <p className="font-semibold">{selectedTenant.settings.industry}</p>
                  </div>
                )}
              </div>
            </div>
          )}

          <ModalFooter>
            <Button variant="outline" onClick={() => setViewModalOpen(false)}>
              Close
            </Button>
            <Button
              onClick={() => {
                setViewModalOpen(false)
                if (selectedTenant) handleEdit(selectedTenant)
              }}
            >
              <Pencil className="h-4 w-4" />
              Edit
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>

      {/* Create Tenant Modal */}
      <Modal open={createModalOpen} onOpenChange={setCreateModalOpen}>
        <ModalContent className="max-w-2xl">
          <ModalHeader>
            <ModalTitle>Create New Tenant</ModalTitle>
            <ModalDescription>
              Provision a new tenant with complete setup
            </ModalDescription>
          </ModalHeader>

          <div className="space-y-4">
            <div className="grid gap-4 md:grid-cols-2">
              <Input
                label="Tenant Name"
                placeholder="Acme Corporation"
                value={createFormData.name}
                onChange={(e) =>
                  setCreateFormData({ ...createFormData, name: e.target.value })
                }
              />
              <Input
                label="Subdomain"
                placeholder="acme"
                value={createFormData.subdomain}
                onChange={(e) =>
                  setCreateFormData({
                    ...createFormData,
                    subdomain: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''),
                  })
                }
              />
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <Input
                label="Owner Email"
                type="email"
                placeholder="admin@acme.com"
                value={createFormData.owner_email}
                onChange={(e) =>
                  setCreateFormData({ ...createFormData, owner_email: e.target.value })
                }
              />
              <Input
                label="Owner Name"
                placeholder="John Doe"
                value={createFormData.owner_name}
                onChange={(e) =>
                  setCreateFormData({ ...createFormData, owner_name: e.target.value })
                }
              />
            </div>

            <div className="grid gap-4 md:grid-cols-3">
              <SelectField
                label="Subscription Tier"
                value={createFormData.subscription_tier}
                onValueChange={(value) =>
                  setCreateFormData({ ...createFormData, subscription_tier: value })
                }
              >
                <SelectItem value="professional">Professional</SelectItem>
                <SelectItem value="enterprise">Enterprise</SelectItem>
              </SelectField>

              <Input
                label="Company Size (optional)"
                placeholder="50-200"
                value={createFormData.company_size}
                onChange={(e) =>
                  setCreateFormData({ ...createFormData, company_size: e.target.value })
                }
              />

              <Input
                label="Industry (optional)"
                placeholder="Technology"
                value={createFormData.industry}
                onChange={(e) =>
                  setCreateFormData({ ...createFormData, industry: e.target.value })
                }
              />
            </div>
          </div>

          <ModalFooter>
            <Button
              variant="outline"
              onClick={() => {
                setCreateModalOpen(false)
                setCreateFormData({
                  name: "",
                  subdomain: "",
                  owner_email: "",
                  owner_name: "",
                  subscription_tier: "professional",
                  company_size: "",
                  industry: "",
                })
              }}
            >
              <X className="h-4 w-4" />
              Cancel
            </Button>
            <Button onClick={handleCreate}>
              <Save className="h-4 w-4" />
              Create Tenant
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>

      {/* Edit Tenant Modal */}
      <Modal open={editModalOpen} onOpenChange={setEditModalOpen}>
        <ModalContent className="max-w-2xl">
          <ModalHeader>
            <ModalTitle>Edit {selectedTenant?.name}</ModalTitle>
            <ModalDescription>Update tenant information and settings</ModalDescription>
          </ModalHeader>

          <div className="space-y-4">
            <div className="grid gap-4 md:grid-cols-2">
              <Input
                label="Tenant Name"
                value={editFormData.name}
                onChange={(e) =>
                  setEditFormData({ ...editFormData, name: e.target.value })
                }
              />
              <Input
                label="Subdomain"
                value={editFormData.subdomain}
                onChange={(e) =>
                  setEditFormData({ ...editFormData, subdomain: e.target.value })
                }
                disabled
              />
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <SelectField
                label="Status"
                value={editFormData.status}
                onValueChange={(value) =>
                  setEditFormData({ ...editFormData, status: value })
                }
              >
                <SelectItem value="active">Active</SelectItem>
                <SelectItem value="suspended">Suspended</SelectItem>
                <SelectItem value="inactive">Inactive</SelectItem>
              </SelectField>

              <SelectField
                label="Subscription Tier"
                value={editFormData.subscription_tier}
                onValueChange={(value) =>
                  setEditFormData({ ...editFormData, subscription_tier: value })
                }
              >
                <SelectItem value="professional">Professional</SelectItem>
                <SelectItem value="enterprise">Enterprise</SelectItem>
              </SelectField>
            </div>

            {selectedTenant && (
              <div className="rounded-xl border border-border bg-muted/30 p-4">
                <p className="text-sm font-medium">Database Information</p>
                <div className="mt-2 space-y-1">
                  <p className="text-xs text-muted-foreground">
                    Schema: <span className="font-mono">{selectedTenant.schema_name}</span>
                  </p>
                  <p className="text-xs text-muted-foreground">
                    ID: <span className="font-mono">{selectedTenant.id}</span>
                  </p>
                </div>
              </div>
            )}
          </div>

          <ModalFooter>
            <Button variant="outline" onClick={() => setEditModalOpen(false)}>
              <X className="h-4 w-4" />
              Cancel
            </Button>
            <Button onClick={handleSaveEdit}>
              <Save className="h-4 w-4" />
              Save Changes
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>
    </>
  )
}
