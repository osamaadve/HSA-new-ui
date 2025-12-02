"use client"

import { useState, useEffect } from "react"
import {
  LayoutTemplate,
  Plus,
  RefreshCw,
  Search,
  Building2,
  HeartPulse,
  Bed,
  Code2,
  MoreHorizontal,
  Pencil,
  Trash2,
  Eye,
  Check,
  GraduationCap,
  ShoppingCart,
  Landmark,
  Factory,
  Home,
} from "lucide-react"

import { AppShell } from "@/components/layout/app-shell"
import { StatCard } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { toast } from "@/components/ui/use-toast"
import { systemAdminNavigation } from "@/lib/navigation"
import { Template, TEMPLATE_INDUSTRIES } from "@/lib/types/template"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Badge } from "@/components/ui/badge"
import { cn } from "@/lib/utils"
import { CreateTemplateModal, EditTemplateModal } from "@/components/templates"

// Icon mapping for templates
const iconMap: Record<string, React.ReactNode> = {
  'building-2': <Building2 className="h-6 w-6" />,
  'heart-pulse': <HeartPulse className="h-6 w-6" />,
  'bed': <Bed className="h-6 w-6" />,
  'code-2': <Code2 className="h-6 w-6" />,
  'graduation-cap': <GraduationCap className="h-6 w-6" />,
  'shopping-cart': <ShoppingCart className="h-6 w-6" />,
  'landmark': <Landmark className="h-6 w-6" />,
  'factory': <Factory className="h-6 w-6" />,
  'home': <Home className="h-6 w-6" />,
}

// Industry color mapping
const industryColors: Record<string, string> = {
  general: 'bg-slate-100 text-slate-700',
  healthcare: 'bg-red-50 text-red-700',
  hospitality: 'bg-amber-50 text-amber-700',
  technology: 'bg-blue-50 text-blue-700',
  education: 'bg-indigo-50 text-indigo-700',
  retail: 'bg-pink-50 text-pink-700',
  finance: 'bg-emerald-50 text-emerald-700',
  manufacturing: 'bg-orange-50 text-orange-700',
  realestate: 'bg-cyan-50 text-cyan-700',
}

