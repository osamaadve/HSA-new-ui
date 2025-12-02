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
  healthcare: 'bg-red-50 text-red-700 border-red-200',
  hospitality: 'bg-amber-50 text-amber-700 border-amber-200',
  technology: 'bg-blue-50 text-blue-700 border-blue-200',
  education: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  retail: 'bg-pink-50 text-pink-700 border-pink-200',
  finance: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  manufacturing: 'bg-orange-50 text-orange-700 border-orange-200',
  realestate: 'bg-cyan-50 text-cyan-700 border-cyan-200',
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
      setTemplates(data.templates || [])
      
      // Auto-select default template if no value set
      if (!value && data.templates?.length > 0) {
        const defaultTemplate = data.templates.find((t: Template) => t.is_default)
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
        <span className="ml-2 text-sm text-muted-foreground">Loading templates...</span>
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
          Try again
        </button>
      </div>
    )
  }

  if (templates.length === 0) {
    return (
      <div className={cn("rounded-lg border border-dashed p-4 text-center", className)}>
        <p className="text-sm text-muted-foreground">No templates available</p>
      </div>
    )
  }

  return (
    <div className={cn("space-y-3", className)}>
      <label className="text-sm font-medium">Select Template</label>
      <div className="grid gap-3 sm:grid-cols-2">
        {templates.map((template) => {
          const isSelected = value === template.id
          const colorClass = industryColors[template.industry] || industryColors.general
          
          return (
            <button
              key={template.id}
              type="button"
              onClick={() => onChange(template.id)}
              className={cn(
                "relative flex flex-col items-start gap-2 rounded-xl border-2 p-4 text-left transition-all hover:shadow-md",
                isSelected 
                  ? "border-primary bg-primary/5 ring-2 ring-primary/20" 
                  : "border-border hover:border-primary/50"
              )}
            >
              {/* Selection indicator */}
              {isSelected && (
                <div className="absolute right-3 top-3 flex h-5 w-5 items-center justify-center rounded-full bg-primary text-primary-foreground">
                  <Check className="h-3 w-3" />
                </div>
              )}
              
              {/* Icon and title */}
              <div className="flex items-center gap-3">
                <div className={cn("flex h-10 w-10 items-center justify-center rounded-lg", colorClass)}>
                  {iconMap[template.icon] || <Building2 className="h-6 w-6" />}
                </div>
                <div>
                  <h4 className="font-medium">{template.name}</h4>
                  <span className={cn(
                    "inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium capitalize",
                    colorClass
                  )}>
                    {template.industry}
                  </span>
                </div>
              </div>
              
              {/* Description */}
              {template.description && (
                <p className="line-clamp-2 text-xs text-muted-foreground">
                  {template.description}
                </p>
              )}
              
              {/* Default badge */}
              {template.is_default && (
                <span className="inline-flex items-center rounded-full bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary">
                  Default
                </span>
              )}
            </button>
          )
        })}
      </div>
    </div>
  )
}
