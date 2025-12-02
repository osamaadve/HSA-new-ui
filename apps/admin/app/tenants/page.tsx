"use client"

import { useMemo, useState, useEffect } from "react"
import {
  Building2,
  Plus,
  RefreshCw,
  Search,
  X,
  Save,
} from "lucide-react"

import { AppShell } from "@/components/layout/app-shell"
import { StatCard } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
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
import { Tenant } from "@/lib/types/tenant"
import { TenantsTable } from "@/components/tenants/tenants-table"
import { TemplateSelector } from "@/components/tenants/template-selector"

export default function TenantsPage() {
  const [query, setQuery] = useState("")
  const [statusFilter, setStatusFilter] = useState("all")
  const [planFilter, setPlanFilter] = useState("all")
  const [createModalOpen, setCreateModalOpen] = useState(false)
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
    template_id: undefined as string | undefined,
  })

  // Fetch tenants on mount and when filters change
  useEffect(() => {
    const timer = setTimeout(() => {
      fetchTenants()
    }, 300) // Debounce search
    return () => clearTimeout(timer)
  }, [query, statusFilter, planFilter])

  const fetchTenants = async () => {
    try {
      setLoading(true)
      // Build query string
      const params = new URLSearchParams()
      params.append('_t', Date.now().toString())
      if (query) params.append('search', query)
      if (statusFilter && statusFilter !== 'all') params.append('status', statusFilter)
      if (planFilter && planFilter !== 'all') params.append('plan', planFilter)

      const response = await fetch(`/api/admin/tenants?${params.toString()}`)
      if (!response.ok) throw new Error("Failed to fetch tenants")
      const data = await response.json()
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

  // Client-side filtering is removed in favor of server-side filtering
  const filteredTenants = tenants

  const handleCreate = async () => {
    try {
      // Map subscription_tier to plan for the API
      const payload = {
        ...createFormData,
        plan: createFormData.subscription_tier
      }
      // @ts-ignore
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
        template_id: undefined,
      })

      // Refresh tenants list immediately
      await fetchTenants()
    } catch (error: any) {
      toast({
        title: "Error",
        description: error.message || "Failed to create tenant",
        variant: "destructive",
      })
    }
  }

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
              <div className="flex gap-2">
                <SelectField
                  label=""
                  value={statusFilter}
                  onValueChange={setStatusFilter}
                  placeholder="Status"
                  className="w-[130px]"
                >
                  <SelectItem value="all">All Status</SelectItem>
                  <SelectItem value="active">Active</SelectItem>
                  <SelectItem value="suspended">Suspended</SelectItem>
                  <SelectItem value="provisioning">Provisioning</SelectItem>
                </SelectField>

                <SelectField
                  label=""
                  value={planFilter}
                  onValueChange={setPlanFilter}
                  placeholder="Plan"
                  className="w-[130px]"
                >
                  <SelectItem value="all">All Plans</SelectItem>
                  <SelectItem value="professional">Professional</SelectItem>
                  <SelectItem value="enterprise">Enterprise</SelectItem>
                </SelectField>
              </div>

              <Input
                label=""
                placeholder="Search tenants..."
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                leftIcon={<Search className="h-4 w-4" />}
                className="w-full lg:w-[250px]"
              />
              <Button onClick={() => setCreateModalOpen(true)}>
                <Plus className="h-4 w-4" />
                Create Tenant
              </Button>
            </div>
          </div>

          {loading ? (
            <div className="flex items-center justify-center py-8">
              <div className="h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
            </div>
          ) : (
            <TenantsTable data={filteredTenants} onUpdate={fetchTenants} />
          )}
        </section>
      </AppShell>

      {/* Create Tenant Modal */}
      <Modal open={createModalOpen} onOpenChange={setCreateModalOpen}>
        <ModalContent className="max-w-2xl">
          <ModalHeader>
            <ModalTitle>Create New Tenant</ModalTitle>
            <ModalDescription>
              Provision a new tenant with complete setup
            </ModalDescription>
          </ModalHeader>

          <div className="max-h-[60vh] space-y-4 overflow-y-auto pr-2">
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
            
            {/* Template Selection */}
            <div className="rounded-xl border border-border bg-muted/30 p-4">
              <TemplateSelector
                value={createFormData.template_id}
                onChange={(templateId) =>
                  setCreateFormData({ ...createFormData, template_id: templateId })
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
                  template_id: undefined,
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
    </>
  )
}