export default function TemplatesPage() {
  const [query, setQuery] = useState("")
  const [templates, setTemplates] = useState<Template[]>([])
  const [loading, setLoading] = useState(true)
  const [createModalOpen, setCreateModalOpen] = useState(false)
  const [editModalOpen, setEditModalOpen] = useState(false)
  const [selectedTemplate, setSelectedTemplate] = useState<Template | null>(null)

  useEffect(() => {
    fetchTemplates()
  }, [])

  const fetchTemplates = async () => {
    try {
      setLoading(true)
      const response = await fetch('/api/admin/templates')
      if (!response.ok) throw new Error('Failed to fetch templates')
      const data = await response.json()
      setTemplates(data.templates || [])
    } catch (error) {
      console.error('Error fetching templates:', error)
      toast({
        title: "Error",
        description: "Failed to load templates",
        variant: "destructive",
      })
    } finally {
      setLoading(false)
    }
  }

  const handleSetDefault = async (templateId: string) => {
    try {
      const response = await fetch(`/api/admin/templates/${templateId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ is_default: true }),
      })
      
      if (!response.ok) throw new Error('Failed to update template')
      
      toast({
        title: "Success",
        description: "Default template updated",
        variant: "success",
      })
      
      fetchTemplates()
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to update template",
        variant: "destructive",
      })
    }
  }

  const handleDelete = async (templateId: string) => {
    if (!confirm('Are you sure you want to deactivate this template?')) return
    
    try {
      const response = await fetch(`/api/admin/templates/${templateId}`, {
        method: 'DELETE',
      })
      
      if (!response.ok) {
        const data = await response.json()
        throw new Error(data.error || 'Failed to delete template')
      }
      
      toast({
        title: "Success",
        description: "Template deactivated",
        variant: "success",
      })
      
      fetchTemplates()
    } catch (error: any) {
      toast({
        title: "Error",
        description: error.message || "Failed to delete template",
        variant: "destructive",
      })
    }
  }

  const filteredTemplates = templates.filter(t => 
    t.name.toLowerCase().includes(query.toLowerCase()) ||
    t.industry.toLowerCase().includes(query.toLowerCase())
  )

  const stats = [
    {
      title: "Total Templates",
      value: templates.length.toString(),
      delta: `${templates.filter(t => t.is_active).length} active`,
    },
    {
      title: "Industries",
      value: Array.from(new Set(templates.map(t => t.industry))).length.toString(),
      delta: "Unique categories",
    },
    {
      title: "Tenants Using",
      value: templates.reduce((sum, t) => sum + (t.tenant_count || 0), 0).toString(),
      delta: "Total deployments",
    },
    {
      title: "Default",
      value: templates.find(t => t.is_default)?.name || "None",
      delta: "Primary template",
    },
  ]

  return (
    <AppShell
      navigation={systemAdminNavigation}
      title="Template Management"
      description="Manage industry-specific templates for tenant provisioning."
      breadcrumbs={[
        { label: "Dashboard", href: "/dashboard" },
        { label: "Templates" },
      ]}
      activeHref="/templates"
      actions={
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="outline" size="sm" onClick={fetchTemplates}>
            <RefreshCw className="h-4 w-4" />
            Refresh
          </Button>
          <Button size="sm" onClick={() => setCreateModalOpen(true)}>
            <Plus className="h-4 w-4" />
            Create Template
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
            icon={<LayoutTemplate className="h-5 w-5" />}
            color="blue"
          />
        ))}
      </section>

      {/* Templates Grid */}
      <section className="mt-6 space-y-4 rounded-2xl border border-border bg-card p-6 shadow-card-soft">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <p className="text-lg font-semibold">Templates</p>
            <p className="text-sm text-muted-foreground">
              Industry-specific configurations for new tenants.
            </p>
          </div>
          <Input
            label=""
            placeholder="Search templates..."
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            leftIcon={<Search className="h-4 w-4" />}
            className="w-full lg:w-[250px]"
          />
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-8">
            <div className="h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {filteredTemplates.map((template) => {
              const colorClass = industryColors[template.industry] || industryColors.general
              
              return (
                <div
                  key={template.id}
                  className={cn(
                    "relative rounded-xl border-2 p-5 transition-all hover:shadow-md",
                    template.is_default 
                      ? "border-primary bg-primary/5" 
                      : "border-border"
                  )}
                >
                  {/* Header */}
                  <div className="flex items-start justify-between">
                    <div className="flex items-center gap-3">
                      <div className={cn("flex h-12 w-12 items-center justify-center rounded-xl", colorClass)}>
                        {iconMap[template.icon] || <Building2 className="h-6 w-6" />}
                      </div>
                      <div>
                        <h3 className="font-semibold">{template.name}</h3>
                        <Badge variant="outline" className={cn("text-xs capitalize", colorClass)}>
                          {template.industry}
                        </Badge>
                      </div>
                    </div>
                    
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="sm" className="h-8 w-8 p-0">
                          <MoreHorizontal className="h-4 w-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem
                          onClick={() => {
                            setSelectedTemplate(template)
                            setEditModalOpen(true)
                          }}
                        >
                          <Pencil className="mr-2 h-4 w-4" />
                          Edit
                        </DropdownMenuItem>
                        {!template.is_default && (
                          <DropdownMenuItem onClick={() => handleSetDefault(template.id)}>
                            <Check className="mr-2 h-4 w-4" />
                            Set as Default
                          </DropdownMenuItem>
                        )}
                        {!template.is_default && (
                          <DropdownMenuItem 
                            className="text-destructive"
                            onClick={() => handleDelete(template.id)}
                          >
                            <Trash2 className="mr-2 h-4 w-4" />
                            Deactivate
                          </DropdownMenuItem>
                        )}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                  
                  {/* Description */}
                  <p className="mt-3 line-clamp-2 text-sm text-muted-foreground">
                    {template.description || "No description available."}
                  </p>
                  
                  {/* Footer */}
                  <div className="mt-4 flex items-center justify-between">
                    <div className="flex items-center gap-4 text-xs text-muted-foreground">
                      <span>Schema: <code className="rounded bg-muted px-1">{template.schema_name}</code></span>
                    </div>
                    <div className="flex items-center gap-2">
                      {template.is_default && (
                        <Badge className="bg-primary text-primary-foreground">
                          Default
                        </Badge>
                      )}
                      <span className="text-xs text-muted-foreground">
                        {template.tenant_count || 0} tenants
                      </span>
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        )}

        {!loading && filteredTemplates.length === 0 && (
          <div className="flex flex-col items-center justify-center py-12 text-center">
            <LayoutTemplate className="h-12 w-12 text-muted-foreground/50" />
            <p className="mt-4 text-lg font-medium">No templates found</p>
            <p className="text-sm text-muted-foreground">
              {query ? "Try a different search term." : "Templates will appear here once created."}
            </p>
          </div>
        )}
      </section>

      {/* Create Template Modal */}
      <CreateTemplateModal
        open={createModalOpen}
        onOpenChange={setCreateModalOpen}
        onSuccess={fetchTemplates}
        templates={templates}
      />

      {/* Edit Template Modal */}
      <EditTemplateModal
        open={editModalOpen}
        onOpenChange={setEditModalOpen}
        onSuccess={fetchTemplates}
        template={selectedTemplate}
      />
    </AppShell>
  )
}
