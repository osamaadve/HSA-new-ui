"use client"

import { cn } from "@/lib/utils"
import { Progress } from "@/components/ui/progress"
import { HardDrive } from "lucide-react"

export interface StorageUsageData {
  active_files: number
  active_bytes: number
  active_formatted: string
  trashed_files: number
  trashed_bytes: number
  trashed_formatted: string
  physical_bytes: number
  physical_formatted: string
  max_bytes: number
  max_formatted: string
  usage_percent: number
  by_type: Record<string, { count: number; bytes: number; formatted: string }>
  by_category: Record<string, { count: number; bytes: number; formatted: string }>
}

interface MediaStorageBarProps {
  usage: StorageUsageData | null
  loading?: boolean
  compact?: boolean
}

export function MediaStorageBar({
  usage,
  loading = false,
  compact = false,
}: MediaStorageBarProps) {
  if (loading || !usage) {
    return (
      <div className="space-y-2 rounded-xl bg-muted/50 p-3">
        <div className="skeleton h-3 w-24" />
        <div className="skeleton h-2 w-full rounded-full" />
        <div className="skeleton h-3 w-32" />
      </div>
    )
  }

  const getBarColor = (percent: number): string => {
    if (percent >= 90) return "bg-destructive"
    if (percent >= 75) return "bg-warning"
    return "bg-primary"
  }

  if (compact) {
    return (
      <div className="flex items-center gap-2">
        <HardDrive className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
        <Progress
          value={usage.usage_percent}
          className="h-1.5 flex-1"
          indicatorClassName={getBarColor(usage.usage_percent)}
        />
        <span className="shrink-0 text-xs text-muted-foreground">
          {usage.physical_formatted} / {usage.max_formatted}
        </span>
      </div>
    )
  }

  return (
    <div className="space-y-3 rounded-2xl border border-border/50 bg-card p-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <HardDrive className="h-4 w-4 text-muted-foreground" />
          <span className="text-sm font-medium">مساحة التخزين</span>
        </div>
        <span className={cn(
          "text-xs font-semibold",
          usage.usage_percent >= 90 ? "text-destructive" : "text-muted-foreground",
        )}>
          {usage.usage_percent}%
        </span>
      </div>

      <Progress
        value={usage.usage_percent}
        className="h-2"
        indicatorClassName={getBarColor(usage.usage_percent)}
      />

      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <span>{usage.physical_formatted} مستخدم</span>
        <span>{usage.max_formatted} إجمالي</span>
      </div>

      <div className="grid grid-cols-2 gap-2 border-t border-border/50 pt-3">
        <div className="rounded-xl bg-muted/50 p-2.5 text-center">
          <p className="text-lg font-semibold">{usage.active_files}</p>
          <p className="text-xs text-muted-foreground">ملفات نشطة</p>
        </div>
        <div className="rounded-xl bg-muted/50 p-2.5 text-center">
          <p className="text-lg font-semibold">{usage.trashed_files}</p>
          <p className="text-xs text-muted-foreground">في السلة</p>
        </div>
      </div>

      {Object.keys(usage.by_type).length > 0 && (
        <div className="space-y-1.5 border-t border-border/50 pt-3">
          <p className="text-xs font-medium text-muted-foreground">حسب النوع</p>
          {Object.entries(usage.by_type).map(([type, stats]) => (
            <div key={type} className="flex items-center justify-between text-xs">
              <span className="capitalize">{type}</span>
              <span className="text-muted-foreground">{stats.count} ({stats.formatted})</span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
