"use client"

import { useState, useEffect } from "react"
import { Loader2, Users, Flag, FolderTree, Building2, HeartPulse, Bed, Code2, GraduationCap, ShoppingCart, Landmark, Factory, Home } from "lucide-react"
import { cn } from "@/lib/utils"
import { TemplatePreview as TemplatePreviewType } from "@/lib/types/template"

interface TemplatePreviewProps {
  templateId: string
  className?: string
}

// Icon mapping for templates
const iconMap: Record<string, React.ReactNode> = {
  'building-2': <Building2 className="h-5 w-5" />,
  'heart-pulse': <HeartPulse className="h-5 w-5" />,
  'bed': <Bed className="h-5 w-5" />,
  'code-2': <Code2 className="h-5 w-5" />,
  'graduation-cap': <GraduationCap className="h-5 w-5" />,
  'shopping-cart': <ShoppingCart className="h-5 w-5" />,
  'landmark': <Landmark className="h-5 w-5" />,
  'factory': <Factory className="h-5 w-5" />,
  'home': <Home className="h-5 w-5" />,
}

// Industry color mapping
const industryColors: Record<string, string> = {
  general: 'bg-muted text-muted-foreground',
  healthcare: 'bg-destructive/10 text-destructive',
  hospitality: 'bg-primary/10 text-primary',
  technology: 'bg-primary/20 text-primary',
  education: 'bg-primary/10 text-primary',
  retail: 'bg-primary/10 text-primary',
  finance: 'bg-success/10 text-success',
  manufacturing: 'bg-muted text-muted-foreground',
  realestate: 'bg-primary/10 text-primary',
}

export function TemplatePreview({ templateId, className }: TemplatePreviewProps) {
  const [preview, setPreview] = useState<TemplatePreviewType | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const fetchPreview = async () => {
      try {
        setLoading(true)
        setError(null)
        const response = await fetch(`/api/admin/templates/${templateId}/preview`)
        if (!response.ok) throw new Error('Failed to fetch preview')
        const data = await response.json()
        if (!data.success) throw new Error(data.error || 'Preview not available')
        setPreview(data)
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : 'Failed to load preview')
      } finally {
        setLoading(false)
      }
    }

    fetchPreview()
  }, [templateId])

  if (loading) {
    return (
      <div className={cn("flex items-center justify-center py-8", className)}>
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    )
  }

  if (error || !preview) {
    return (
      <div className={cn("rounded-lg border border-destructive/50 bg-destructive/10 p-4 text-center", className)}>
        <p className="text-sm text-destructive">{error || 'Preview not available'}</p>
      </div>
    )
  }

  const colorClass = industryColors[preview.template.industry] || industryColors.general

  return (
    <div className={cn("space-y-4", className)}>
      {/* Header */}
      <div className="flex items-center gap-3">
        <div className={cn("flex h-10 w-10 items-center justify-center rounded-lg", colorClass)}>
          {iconMap[preview.template.icon] || <Building2 className="h-5 w-5" />}
        </div>
        <div>
          <h3 className="font-semibold">{preview.template.name}</h3>
          <p className="text-sm capitalize text-muted-foreground">{preview.template.industry}</p>
        </div>
      </div>

      {/* Teams */}
      <div className="space-y-2">
        <div className="flex items-center gap-2 text-sm font-medium">
          <Users className="h-4 w-4 text-muted-foreground" />
          <span>Teams ({preview.preview.teams.length})</span>
        </div>
        <div className="grid gap-2 sm:grid-cols-2">
          {preview.preview.teams.map((team) => (
            <div
              key={team.id}
              className="rounded-lg border border-border bg-muted/30 p-2"
            >
              <p className="text-sm font-medium">{team.name}</p>
              {team.description && (
                <p className="line-clamp-1 text-xs text-muted-foreground">{team.description}</p>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Priorities */}
      <div className="space-y-2">
        <div className="flex items-center gap-2 text-sm font-medium">
          <Flag className="h-4 w-4 text-muted-foreground" />
          <span>Priorities ({preview.preview.priorities.length})</span>
        </div>
        <div className="flex flex-wrap gap-2">
          {preview.preview.priorities.map((priority) => (
            <div
              key={priority.id}
              className="flex items-center gap-2 rounded-full border px-3 py-1"
            >
              <div
                className="h-3 w-3 rounded-full"
                style={{ backgroundColor: priority.color || '#6b7280' }}
              />
              <span className="text-sm">{priority.name}</span>
              <span className="text-xs text-muted-foreground">
                {priority.response_time_hours}h / {priority.resolution_time_hours || 24}h
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Categories */}
      <div className="space-y-2">
        <div className="flex items-center gap-2 text-sm font-medium">
          <FolderTree className="h-4 w-4 text-muted-foreground" />
          <span>Categories ({preview.preview.categories.length})</span>
        </div>
        <div className="flex flex-wrap gap-2">
          {preview.preview.categories.map((category) => (
            <span
              key={category.id}
              className="rounded-md bg-muted px-2 py-1 text-xs"
              title={category.description || undefined}
            >
              {category.name}
            </span>
          ))}
        </div>
      </div>
    </div>
  )
}
