"use client"

import { useState } from "react"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { LayoutGrid, List, CheckSquare, Trash2, FolderInput } from "lucide-react"
import { MediaCard, type MediaFileItem } from "./media-card"

interface MediaGridProps {
  files: MediaFileItem[]
  loading?: boolean
  viewMode?: "grid" | "list"
  onViewModeChange?: (mode: "grid" | "list") => void
  selectable?: boolean
  selectedIds?: string[]
  onSelectionChange?: (ids: string[]) => void
  onFileClick?: (file: MediaFileItem) => void
  onFileEdit?: (file: MediaFileItem) => void
  onFileDelete?: (file: MediaFileItem) => void
  onBulkDelete?: (ids: string[]) => void
  onBulkMove?: (ids: string[]) => void
  emptyMessage?: string
}

export function MediaGrid({
  files,
  loading = false,
  viewMode = "grid",
  onViewModeChange,
  selectable = false,
  selectedIds = [],
  onSelectionChange,
  onFileClick,
  onFileEdit,
  onFileDelete,
  onBulkDelete,
  onBulkMove,
  emptyMessage = "لا توجد ملفات",
}: MediaGridProps) {
  const [internalViewMode, setInternalViewMode] = useState<"grid" | "list">(viewMode)
  const currentView = onViewModeChange ? viewMode : internalViewMode

  const handleViewChange = (mode: "grid" | "list") => {
    if (onViewModeChange) {
      onViewModeChange(mode)
    } else {
      setInternalViewMode(mode)
    }
  }

  const handleSelect = (file: MediaFileItem) => {
    if (!onSelectionChange) return
    const isSelected = selectedIds.includes(file.id)
    if (isSelected) {
      onSelectionChange(selectedIds.filter((id) => id !== file.id))
    } else {
      onSelectionChange([...selectedIds, file.id])
    }
  }

  const handleSelectAll = () => {
    if (!onSelectionChange) return
    if (selectedIds.length === files.length) {
      onSelectionChange([])
    } else {
      onSelectionChange(files.map((f) => f.id))
    }
  }

  if (loading) {
    return (
      <div>
        <div className="mb-4 flex items-center justify-between">
          <Skeleton className="h-8 w-32" />
          <Skeleton className="h-8 w-20" />
        </div>
        <div className={cn(
          currentView === "grid"
            ? "grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5"
            : "flex flex-col gap-2",
        )}>
          {Array.from({ length: 8 }).map((_, i) => (
            <Skeleton
              key={i}
              className={currentView === "grid" ? "aspect-square rounded-2xl" : "h-16 rounded-xl"}
            />
          ))}
        </div>
      </div>
    )
  }

  return (
    <div>
      <div className="mb-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          {selectable && files.length > 0 && (
            <Button variant="ghost" size="sm" onClick={handleSelectAll} className="text-xs">
              <CheckSquare className="me-1.5 h-3.5 w-3.5" />
              {selectedIds.length === files.length ? "إلغاء التحديد" : "تحديد الكل"}
            </Button>
          )}

          {selectedIds.length > 0 && (
            <div className="flex items-center gap-1.5">
              <span className="text-xs text-muted-foreground">
                {selectedIds.length} محدد
              </span>
              {onBulkDelete && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="text-xs text-destructive hover:text-destructive"
                  onClick={() => onBulkDelete(selectedIds)}
                >
                  <Trash2 className="me-1 h-3.5 w-3.5" /> حذف
                </Button>
              )}
              {onBulkMove && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="text-xs"
                  onClick={() => onBulkMove(selectedIds)}
                >
                  <FolderInput className="me-1 h-3.5 w-3.5" /> نقل
                </Button>
              )}
            </div>
          )}
        </div>

        <div className="flex items-center gap-1 rounded-full bg-muted p-0.5">
          <button
            onClick={() => handleViewChange("grid")}
            className={cn(
              "rounded-full p-1.5 transition-colors",
              currentView === "grid" ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
            )}
          >
            <LayoutGrid className="h-4 w-4" />
          </button>
          <button
            onClick={() => handleViewChange("list")}
            className={cn(
              "rounded-full p-1.5 transition-colors",
              currentView === "list" ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
            )}
          >
            <List className="h-4 w-4" />
          </button>
        </div>
      </div>

      {files.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border py-16 text-center">
          <div className="rounded-full bg-muted p-4">
            <LayoutGrid className="h-8 w-8 text-muted-foreground" />
          </div>
          <p className="mt-4 text-sm text-muted-foreground">{emptyMessage}</p>
        </div>
      ) : (
        <div className={cn(
          currentView === "grid"
            ? "grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 stagger-children"
            : "flex flex-col gap-2 stagger-children",
        )}>
          {files.map((file) => (
            <MediaCard
              key={file.id}
              file={file}
              viewMode={currentView}
              selected={selectedIds.includes(file.id)}
              selectable={selectable}
              onSelect={handleSelect}
              onClick={onFileClick}
              onEdit={onFileEdit}
              onDelete={onFileDelete}
            />
          ))}
        </div>
      )}
    </div>
  )
}
