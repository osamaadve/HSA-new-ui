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
  Check,
  GraduationCap,
  ShoppingCart,
  Landmark,
  Factory,
  Home,
} from "lucide-react"

import { StatCard } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { toast } from "@/components/ui/use-toast"
import { Template } from "@/lib/types/template"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Badge } from "@/components/ui/badge"
import { cn } from "@/lib/utils"
import { CreateTemplateModal, EditTemplateModal } from "@/components/templates"
import { AdminProtectedPage } from "@/components/auth/admin-protected-page"
import { AdminPermissionButton } from "@/components/auth/admin-permission-button"
import { useAdminPermissions } from "@/lib/hooks/use-admin-permissions"
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { Lock } from "lucide-react"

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
  general: 'bg-muted text-foreground',
  healthcare: 'bg-destructive/10 text-destructive',
  hospitality: 'bg-warning/10 text-warning',
  technology: 'bg-primary/10 text-primary',
  education: 'bg-primary/10 text-primary',
  retail: 'bg-primary/10 text-primary',
  finance: 'bg-success/10 text-success',
  manufacturing: 'bg-warning/10 text-warning',
  realestate: 'bg-primary/10 text-primary',
}

/**
 * Templates Page
 * 
 * PERFORMANCE: AppShell is now provided by the layout,
 * so this page only renders its content.
 */
