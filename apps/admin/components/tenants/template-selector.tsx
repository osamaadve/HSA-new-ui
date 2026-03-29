"use client"

import { useState, useEffect } from "react"
import { Check, Building2, HeartPulse, Bed, Code2, Loader2, GraduationCap, ShoppingCart, Landmark, Factory, Home } from "lucide-react"
import { cn } from "@/lib/utils"
import { Template } from "@/lib/types/template"

interface TemplateSelectorProps {
  value: string | undefined
  onChange: (templateId: string | undefined) => void
  className?: string
}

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
  general: 'bg-slate-100 text-slate-700 border-slate-200',
  healthcare: 'bg-destructive/10 text-destructive border-destructive/30',
  hospitality: 'bg-warning/10 text-warning border-warning/30',
  technology: 'bg-primary/10 text-primary border-primary/30',
  education: 'bg-primary/10 text-primary border-primary/30',
  retail: 'bg-primary/10 text-primary border-primary/30',
  finance: 'bg-success/10 text-success border-success/30',
  manufacturing: 'bg-warning/10 text-warning border-warning/30',
  realestate: 'bg-primary/10 text-primary border-primary/30',
}

// Industry names mapping
const industryNames: Record<string, string> = {
  general: 'عام',
  healthcare: 'الرعاية الصحية',
  hospitality: 'الضيافة',
  technology: 'التكنولوجيا',
  education: 'التعليم',
  retail: 'تارة التجزئة',
  finance: 'المالية',
  manufacturing: 'التصنيع',
  realestate: 'العقارات',
}

export function TemplateSelector({ value, onChange, className }: TemplateSelectorProps) {
  const [templates, setTemplates] = useState<Template[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    fetchTemplates()
  }, [])

  const fetchTemplates = async () => {
    try {
      setLoading(true)
      setError(null)
      const response = await fetch('/api/admin/templates')
      if (!response.ok) throw new Error('Failed to fetch templates')
      const data = await response.json()
      
      // TEMPORARY: Filter to only show the main/default template until other templates are updated
      const allTemplates = data.templates || []
      const mainTemplateOnly = allTemplates.filter((t: Template) => t.is_default)
      setTemplates(mainTemplateOnly)

      // Auto-select default template if no value set
      if (!value && mainTemplateOnly.length > 0) {
        const defaultTemplate = mainTemplateOnly[0]
        if (defaultTemplate) {
          onChange(defaultTemplate.id)
        }
      }
    } catch (err) {
      console.error('Error fetching templates:', err)
      setError('Failed to load templates')
    } finally {
      setLoading(false)
    }
  }

  if (loading) {
    return (
      <div className={cn("flex items-center justify-center py-8", className)}>
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        <span className="ml-2 text-sm text-muted-foreground">جاري تحميل القوالب...</span>
      </div>
    )
  }

  if (error) {
    return (
      <div className={cn("rounded-lg border border-destructive/50 bg-destructive/10 p-4 text-center", className)}>
        <p className="text-sm text-destructive">{error}</p>
        <button
          onClick={fetchTemplates}
          className="mt-2 text-xs text-destructive underline hover:no-underline"
        >
          حاول مرة أخرى
        </button>
      </div>
    )
  }

  if (templates.length === 0) {
    return (
      <div className={cn("rounded-lg border border-dashed p-4 text-center", className)}>
        <p className="text-sm text-muted-foreground">لا توجد قوالب متاحة</p>
      </div>
    )
  }

  return (
    <div className={cn("space-y-2", className)}>
      <label className="text-sm font-medium">اختر القالب</label>
      <div className="max-h-[280px] overflow-y-auto rounded-lg border border-border/50 p-2">
        <div className="grid gap-2 sm:grid-cols-2">
          {templates.map((template) => {
            const isSelected = value === template.id
            const colorClass = industryColors[template.industry] || industryColors.general

            return (
              <button
                key={template.id}
                type="button"
                onClick={() => onChange(template.id)}
                className={cn(
                  "relative flex items-center gap-3 rounded-lg border-2 p-3 text-left transition-all hover:shadow-sm",
                  isSelected
                    ? "border-primary bg-primary/5"
                    : "border-border/50 hover:border-primary/50"
                )}
              >
                {/* Selection indicator */}
                {isSelected && (
                  <div className="absolute right-2 top-2 flex h-4 w-4 items-center justify-center rounded-full bg-primary text-primary-foreground">
                    <Check className="h-2.5 w-2.5" />
                  </div>
                )}

                {/* Icon */}
                <div className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-lg", colorClass)}>
                  {iconMap[template.icon] || <Building2 className="h-5 w-5" />}
                </div>

                {/* Content */}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <h4 className="text-sm font-medium truncate">{template.name}</h4>
                    {template.is_default && (
                      <span className="shrink-0 rounded bg-primary/10 px-1.5 py-0.5 text-[10px] font-medium text-primary">
                        افتراضي
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground capitalize">{industryNames[template.industry] || template.industry}</p>
                </div>
              </button>
            )
          })}
        </div>
      </div>
    </div>
  )
}
