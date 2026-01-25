"use client"

import { useState, useEffect } from 'react'
import { MapPin, Users, User, Loader2, CheckCircle2, AlertCircle, Zap } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'

interface RoutingPreviewProps {
  tenantId?: string
  categoryId?: string | null
  districtId?: string | null
  serviceId?: string | null
  priorityId?: string | null
  className?: string
}

interface RoutingResult {
  suggested_team_id: string | null
  suggested_team_name: string | null
  suggested_agent_id: string | null
  suggested_agent_name: string | null
  routing_method: string
  routing_reason: string
  confidence: number
  details: {
    district_matched: boolean
    service_matched: boolean
    category_default_used: boolean
    available_agents_count: number
  }
}

const methodLabels: Record<string, { label: string; color: string; icon: React.ReactNode }> = {
  district_match: { 
    label: 'مطابقة المنطقة', 
    color: 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300',
    icon: <MapPin className="h-3 w-3" />
  },
  service_match: { 
    label: 'مطابقة الخدمة', 
    color: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300',
    icon: <Zap className="h-3 w-3" />
  },
  category_default: { 
    label: 'الفريق الافتراضي', 
    color: 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300',
    icon: <Users className="h-3 w-3" />
  },
  round_robin: { 
    label: 'توزيع متساوي', 
    color: 'bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-300',
    icon: <User className="h-3 w-3" />
  },
  manual: { 
    label: 'يدوي', 
    color: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
    icon: <User className="h-3 w-3" />
  },
}

export function RoutingPreview({
  tenantId,
  categoryId,
  districtId,
  serviceId,
  priorityId,
  className
}: RoutingPreviewProps) {
  const [loading, setLoading] = useState(false)
  const [result, setResult] = useState<RoutingResult | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    // Only fetch if we have category (minimum requirement)
    if (!categoryId) {
      setResult(null)
      return
    }

    const fetchPreview = async () => {
      setLoading(true)
      setError(null)

      try {
        const response = await fetch('/api/tickets/preview-routing', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            category_id: categoryId,
            district_id: districtId,
            service_catalog_id: serviceId,
            priority_id: priorityId
          })
        })

        if (!response.ok) {
          throw new Error('Failed to preview routing')
        }

        const data = await response.json()
        setResult(data.preview)
      } catch (err) {
        console.error('Routing preview error:', err)
        setError('فشل في معاينة التوجيه')
      } finally {
        setLoading(false)
      }
    }

    // Debounce the fetch
    const timeout = setTimeout(fetchPreview, 300)
    return () => clearTimeout(timeout)
  }, [categoryId, districtId, serviceId, priorityId])

  // Don't show anything if no category selected
  if (!categoryId) return null

  // Loading state
  if (loading) {
    return (
      <div className={cn("flex items-center gap-2 text-sm text-muted-foreground p-3 rounded-lg bg-muted/30 border", className)}>
        <Loader2 className="h-4 w-4 animate-spin" />
        <span>جاري معاينة التوجيه...</span>
      </div>
    )
  }

  // Error state
  if (error) {
    return (
      <div className={cn("flex items-center gap-2 text-sm text-amber-600 p-3 rounded-lg bg-amber-50 dark:bg-amber-900/20 border border-amber-200", className)}>
        <AlertCircle className="h-4 w-4" />
        <span>{error}</span>
      </div>
    )
  }

  // No result yet
  if (!result) return null

  const method = methodLabels[result.routing_method] || methodLabels.manual

  return (
    <div className={cn("p-3 rounded-lg bg-muted/30 border space-y-2", className)}>
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2 text-sm font-medium">
          <CheckCircle2 className="h-4 w-4 text-emerald-500" />
          <span>معاينة التوجيه التلقائي</span>
        </div>
        <Badge className={cn("text-xs gap-1", method.color)}>
          {method.icon}
          {method.label}
        </Badge>
      </div>

      <div className="grid grid-cols-2 gap-2 text-sm">
        {result.suggested_team_name && (
          <div className="flex items-center gap-2">
            <Users className="h-3.5 w-3.5 text-muted-foreground" />
            <span className="text-muted-foreground">الفريق:</span>
            <span className="font-medium">{result.suggested_team_name}</span>
          </div>
        )}
        {result.suggested_agent_name && (
          <div className="flex items-center gap-2">
            <User className="h-3.5 w-3.5 text-muted-foreground" />
            <span className="text-muted-foreground">الموظف:</span>
            <span className="font-medium">{result.suggested_agent_name}</span>
          </div>
        )}
      </div>

      {result.routing_reason && (
        <p className="text-xs text-muted-foreground">{result.routing_reason}</p>
      )}

      {result.details.available_agents_count > 0 && (
        <p className="text-xs text-muted-foreground">
          {result.details.available_agents_count} موظف متاح
        </p>
      )}
    </div>
  )
}