export default function TemplatesPage() {
  const [query, setQuery] = useState("")
  const [templates, setTemplates] = useState<Template[]>([])
  const [loading, setLoading] = useState(true)
  const [createModalOpen, setCreateModalOpen] = useState(false)
  const [editModalOpen, setEditModalOpen] = useState(false)
  const [selectedTemplate, setSelectedTemplate] = useState<Template | null>(null)
  const { hasPermission } = useAdminPermissions()

  const canEdit = hasPermission('templates.edit')
  const canDelete = hasPermission('templates.delete')
  const canSetDefault = hasPermission('templates.set_default')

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
        title: "خطأ",
        description: "فشل في تحميل القوالب",
        variant: "destructive",
      })
    } finally {
      setLoading(false)
    }
  }

  const handleSetDefault = async (templateId: string) => {
    try {
      const response = await fetch(`/api/admin/templates/${templateId}/set-default`, {
        method: 'POST',
      })

      if (!response.ok) {
        const data = await response.json()
        throw new Error(data.error || 'Failed to set default template')
      }

      toast({
        title: "تم بنجاح",
        description: "تم تحديث القالب الافتراضي",
        variant: "success",
      })

      fetchTemplates()
    } catch (error: unknown) {
      toast({
        title: "خطأ",
        description: error instanceof Error ? error.message : "فشل في تحديث القالب",
        variant: "destructive",
      })
    }
  }

  const handleDelete = async (templateId: string) => {
    if (!confirm('هل أنت متأكد من إلغاء تفعيل هذا القالب؟')) return

    try {
      const response = await fetch(`/api/admin/templates/${templateId}`, {
        method: 'DELETE',
      })

      if (!response.ok) {
        const data = await response.json()
        throw new Error(data.error || 'Failed to delete template')
      }

      toast({
        title: "تم بنجاح",
        description: "تم إلغاء تفعيل القالب",
        variant: "success",
      })

      fetchTemplates()
    } catch (error: unknown) {
      toast({
        title: "خطأ",
        description: error instanceof Error ? error.message : "فشل في حذف القالب",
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
      title: "إجمالي القوالب",
      value: templates.length.toString(),
      delta: `${templates.filter(t => t.is_active).length} نشط`,
    },
    {
      title: "الصناعات",
      value: Array.from(new Set(templates.map(t => t.industry))).length.toString(),
      delta: "الفئات الفريدة",
    },
    {
      title: "المستأجرون المستخدمون",
      value: templates.reduce((sum, t) => sum + (t.tenant_count || 0), 0).toString(),
      delta: "إجمالي النشر",
    },
    {
      title: "الافتراضي",
      value: templates.find(t => t.is_default)?.name || "لا يوجد",
      delta: "القالب الرئيسي",
    },
  ]

  return (
    <AdminProtectedPage permission="templates.view">
      <div className="space-y-6">
        {/* Action buttons */}
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="outline" size="sm" onClick={fetchTemplates}>
            <RefreshCw className="h-4 w-4" />
            تحديث
          </Button>
          <AdminPermissionButton 
            permission="templates.create"
            hideWhenDenied
            size="sm" 
            onClick={() => setCreateModalOpen(true)}
          >
            <Plus className="h-4 w-4" />
            إنشاء قالب
          </AdminPermissionButton>
        </div>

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
        <section className="space-y-4 rounded-2xl border border-border bg-card p-6 shadow-card-soft">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <p className="text-lg font-semibold">القوالب</p>
              <p className="text-sm text-muted-foreground">
                إعدادات خاصة بالصناعة للمستأجرين الجدد.
              </p>
            </div>
            <Input
              label=""
              placeholder="البحث في القوالب..."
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
                      "relative rounded-xl border-2 p-5 transition-all hover:shadow-card-soft",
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
                          {/* Edit - wrapped with edit permission */}
                          {canEdit ? (
                            <DropdownMenuItem
                              onClick={() => {
                                setSelectedTemplate(template)
                                setEditModalOpen(true)
                              }}
                            >
                              <Pencil className="mr-2 h-4 w-4" />
                              تعديل
                            </DropdownMenuItem>
                          ) : (
                            <TooltipProvider>
                              <Tooltip>
                                <TooltipTrigger asChild>
                                  <div>
                                    <DropdownMenuItem disabled className="opacity-50">
                                      <Lock className="mr-2 h-3 w-3" />
                                      <Pencil className="mr-2 h-4 w-4" />
                                      تعديل
                                    </DropdownMenuItem>
                                  </div>
                                </TooltipTrigger>
                                <TooltipContent>
                                  <span>لا تملك صلاحية الوصول لهذه الميزة</span>
                                </TooltipContent>
                              </Tooltip>
                            </TooltipProvider>
                          )}
                          
                          {/* Set Default - wrapped with set_default permission */}
                          {!template.is_default && (
                            canSetDefault ? (
                              <DropdownMenuItem onClick={() => handleSetDefault(template.id)}>
                                <Check className="mr-2 h-4 w-4" />
                                تعيين كافتراضي
                              </DropdownMenuItem>
                            ) : (
                              <TooltipProvider>
                                <Tooltip>
                                  <TooltipTrigger asChild>
                                    <div>
                                      <DropdownMenuItem disabled className="opacity-50">
                                        <Lock className="mr-2 h-3 w-3" />
                                        <Check className="mr-2 h-4 w-4" />
                                        تعيين كافتراضي
                                      </DropdownMenuItem>
                                    </div>
                                  </TooltipTrigger>
                                  <TooltipContent>
                                    <span>لا تملك صلاحية الوصول لهذه الميزة</span>
                                  </TooltipContent>
                                </Tooltip>
                              </TooltipProvider>
                            )
                          )}
                          
                          {/* Delete - wrapped with delete permission */}
                          {!template.is_default && (
                            canDelete ? (
                              <DropdownMenuItem
                                className="text-destructive"
                                onClick={() => handleDelete(template.id)}
                              >
                                <Trash2 className="mr-2 h-4 w-4" />
                                إلغاء التفعيل
                              </DropdownMenuItem>
                            ) : (
                              <TooltipProvider>
                                <Tooltip>
                                  <TooltipTrigger asChild>
                                    <div>
                                      <DropdownMenuItem disabled className="opacity-50 text-destructive/50">
                                        <Lock className="mr-2 h-3 w-3" />
                                        <Trash2 className="mr-2 h-4 w-4" />
                                        إلغاء التفعيل
                                      </DropdownMenuItem>
                                    </div>
                                  </TooltipTrigger>
                                  <TooltipContent>
                                    <span>لا تملك صلاحية الوصول لهذه الميزة</span>
                                  </TooltipContent>
                                </Tooltip>
                              </TooltipProvider>
                            )
                          )}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>

                    {/* Description */}
                    <p className="mt-3 line-clamp-2 text-sm text-muted-foreground">
                      {template.description || "لا يوجد وصف متاح."}
                    </p>

                    {/* Footer */}
                    <div className="mt-4 flex items-center justify-between">
                      <div className="flex items-center gap-4 text-xs text-muted-foreground">
                        <span>Schema: <code className="rounded bg-muted px-1">{template.schema_name}</code></span>
                      </div>
                      <div className="flex items-center gap-2">
                        {template.is_default && (
                          <Badge className="bg-primary text-primary-foreground">
                            افتراضي
                          </Badge>
                        )}
                        <span className="text-xs text-muted-foreground">
                          {template.tenant_count || 0} مستأجر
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
              <p className="mt-4 text-lg font-medium">لا توجد قوالب</p>
              <p className="text-sm text-muted-foreground">
                {query ? "جرب مصطلح بحث مختلف." : "ستظهر القوالب هنا عند إنشائها."}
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
      </div>
    </AdminProtectedPage>
  )
}
